// Tests for the general Worker template. Plain Node (22+), no wrangler: fake env, real Web Crypto.
import assert from 'node:assert/strict';
import {createWorker,signLink,verifyLink,rateLimit,RateCounter} from './src/index.mjs';

const kv=()=>{const m=new Map();return{m,get:async k=>m.get(k)??null,put:async(k,v)=>{m.set(k,v)}}};
const limiter=()=>{const m=new Map();return{idFromName:n=>n,get:id=>{if(!m.has(id))m.set(id,new RateCounter());const o=m.get(id);return{fetch:(u,init)=>o.fetch(new Request(u,init))}}}};
const call=(w,path,{method='GET',body,env={},ip='1.1.1.1',headers={}}={})=>w.fetch(new Request('https://site.test'+path,{method,body,headers:{'cf-connecting-ip':ip,...headers}}),env,{waitUntil(){}});
const config={routes:{
  lookup:{handler:'lookup',rateLimit:{limit:2,windowSeconds:60}},
  file:{handler:'file',requireSigned:true},
  broken:{handler:'broken'},
  post:{method:'POST',handler:'lookup'},
},publicConfig:{adsEnabled:false}};
const w=createWorker({config,handlers:{lookup:async({url,json})=>json(200,{q:url.searchParams.get('q')}),file:async()=>new Response('bytes'),broken:async()=>{throw new Error('secret internals')}}});
const passed=[];const test=async(n,f)=>{await f();passed.push(n)};

await test('signed links: valid, expired, wrong path, wrong client, tampered',async()=>{
  const now=Date.now();const t=await signLink('k',{path:'/api/file',client:'1.1.1.1',ttlSeconds:60,now});
  assert.deepEqual(await verifyLink('k',t,{path:'/api/file',client:'1.1.1.1',now}),{ok:true});
  assert.equal((await verifyLink('k',t,{path:'/api/file',client:'1.1.1.1',now:now+61000})).reason,'expired');
  assert.equal((await verifyLink('k',t,{path:'/api/other',client:'1.1.1.1',now})).reason,'wrong-path');
  assert.equal((await verifyLink('k',t,{path:'/api/file',client:'2.2.2.2',now})).reason,'wrong-client');
  assert.equal((await verifyLink('other-key',t,{path:'/api/file',client:'1.1.1.1',now})).reason,'bad-signature');
  assert.equal((await verifyLink('k','garbage',{path:'/api/file'})).reason,'malformed');
  assert.equal((await verifyLink('k',t.slice(0,-3)+'AAA',{path:'/api/file',client:'1.1.1.1',now})).ok,false,'tampered signature');
});
await test('rate limit: fixed window, per client, Durable Object or memory',async()=>{
  const env={LIMITER:limiter()};const now=1_000_000_000;
  assert.equal((await rateLimit(env,'a',{limit:2,windowSeconds:60},now)).allowed,true);
  assert.equal((await rateLimit(env,'a',{limit:2,windowSeconds:60},now)).allowed,true);
  const third=await rateLimit(env,'a',{limit:2,windowSeconds:60},now);assert.equal(third.allowed,false);assert.ok(third.resetIn>0&&third.resetIn<=60);
  assert.equal((await rateLimit(env,'b',{limit:2,windowSeconds:60},now)).allowed,true,'another client is not limited');
  assert.equal((await rateLimit(env,'a',{limit:2,windowSeconds:60},now+61000)).allowed,true,'the next window opens');
  assert.equal((await rateLimit({}, 'm',{limit:1,windowSeconds:60},now)).allowed,true,'memory fallback');
  assert.equal((await rateLimit({}, 'm',{limit:1,windowSeconds:60},now)).allowed,false);
});
await test('rate limit holds under a parallel burst',async()=>{
  const env={LIMITER:limiter()};
  const r=await Promise.all(Array.from({length:20},()=>rateLimit(env,'burst',{limit:3,windowSeconds:60},1_000_000_000)));
  assert.equal(r.filter(x=>x.allowed).length,3);
});
await test('routes: rate limited, method checks, 404, JSON errors without internals',async()=>{
  const env={LIMITER:limiter()};
  assert.equal((await call(w,'/api/lookup?q=x',{env})).status,200);
  assert.equal((await call(w,'/api/lookup?q=x',{env})).status,200);
  const limited=await call(w,'/api/lookup?q=x',{env});assert.equal(limited.status,429);assert.ok(limited.headers.get('retry-after'));
  assert.equal((await call(w,'/api/post',{env:{LIMITER:limiter()}})).status,405);
  assert.equal((await call(w,'/api/nope',{env:{LIMITER:limiter()}})).status,404);
  assert.equal((await call(w,'/page')).status,404,'only /api/ is served');
  for(const n of ['constructor','__proto__','toString','hasOwnProperty','valueOf'])assert.equal((await call(w,'/api/'+n)).status,404,`inherited name ${n} is not a route`);
  const bad=await call(w,'/api/broken');assert.equal(bad.status,502);const text=await bad.text();assert.ok(!text.includes('secret internals'),'no internals leak');assert.equal(JSON.parse(text).error.code,'upstream_failed');
});
await test('signed route: needs a valid token for this client and path',async()=>{
  const env={SIGNING_KEY:'k'};
  assert.equal((await call(w,'/api/file',{env})).status,403);
  const t=await signLink('k',{path:'/api/file',client:'1.1.1.1',ttlSeconds:60});
  assert.equal((await call(w,`/api/file?t=${t}`,{env})).status,200);
  assert.equal((await call(w,`/api/file?t=${t}`,{env,ip:'9.9.9.9'})).status,403,'another client cannot reuse the link');
  assert.equal((await call(w,`/api/file?t=${t}`,{env:{}})).status,500,'missing key is a configuration error, not a pass');
});
await test('report: stored, validated, size-limited, rate limited',async()=>{
  const env={REPORTS:kv(),LIMITER:limiter()};
  const ok=await call(w,'/api/report',{method:'POST',env,body:JSON.stringify({page:'/tool/',what:'Download fails',detail:'403'})});assert.equal(ok.status,202);assert.equal(env.REPORTS.m.size,1);
  assert.equal((await call(w,'/api/report',{method:'POST',env,body:'not json'})).status,400);
  assert.equal((await call(w,'/api/report',{method:'POST',env,body:JSON.stringify({page:'/'})})).status,400,'"what" is required');
  assert.equal((await call(w,'/api/report',{method:'POST',env,body:JSON.stringify({what:'x'.repeat(5000)})})).status,413);
  for(let i=0;i<4;i++)await call(w,'/api/report',{method:'POST',env,body:JSON.stringify({what:'again'})});
  assert.equal((await call(w,'/api/report',{method:'POST',env,body:JSON.stringify({what:'again'})})).status,429);
});
await test('config and CORS: public config served; cross-origin closed unless configured',async()=>{
  const c=await call(w,'/api/config');assert.deepEqual(await c.json(),{adsEnabled:false});
  const r=await call(w,'/api/config',{headers:{origin:'https://evil.test'}});assert.equal(r.headers.get('access-control-allow-origin'),null);
  const w2=createWorker({config:{...config,allowedOrigin:'https://app.test'},handlers:{}});
  assert.equal((await call(w2,'/api/config',{headers:{origin:'https://app.test'}})).headers.get('access-control-allow-origin'),'https://app.test');
});
console.log(`WORKER TEMPLATE PASS: ${passed.length} tests\n- ${passed.join('\n- ')}`);
