// Tests for the general monitoring Worker: checks, alert decisions, channels. Plain Node, fake fetch.
import assert from 'node:assert/strict';
import {runCheck,evaluate,sendAlert,createMonitor} from './src/index.mjs';

const res=(status,body='',headers={})=>new Response(body,{status,headers});
const passed=[];const test=async(n,f)=>{await f();passed.push(n)};
const kv=()=>{const m=new Map();return{m,get:async k=>m.get(k)??null,put:async(k,v)=>{m.set(k,v)}}};

await test('checks: status, text, header, JSON field, slow, timeout, network error',async()=>{
  assert.equal((await runCheck({id:'a',url:'https://x'},async()=>res(200,'<h1>hi</h1>'))).ok,true);
  assert.match((await runCheck({id:'a',url:'https://x'},async()=>res(503))).detail,/status 503, expected 200/);
  assert.match((await runCheck({id:'a',url:'https://x',expectText:'Download'},async()=>res(200,'nothing'))).detail,/not found/);
  assert.match((await runCheck({id:'a',url:'https://x',expectHeader:{'cache-control':'immutable'}},async()=>res(200,'',{'cache-control':'no-cache'}))).detail,/header cache-control/);
  assert.equal((await runCheck({id:'j',url:'https://x',expectJson:{'result.ok':true,'items.0.id':'$exists'}},async()=>res(200,JSON.stringify({result:{ok:true},items:[{id:1}]})))).ok,true);
  assert.match((await runCheck({id:'j',url:'https://x',expectJson:{'result.ok':true}},async()=>res(200,JSON.stringify({result:{ok:false}})))).detail,/field result\.ok is false/);
  assert.match((await runCheck({id:'j',url:'https://x',expectJson:{a:1}},async()=>res(200,'<html>'))).detail,/not JSON/);
  let t=0;assert.match((await runCheck({id:'s',url:'https://x',maxMs:100},async()=>res(200),()=>{t+=500;return t})).detail,/slow/);
  assert.match((await runCheck({id:'n',url:'https://x'},async()=>{throw new Error('dns')})).detail,/request failed \(dns\)/);
  assert.match((await runCheck({id:'t',url:'https://x',timeoutMs:10},(u,{signal})=>new Promise((_,rej)=>signal.addEventListener('abort',()=>rej(Object.assign(new Error('x'),{name:'AbortError'})))))).detail,/timeout after 10 ms/);
});
await test('alerts: only after N failures in a row, once, and once on recovery',()=>{
  const bad=[{id:'home',ok:false,ms:5,detail:'status 500, expected 200'}],good=[{id:'home',ok:true,ms:90,detail:'ok'}];
  let s={};let r=evaluate(s,bad,{failuresBeforeAlert:2});assert.equal(r.messages.length,0,'one failure is not an alert');
  r=evaluate(r.state,bad,{failuresBeforeAlert:2});assert.equal(r.messages.length,1);assert.match(r.messages[0].text,/DOWN: home/);
  r=evaluate(r.state,bad,{failuresBeforeAlert:2});assert.equal(r.messages.length,0,'no repeat while still down');
  r=evaluate(r.state,good,{failuresBeforeAlert:2});assert.equal(r.messages.length,1);assert.match(r.messages[0].text,/recovered: home/);
  r=evaluate(r.state,good,{failuresBeforeAlert:2});assert.equal(r.messages.length,0);
  r=evaluate(evaluate({},bad,{failuresBeforeAlert:2}).state,good,{failuresBeforeAlert:2});assert.equal(r.messages.length,0,'a blip that recovers before the threshold stays silent');
});
await test('channels: Telegram and webhook with secrets from env; message never contains the token',async()=>{
  const calls=[];const f=async(u,o)=>{calls.push({u,o});return res(200)};
  const out=await sendAlert({TELEGRAM_TOKEN:'T0KEN',TELEGRAM_CHAT:'42',ALERT_WEBHOOK:'https://hook.test/x'},{site:'example.com',alert:{telegram:true,webhook:true}},'DOWN: home',f);
  assert.deepEqual(out,['telegram:200','webhook:200']);
  assert.match(calls[0].u,/api\.telegram\.org\/botT0KEN\/sendMessage/);assert.ok(!calls[0].o.body.includes('T0KEN'),'token not in the message');
  assert.match(JSON.parse(calls[0].o.body).text,/^\[example\.com\] DOWN: home/);
  assert.deepEqual(await sendAlert({},{site:'x',alert:{telegram:true}},'DOWN',f),[],'no channel configured: logged, not sent');
});
await test('cron: state kept in KV, weekly summary, status endpoint without secrets',async()=>{
  const sent=[];let up=false;
  const f=async(u,o)=>{if(u.includes('telegram'))sent.push(JSON.parse(o.body).text);return u==='https://site.test/'?res(up?200:500,'<h1>'):res(200)};
  const config={site:'site.test',checks:[{id:'home',url:'https://site.test/'}],failuresBeforeAlert:2,alert:{telegram:true},weeklyCron:'0 8 * * 1'};
  const env={STATE:kv(),TELEGRAM_TOKEN:'T',TELEGRAM_CHAT:'1'};const m=createMonitor({config,fetchImpl:f});
  await m.scheduled({cron:'*/10 * * * *'},env);assert.equal(sent.length,0);
  await m.scheduled({cron:'*/10 * * * *'},env);assert.equal(sent.length,1);assert.match(sent[0],/DOWN: home/);
  up=true;await m.scheduled({cron:'*/10 * * * *'},env);assert.match(sent[1],/recovered: home/);
  await m.scheduled({cron:'0 8 * * 1'},env);assert.match(sent[2],/weekly summary: 1\/1 checks healthy/);
  const body=await (await m.fetch(new Request('https://m.test/'),env)).text();assert.ok(body.includes('"home"')&&!body.includes('T'+'OKEN')&&!body.includes('"T"'));
});
console.log(`MONITOR TEMPLATE PASS: ${passed.length} tests\n- ${passed.join('\n- ')}`);
