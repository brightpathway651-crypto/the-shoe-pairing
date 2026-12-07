// General API Worker template (G5/T2). No dependencies, no niche code.
// A site's Worker imports createWorker and passes its own config and handlers:
//
//   import {createWorker} from '../../template/src/index.mjs';
//   export default createWorker({config, handlers:{extract: async (ctx)=>Response.json(...)}});
//
// What the template provides, for any site:
//  - routes under /api/ declared in config (method, handler name, rate limit, cache, signed-link requirement);
//  - a per-client rate limit counted by the RateCounter Durable Object (bound as LIMITER), which sees every request
//    at once; without it a per-isolate memory count (best effort only). KV is not used: its reads lag writes, so a
//    fast burst passes unlimited (seen live 2026-12);
//  - HMAC-signed, expiring links (sign / verify) so a link only works for a short time and for the same client;
//  - response caching (Cache API) for GET handlers that opt in;
//  - POST /api/report ("this does not work"): validated, size-limited, stored in KV (REPORTS) or logged;
//  - GET /api/config: the public, non-secret part of the config (feature flags such as ads on/off) without a rebuild;
//  - JSON errors with stable codes, no stack traces, CORS closed by default (same-origin only).
// Secrets (SIGNING_KEY) come from the Worker environment, never from config files.

const enc=new TextEncoder();
const b64url=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromB64url=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));

export async function hmacKey(secret){return crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}

/** Sign a payload for `ttlSeconds`, bound to a client id (usually the IP). Returns "<payload>.<signature>". */
export async function signLink(secret,{path,client='',ttlSeconds=120,now=Date.now()}){
  const body=b64url(enc.encode(JSON.stringify({p:path,c:client,e:Math.floor(now/1000)+ttlSeconds})));
  const sig=await crypto.subtle.sign('HMAC',await hmacKey(secret),enc.encode(body));
  return `${body}.${b64url(sig)}`;
}
/** Verify a signed link: signature, expiry, path and (optionally) client. Returns {ok,reason}. */
export async function verifyLink(secret,token,{path,client='',now=Date.now()}){
  const [body,sig]=String(token||'').split('.');
  if(!body||!sig)return{ok:false,reason:'malformed'};
  let good;try{good=await crypto.subtle.verify('HMAC',await hmacKey(secret),fromB64url(sig),enc.encode(body))}catch{return{ok:false,reason:'malformed'}}
  if(!good)return{ok:false,reason:'bad-signature'};
  let p;try{p=JSON.parse(new TextDecoder().decode(fromB64url(body)))}catch{return{ok:false,reason:'malformed'}}
  if(Math.floor(now/1000)>p.e)return{ok:false,reason:'expired'};
  if(p.p!==path)return{ok:false,reason:'wrong-path'};
  if(client&&p.c&&p.c!==client)return{ok:false,reason:'wrong-client'};
  return{ok:true};
}

const memory=new Map(); // per-isolate fallback when LIMITER is not bound (best effort)
function count(map,k,window,limit){
  for(const [mk] of map)if(!mk.endsWith(`:${window}`))map.delete(mk);
  const n=map.get(k)||0;if(n<limit)map.set(k,n+1);return n;
}
/** Durable Object: one instance per client key, so counting is immediate and exact. Export it from the site's Worker
 * and bind it as LIMITER (see wrangler.jsonc). Its count lives in memory: an idle object forgets, which only matters
 * for windows that have already ended. */
export class RateCounter{
  constructor(){this.map=new Map()}
  async fetch(request){
    const {k,window,limit}=await request.json();
    return Response.json({n:count(this.map,k,window,limit)});
  }
}
/** Fixed-window rate limit. Returns {allowed, remaining, resetIn}. */
export async function rateLimit(env,key,{limit,windowSeconds},now=Date.now()){
  const window=Math.floor(now/1000/windowSeconds);const k=`rl:${key}:${window}`;const resetIn=windowSeconds-(Math.floor(now/1000)%windowSeconds);
  let n;
  if(env?.LIMITER){
    const stub=env.LIMITER.get(env.LIMITER.idFromName(key));
    n=(await (await stub.fetch('https://limiter/',{method:'POST',body:JSON.stringify({k,window,limit})})).json()).n;
  }else n=count(memory,k,window,limit);
  return{allowed:n<limit,remaining:Math.max(0,limit-n-1),resetIn};
}

