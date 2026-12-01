import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
import {localDatabase} from '../scripts/d1-local.mjs';
import {takeLimit} from '../worker/access.js';

const origin='https://study.test';
function environment(t, extra={}) {
  const DB=localDatabase();t.after(()=>DB.close());
  return {DB,CHAT_PASSWORD:'testing-password',CHAT_SESSION_SECRET:'test-session-secret-with-at-least-thirty-two-characters',OPENROUTER_API_KEY:'PRIVATE-TEST-CREDENTIAL',...extra};
}
function request(path,body,cookie='',headers={}) {
  return new Request(origin+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie,...headers},body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body)});
}
async function login(env,password=env.CHAT_PASSWORD) {
  const r=await worker.fetch(request('/api/auth/login',{password}),env);
  return {response:r,cookie:r.headers.get('Set-Cookie')?.split(';')[0]||''};
}
function provider(t) {
  return t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({choices:[{message:{content:'<data>{"measure":"tokens","group_by":"language","languages":["danish","norwegian"],"domain":"all","chart":true}</data>'}}],usage:{cost:0.0001}}),{headers:{'Content-Type':'application/json'}}));
}

test('Visual page is public; chat page requires password; authenticated UI and data are shared',async t=>{
  const env=environment(t),a=await worker.fetch(request('/visual/'),env),locked=await worker.fetch(request('/chat/'),env);
  const visual=await a.text();assert.equal(a.status,200);assert.match(await locked.text(),/Access password/);
  const {cookie,response}=await login(env);assert.equal(response.status,200);
  assert.match(response.headers.get('Set-Cookie'),/HttpOnly; Secure; SameSite=Strict/);
  assert.equal(await (await worker.fetch(request('/chat/',undefined,cookie),env)).text(),visual);
  assert.equal((await (await worker.fetch(request('/data/corpora.json'),env)).json()).datasets.length,5);
  assert.equal((await worker.fetch(request('/index.html'),env)).status,302);
});
test('Missing, forged and rotated sessions cannot invoke the provider',async t=>{
  const env=environment(t),mock=provider(t),{cookie}=await login(env);
  for(const candidate of ['',cookie.replace(/=./,'=x'),'__Host-dynaword_session=forged']){
    assert.equal((await worker.fetch(request('/api/chat',{question:'Plot token counts'},candidate),env)).status,401);
  }
  assert.equal((await worker.fetch(request('/api/chat',{question:'Plot token counts'},cookie),{...env,CHAT_PASSWORD:'rotated-password'})).status,401);
  assert.equal(mock.mock.callCount(),0);
});
test('Eight-hour sessions expire and logout clears the secure browser cookie',async t=>{
  const env=environment(t),{cookie}=await login(env);
  const logout=await worker.fetch(request('/api/auth/logout',{},cookie),env);
  assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0/);
  const now=Date.now();t.mock.method(Date,'now',()=>now+8*60*60*1000+1000);
  assert.equal((await worker.fetch(request('/api/chat',{question:'test'},cookie),env)).status,401);
});
test('Wrong password and repeated login attempts never grant access',async t=>{
  const env=environment(t);
  for(let n=0;n<10;n++){const {response,cookie}=await login(env,'incorrect');assert.equal(response.status,401);assert.equal(cookie,'');}
  assert.equal((await login(env)).response.status,429);
});
test('Cross-origin, originless and oversized requests never contact the provider',async t=>{
  const env=environment(t),mock=provider(t),{cookie}=await login(env);
  for(const Origin of ['https://other.test',''])assert.equal((await worker.fetch(request('/api/chat',{question:'test'},cookie,{Origin}),env)).status,403);
  assert.equal((await worker.fetch(request('/api/auth/login',{password:env.CHAT_PASSWORD},'',{Origin:'https://other.test'}),env)).status,403);
  assert.equal((await worker.fetch(request('/api/chat','x'.repeat(16001),cookie),env)).status,413);
  assert.equal(mock.mock.callCount(),0);
});
test('Malformed and missing provider configuration requests are handled',async t=>{
  const env=environment(t),{cookie}=await login(env);
  for(const body of ['null','{}','bad-json'])assert.equal((await worker.fetch(request('/api/chat',body,cookie),env)).status,400);
  assert.equal((await worker.fetch(request('/api/chat',{question:'test'},cookie),{...env,OPENROUTER_API_KEY:''})).status,503);
});
test('Quota check is atomic and persists across separate Worker module instances',async t=>{
  const env=environment(t);
  const accepted=await Promise.all(Array.from({length:30},()=>takeLimit(env,'concurrency',5,3600)));
  assert.equal(accepted.filter(Boolean).length,5);
  const other=await import('../worker/access.js?cold-start=1');
  assert.equal(await other.takeLimit(env,'concurrency',5,3600),false);
  assert.equal(await takeLimit(env,'concurrency',5,3600,Date.now()+3600*1000),true);
});
test('Shared daily cap cannot be bypassed with another authenticated session',async t=>{
  const env=environment(t,{CHAT_DAILY_LIMIT:'1'}),mock=provider(t);
  const first=await login(env),second=await login(env);
  const reply=await worker.fetch(request('/api/chat',{question:'Plot token counts for Danish and Norwegian.',history:[null]},first.cookie),env);
  assert.equal(reply.status,200);assert.equal((await reply.json()).answer.rows.length,2);
  const limited=await worker.fetch(request('/api/chat',{question:'Plot token counts'},second.cookie),env);
  assert.equal(limited.status,429);assert.equal(mock.mock.callCount(),1);
});
test('Session cap and zero daily quota stop provider calls',async t=>{
  const env=environment(t,{CHAT_HOURLY_SESSION_LIMIT:'1'}),mock=provider(t),{cookie}=await login(env);
  assert.equal((await worker.fetch(request('/api/chat',{question:'Plot token counts'},cookie),env)).status,200);
  assert.equal((await worker.fetch(request('/api/chat',{question:'Plot token counts'},cookie),env)).status,429);
  const second=environment(t,{CHAT_DAILY_LIMIT:'0'}),signed=await login(second);
  assert.equal((await worker.fetch(request('/api/chat',{question:'Plot token counts'},signed.cookie),second)).status,429);
  assert.equal(mock.mock.callCount(),1);
});
test('Database failures fail closed before any paid call',async t=>{
  const env=environment(t),mock=provider(t),{cookie}=await login(env);
  env.DB={prepare(){throw Error('offline');}};
  assert.equal((await worker.fetch(request('/api/chat',{question:'Plot token counts'},cookie),env)).status,503);
  assert.equal((await login(env)).response.status,503);assert.equal(mock.mock.callCount(),0);
});
test('Secrets are absent from public responses and browser bundles',async t=>{
  const env=environment(t);
  for(const path of ['/api/health','/visual/','/chat/','/api/auth/session']){
    const text=await (await worker.fetch(request(path),env)).text();
    for(const key of ['OPENROUTER_API_KEY','CHAT_PASSWORD','CHAT_SESSION_SECRET'])assert.ok(!text.includes(env[key]));
  }
  for(const name of readdirSync(new URL('../dist/client/assets/',import.meta.url))){
    const text=readFileSync(new URL('../dist/client/assets/'+name,import.meta.url),'utf8');
    assert.ok(!text.includes('PRIVATE-TEST-CREDENTIAL'));assert.ok(!/sk-or-v1-[a-zA-Z0-9]{20}/.test(text));
    assert.ok(!text.includes('openrouter.ai/api'));assert.ok(!text.includes('plannerPrompt'));
  }
});
