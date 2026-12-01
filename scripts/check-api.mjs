import {cases} from './study-cases.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
const base=process.argv[2]||'http://127.0.0.1:8787';
const headers={'Content-Type':'application/json',Origin:new URL(base).origin};
if(process.stdin.isTTY)process.stdin.setRawMode(true);
console.log('Enter JSON with the chat password on stdin (input is hidden).');
const input=createInterface({input:process.stdin,terminal:false});
const credentials=await new Promise(resolve=>input.once('line',line=>{resolve(JSON.parse(line));input.close();if(process.stdin.isTTY)process.stdin.setRawMode(false);}));
const login=await fetch(base+'/api/auth/login',{method:'POST',headers,body:JSON.stringify({password:credentials.password})});
if(!login.ok)throw Error('Chat authentication failed ('+login.status+').');
headers.Cookie=login.headers.get('Set-Cookie').split(';')[0];
const results=[];
for(const task of cases){let previous=null,history=[];for(let turn=0;turn<task.prompts.length;turn++){
 const question=task.prompts[turn],started=Date.now();
 const response=await fetch(base+'/api/chat',{method:'POST',headers,body:JSON.stringify({question,previous,history})});const data=await response.json();
 const expected=task.expected[turn],actual=data.answer?.rows||[];
 const valuesMatch=actual.length===expected.length&&expected.every(e=>actual.some(a=>a.label.toLowerCase().startsWith(e.id)&&Math.abs(a.value-e.value)<=Math.max(0.000001,Math.abs(e.value)*1e-10)));
 const isShare=(task.type==='proportion'&&turn===0)||task.type==='annotation';
 const unitMatch=isShare?task.type==='annotation'?data.answer?.unit==='% of all records':data.answer?.unit==='% of corpus tokens':data.answer?.unit==='tokens';
 const pass=response.ok&&valuesMatch&&unitMatch&&data.answer?.format==='chart';
 const record={id:task.id,turn:turn+1,question,status:response.status,pass,valuesMatch,unitMatch,elapsedMs:Date.now()-started,...data};results.push(record);console.log(`${record.id}.${record.turn}: ${pass?'PASS':'FAIL'} (${record.elapsedMs} ms) ${data.error||data.answer?.unit||''}`);
 if(!response.ok)break;previous=data.previous;history=[...history,{question,answer:data.answer.text}].slice(-2);
 }}
mkdirSync('qa-results',{recursive:true});writeFileSync('qa-results/api-results.json',JSON.stringify({base,checkedAt:new Date().toISOString(),results,totalCostUsd:results.reduce((a,r)=>a+(r.costUsd||0),0)},null,2));writeFileSync('qa-results/study-cases.json',JSON.stringify(cases,null,2));
console.log(`${results.filter(r=>r.pass).length}/${results.length} chart turns passed; API cost $${results.reduce((a,r)=>a+(r.costUsd||0),0).toFixed(6)}`);if(results.some(r=>!r.pass))process.exitCode=1;
