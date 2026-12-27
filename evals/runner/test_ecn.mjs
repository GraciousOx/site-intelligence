import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runChecks} from './checks.mjs';
import {snapshot} from '../../connectors/sandbox.mjs';
import {demoScope,seedLesson,advance,propose} from '../../agent/memory/lessons.mjs';
import {recover,reviewDecision,skills} from '../../agent/runtime/ecn.mjs';
import {appendEvent,verifyLog,episode,jsonl,sha256} from '../../audit/f50.mjs';

const read=path=>JSON.parse(readFileSync(path,'utf8'));
const suite=read('evals/golden/ecn_recovery_v1.yaml').cases;
assert.equal(suite.length,16);
for(const c of runChecks(suite)) test(c.id+' · '+c.scenario,()=>assert.ok(c.pass,c.assertion));

test('seed, replay, explicit promotion, expiry and rollback',async ()=>{
  assert.deepEqual(read('agent/memory/lessons.yaml'),[seedLesson]);
  const origin=await sha256('sample');
  const raw=propose(origin);
  const run=(record,now=0)=>recover(snapshot(),demoScope,{memory:[record],now});
  assert.equal(run(raw).winner.hour,10);
  assert.throws(()=>advance(raw,'APPROVED_ACTIVE',true));
  assert.throws(()=>advance(raw,'SHADOW_VERIFIED',false));
  const shadow=advance(raw,'SHADOW_VERIFIED',true);
  assert.equal(run(shadow).winner.hour,10);
  const active=advance(shadow,'APPROVED_ACTIVE',true,0);
  assert.equal(run(active).winner.hour,11);
  assert.equal(run(active,90*86400000).winner.hour,10);
  assert.equal(run(advance(active,'DEPRECATED')).winner.hour,10);
  assert.equal(run({...active,stack:'OTHER'}).winner.hour,10);
  assert.equal(runChecks(suite,[{...active,approvedAt:new Date().toISOString(),due:new Date(Date.now()+86400000).toISOString()}]).every(c=>c.pass),true);
});

test('review requires fresh inputs and a reason for overrides',()=>{
  const run=recover(snapshot(),demoScope);
  assert.throws(()=>reviewDecision(run,'A',''));
  assert.throws(()=>reviewDecision(run,'0','late'));
  assert.throws(()=>reviewDecision(recover(snapshot('timeout'),demoScope),'B',''));
  assert.equal(reviewDecision(run,'A','Availability').delta,4580000);
});

test('F-50 roundtrip and independently anchored chain',async ()=>{
  const data=snapshot('note');
  const r=recover(data,demoScope);
  const event=await episode(data,r,skills);
  let log=await appendEvent([],event);
  log=await appendEvent(log,{type:'decision',decision:reviewDecision(r,'B','')});
  const head=log.at(-1).entry_sha256;
  const lines=jsonl(log);
  assert.ok(!lines.includes(data.note));
  assert.ok(await verifyLog(lines.trim().split('\n').map(s=>JSON.parse(s)),head));
  assert.ok(!await verifyLog(log.slice(0,1),head));
  log[0].payload.event.status='changed';
  assert.ok(!await verifyLog(log,head));
});