const json=(status,body,headers={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
export const err=(status,code,message,extra={})=>json(status,{error:{code,message}},extra);
const clientOf=request=>request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown';

/**
 * @param {{config:{routes:Record<string,{method?:string,handler:string,rateLimit?:{limit:number,windowSeconds:number},cacheSeconds?:number,requireSigned?:boolean}>,
 *   publicConfig?:object,report?:{maxBytes?:number,rateLimit?:{limit:number,windowSeconds:number}},allowedOrigin?:string},
 *   handlers:Record<string,(ctx:object)=>Promise<Response>>}} options
 */
export function createWorker({config,handlers}){
  const routes=config.routes||{};
  return{
    async fetch(request,env={},executionCtx){
      const url=new URL(request.url);const client=clientOf(request);
      // CORS closed by default: only the configured origin (normally none: the API lives on the site's own domain).
      const origin=request.headers.get('origin');
      const cors=origin&&config.allowedOrigin&&origin===config.allowedOrigin?{'access-control-allow-origin':origin,vary:'Origin'}:{};
      if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'access-control-allow-methods':'GET,POST','access-control-allow-headers':'content-type'}});
      if(!url.pathname.startsWith('/api/'))return err(404,'not_found','No such route');
      const name=url.pathname.slice(5).replace(/\/+$/,'');

      if(name==='config'&&request.method==='GET')return json(200,config.publicConfig||{},{'cache-control':'public, max-age=60',...cors});

      if(name==='report'&&request.method==='POST'){
        const rl=config.report?.rateLimit||{limit:5,windowSeconds:600};
        const r=await rateLimit(env,`report:${client}`,rl);if(!r.allowed)return err(429,'rate_limited','Too many reports',{'retry-after':String(r.resetIn),...cors});
        const max=config.report?.maxBytes||2000;const text=await request.text();
        if(new TextEncoder().encode(text).length>max)return err(413,'too_large',`Report is over ${max} bytes`,cors);
        let body;try{body=JSON.parse(text)}catch{return err(400,'bad_json','Report must be JSON',cors)}
        const entry={at:new Date().toISOString(),page:String(body.page||'').slice(0,200),what:String(body.what||'').slice(0,500),detail:String(body.detail||'').slice(0,800)};
        if(!entry.what)return err(400,'missing_field','"what" is required',cors);
        const id=crypto.randomUUID();
        if(env.REPORTS)await env.REPORTS.put(`report:${entry.at}:${id}`,JSON.stringify(entry),{expirationTtl:60*60*24*30});else console.log('report',JSON.stringify(entry));
        return json(202,{ok:true,id},cors);
      }

      // Own properties only: /api/constructor or /api/__proto__ must not resolve to inherited object members.
      const route=Object.hasOwn(routes,name)?routes[name]:null;
      if(!route)return err(404,'not_found','No such route',cors);
      if((route.method||'GET')!==request.method)return err(405,'method_not_allowed',`Use ${route.method||'GET'}`,{allow:route.method||'GET',...cors});
      const handler=Object.hasOwn(handlers,route.handler)?handlers[route.handler]:null;
      if(!handler)return err(500,'misconfigured','Route handler is not registered',cors);

      if(route.rateLimit){
        const r=await rateLimit(env,`${name}:${client}`,route.rateLimit);
        if(!r.allowed)return err(429,'rate_limited','Too many requests',{'retry-after':String(r.resetIn),...cors});
      }
      if(route.requireSigned){
        if(!env.SIGNING_KEY)return err(500,'misconfigured','SIGNING_KEY is not set',cors);
        const v=await verifyLink(env.SIGNING_KEY,url.searchParams.get('t'),{path:`/api/${name}`,client});
        if(!v.ok)return err(403,'bad_link',`Link not accepted (${v.reason})`,cors);
      }
      const cacheable=request.method==='GET'&&route.cacheSeconds>0&&!route.requireSigned;
      const cache=cacheable&&typeof caches!=='undefined'?caches.default:null;
      if(cache){const hit=await cache.match(request);if(hit)return hit}
      try{
        const res=await handler({request,url,env,client,sign:(path,ttl)=>signLink(env.SIGNING_KEY,{path,client,ttlSeconds:ttl}),json,err,waitUntil:p=>executionCtx?.waitUntil?.(p)});
        if(!(res instanceof Response))return err(500,'bad_handler','Handler did not return a Response',cors);
        const out=new Response(res.body,res);for(const [k,v] of Object.entries(cors))out.headers.set(k,v);
        if(cache&&res.ok){out.headers.set('cache-control',`public, max-age=${route.cacheSeconds}`);executionCtx?.waitUntil?.(cache.put(request,out.clone()))}
        return out;
      }catch(e){
        console.error('handler failed',name,e?.message);
        return err(502,'upstream_failed','The request could not be completed',cors);
      }
    }
  };
}
