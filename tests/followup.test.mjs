import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveStudyReply} from '../worker/study-planning.js';
const catalog=JSON.parse(readFileSync(new URL('../worker/snapshot/corpora.json',import.meta.url)));
const previous={view:'size',languages:['danish','norwegian'],metric:'tokens',domain:'all',field:'content_quality',category:'all',scale:'count',format:'chart',limit:10,topic:'dynaword'};
const changed='<data>{"measure":"tokens","group_by":"domain","languages":["danish","norwegian"],"domain":"Legal","as_percent":true,"chart":true}</data>';
test('Domain-only follow-up cannot silently change counts to percentages',()=>{
 const r=resolveStudyReply(changed,catalog,'Now restrict this comparison to Legal text.',previous);
 assert.equal(r.answer.unit,'tokens');assert.equal(r.plan.domain,'Legal');
 for(const id of previous.languages){const expected=catalog.datasets.find(d=>d.id===id).domains.find(d=>d.name==='Legal').tokens;assert.equal(r.answer.rows.find(row=>row.label.toLowerCase().startsWith(id)).value,expected);}
});
test('Domain-only follow-up also retains a previous percentage scale',()=>{
 const r=resolveStudyReply(changed.replace('true','false'),catalog,'What about News?',{...previous,view:'domains',domain:'Books',scale:'share'});
 assert.equal(r.answer.unit,'% of corpus tokens');assert.equal(r.plan.domain,'News');
});
test('Explicit unit changes and new standalone requests are still honored',()=>{
 for(const question of ['Now restrict this comparison to Legal text and show percentages.','Plot Legal percentages for Danish and Norwegian.']){
  const r=resolveStudyReply(changed,catalog,question,previous);assert.equal(r.answer.unit,'% of corpus tokens');
 }
});
