export type StudyEvent={type:string;at:string;data:Record<string,unknown>};
export type TaskRun={id:string;participant:string;condition:string;task:string;startedAt:string;endedAt?:string;elapsedMs?:number;outcome?:string;events:StudyEvent[];version:string};
const KEY='dynaword-study-v1';
function read():TaskRun[]{try{return JSON.parse(localStorage.getItem(KEY)||'[]');}catch{return [];}}
function write(runs:TaskRun[]){localStorage.setItem(KEY,JSON.stringify(runs));window.dispatchEvent(new Event('study-log-update'));}
export function runs(){return read();}
export function activeRun(){return read().find(r=>!r.endedAt);}
export function startTask(participant:string,condition:string,task:string){if(activeRun())throw Error('Finish the current task first.');if(!/^(P\d{2}|PILOT\d?|QA\d?)$/.test(participant))throw Error('Use P01–P06, PILOT or QA; do not enter a name.');write([...read(),{id:crypto.randomUUID(),participant,condition,task,startedAt:new Date().toISOString(),events:[],version:'study-v1'}]);}
export function recordStudyEvent(type:string,data:Record<string,unknown>){if(new URLSearchParams(location.search).get('study')!=='1')return;const all=read(),run=all.find(r=>!r.endedAt);if(!run)return;run.events.push({type,at:new Date().toISOString(),data});try{write(all);}catch{window.dispatchEvent(new Event('study-storage-error'));}}
export function endTask(outcome:string){const all=read(),run=all.find(r=>!r.endedAt);if(!run)return;run.endedAt=new Date().toISOString();run.elapsedMs=Date.parse(run.endedAt)-Date.parse(run.startedAt);run.outcome=outcome;write(all);}
function download(name:string,text:string,type:string){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function exportLog(participant:string,format:'json'|'csv'){
 const selected=read().filter(r=>r.participant===participant),name=`dynaword-${participant}-${new Date().toISOString().slice(0,10)}`;
 if(format==='json')return download(name+'.json',JSON.stringify({version:'study-v1',exportedAt:new Date().toISOString(),runs:selected},null,2),'application/json');
 const header=['participant','condition','task','outcome','elapsed_s','ui_actions','pointer_clicks','chat_submissions','chat_errors','chat_wait_s','started_at','ended_at'];
 const rows=selected.map(r=>[r.participant,r.condition,r.task,r.outcome||'active',((r.elapsedMs||0)/1000).toFixed(2),r.events.filter(e=>e.type==='ui_action').length,r.events.filter(e=>e.type==='pointer_click').length,r.events.filter(e=>e.type==='chat_submit').length,r.events.filter(e=>e.type==='chat_error').length,(r.events.filter(e=>e.type==='chat_result'||e.type==='chat_error').reduce((sum,e)=>sum+Number(e.data.latencyMs||0),0)/1000).toFixed(2),r.startedAt,r.endedAt||'']);
 const csv=[header,...rows].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');download(name+'.csv',csv,'text/csv');
}
