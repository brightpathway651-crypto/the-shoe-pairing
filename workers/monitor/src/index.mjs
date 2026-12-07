// General monitoring Worker (G5/T3). No niche code: a site lists its own checks in config.
//
//   import {createMonitor} from '../../monitor/src/index.mjs';
//   export default createMonitor({config:{site:'example.com', checks:[{id:'home', url:'https://example.com/', expectStatus:200, expectText:'<h1'}],
//                                         failuresBeforeAlert:2, alert:{telegram:true}}});
//
// Cron (every 10-15 minutes) runs every check, keeps a small state in KV (STATE): consecutive failures per check and
// the open-incident flag. It alerts once when a check fails `failuresBeforeAlert` times in a row, once when it
// recovers, and posts a weekly summary on the weekly cron. Alerts go to Telegram (secrets TELEGRAM_TOKEN,
// TELEGRAM_CHAT) and/or a webhook (secret ALERT_WEBHOOK); nothing sensitive is ever put in a message.
// Check kinds: HTTP (status, text, max time, header), and `fetchJson` checks for an API (field equals a value, or "$exists").

/** Run one check. Returns {id, ok, ms, detail}. `fetchImpl` is injectable for tests. */
export async function runCheck(check,fetchImpl=fetch,now=()=>Date.now()){
  const t0=now();const timeout=check.timeoutMs||10000;
  const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),timeout);
  try{
    const res=await fetchImpl(check.url,{method:check.method||'GET',headers:check.headers,body:check.body,redirect:check.followRedirects===false?'manual':'follow',signal:ctl.signal});
    const ms=now()-t0;const want=check.expectStatus||200;
    if(res.status!==want)return{id:check.id,ok:false,ms,detail:`status ${res.status}, expected ${want}`};
    if(check.maxMs&&ms>check.maxMs)return{id:check.id,ok:false,ms,detail:`slow: ${ms} ms, limit ${check.maxMs}`};
    if(check.expectHeader){const [h,v]=Object.entries(check.expectHeader)[0];const got=res.headers.get(h);if(!got||(v!==true&&!got.includes(v)))return{id:check.id,ok:false,ms,detail:`header ${h} is "${got}"`}}
    if(check.expectText||check.expectJson){
      const text=await res.text();
      if(check.expectText&&!text.includes(check.expectText))return{id:check.id,ok:false,ms,detail:`text "${check.expectText.slice(0,40)}" not found`};
      if(check.expectJson){let data;try{data=JSON.parse(text)}catch{return{id:check.id,ok:false,ms,detail:'response is not JSON'}}
        for(const [path,want2] of Object.entries(check.expectJson)){const got=path.split('.').reduce((o,k)=>o?.[k],data);if(want2==='$exists'?got===undefined||got===null:got!==want2)return{id:check.id,ok:false,ms,detail:`field ${path} is ${JSON.stringify(got)}`}}}
    }
    return{id:check.id,ok:true,ms,detail:'ok'};
  }catch(e){return{id:check.id,ok:false,ms:now()-t0,detail:e?.name==='AbortError'?`timeout after ${timeout} ms`:`request failed (${e?.message||'error'})`}}
  finally{clearTimeout(timer)}
}

/** Decide what to alert, given the previous state and the new results. Pure function (unit-tested). */
export function evaluate(state,results,{failuresBeforeAlert=2}={}){
  const next={checks:{...(state?.checks||{})}};const messages=[];
  for(const r of results){
    const prev=next.checks[r.id]||{failures:0,open:false};
    if(r.ok){
      if(prev.open)messages.push({kind:'recovered',id:r.id,text:`recovered: ${r.id} (${r.ms} ms)`});
      next.checks[r.id]={failures:0,open:false,lastOk:true,ms:r.ms};
    }else{
      const failures=prev.failures+1;const open=prev.open||failures>=failuresBeforeAlert;
      if(!prev.open&&open)messages.push({kind:'down',id:r.id,text:`DOWN: ${r.id} — ${r.detail} (${failures} checks in a row)`});
      next.checks[r.id]={failures,open,lastOk:false,detail:r.detail,ms:r.ms};
    }
  }
  return{state:next,messages};
}

export async function sendAlert(env,config,text,fetchImpl=fetch){
  const line=`[${config.site}] ${text}`.slice(0,900);const sent=[];
  if(config.alert?.telegram&&env.TELEGRAM_TOKEN&&env.TELEGRAM_CHAT){
    const r=await fetchImpl(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:env.TELEGRAM_CHAT,text:line})});
    sent.push(`telegram:${r.status}`);
  }
  if(config.alert?.webhook&&env.ALERT_WEBHOOK){
    const r=await fetchImpl(env.ALERT_WEBHOOK,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({site:config.site,text:line})});
    sent.push(`webhook:${r.status}`);
  }
  if(!sent.length)console.log('ALERT (no channel configured):',line);
  return sent;
}

const weeklyText=(config,state)=>{
  const rows=Object.entries(state.checks||{});const down=rows.filter(([,v])=>v.open);
  return `weekly summary: ${rows.length-down.length}/${rows.length} checks healthy${down.length?`; down: ${down.map(([k])=>k).join(', ')}`:''}`;
};

export function createMonitor({config,fetchImpl}={}){
  const f=fetchImpl||((...a)=>fetch(...a));
  return{
    async scheduled(event,env){
      const kv=env.STATE;const state=kv?JSON.parse(await kv.get('state')||'{}'):{};
      if(event.cron&&config.weeklyCron&&event.cron===config.weeklyCron){await sendAlert(env,config,weeklyText(config,state),f);return}
      const results=await Promise.all(config.checks.map(c=>runCheck(c,f)));
      const {state:next,messages}=evaluate(state,results,config);
      if(kv)await kv.put('state',JSON.stringify(next));
      for(const m of messages)await sendAlert(env,config,m.text,f);
    },
    // GET / returns the last state (no secrets) so a status page or a person can look without logging in.
    async fetch(request,env){
      const state=env.STATE?JSON.parse(await env.STATE.get('state')||'{}'):{};
      return new Response(JSON.stringify({site:config.site,checks:state.checks||{}},null,1),{headers:{'content-type':'application/json','cache-control':'no-store'}});
    }
  };
}
