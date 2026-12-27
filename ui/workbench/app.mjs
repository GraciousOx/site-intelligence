import {snapshot} from '../../connectors/sandbox.mjs';
import {recover,skills,reviewDecision} from '../../agent/runtime/ecn.mjs';
import {propose,advance,demoScope} from '../../agent/memory/lessons.mjs';
import {appendEvent,verifyLog,episode,jsonl,canonical} from '../../audit/f50.mjs';
import {runChecks} from '../../evals/runner/checks.mjs';
import {action,hourText,usd,view} from './view.mjs';

// The packager supplies the pinned suite and renders all modules in one offline document.
const app=document.getElementById('app');
const palette=document.getElementById('palette');
const themeKey='site-intelligence:theme';
const logKey='si.ecn.v1.'+JSON.stringify(demoScope);
const state={fault:'normal',ready:false,log:[],notice:'',dark:false,locked:false};
let persistent=true;
let saved=null;
let busy=false;
const byId=id=>document.getElementById(id);
function render() {
  document.documentElement.dataset.theme=state.dark?'command':'paper';
  const prior=document.activeElement?.dataset?.act;
  const open=['results','trace'].filter(id=>byId(id)?.open);
  app.innerHTML=view(state);
  open.forEach(id=>{if (byId(id)) byId(id).open=true;});
  if (prior) Array.from(app.querySelectorAll('[data-act]')).find(b=>b.dataset.act===prior)?.focus({preventScroll:true});
}
function notifyUser(message) {
  state.notice=message;
  render();
}
function syncTheme(){
  try {state.dark=localStorage.getItem(themeKey)==='command';} catch { /* Tab-only preference */ }
}
function reviewInputs() {
  state.data=snapshot(state.fault);
  const memory=state.candidate?[state.candidate]:[];
  state.run=recover(state.data,demoScope,{memory,clock:()=>performance.now()});
  state.checks=runChecks(suite,memory);
  state.selection=state.run.winner?.id ?? state.run.plans[0]?.id;
  state.decision=null;
  state.actual=null;
  state.shadow=null;
}
function lock(message) {
  state.locked=true;
  state.ready=false;
  state.notice=message;
}
async function record(event) {
  const next=await appendEvent(state.log,event);
  if (persistent) {
    if (localStorage.getItem(logKey)!==saved) throw Error('Log changed in another window. Reload before reviewing.');
    const raw=JSON.stringify(next);
    localStorage.setItem(logKey,raw);
    saved=raw;
  }
  state.log=next;
}
async function startReview() {
  reviewInputs();
  if (state.locked) return;
  await record(await episode(state.data,state.run,skills));
  state.origin=state.log.at(-1).entry_sha256;
  state.ready=true;
}

function replay(record) {
  // Isolate a hypothetical approval. Only explicit promotion persists a preference.
  const now=Date.now();
  const test=advance(advance(propose(record.origin),'SHADOW_VERIFIED',true),'APPROVED_ACTIVE',true,now);
  const before=runChecks(suite);
  const after=runChecks(suite,[test]);
  const tiers=[1,2,3,4].map(id=>{
    const count=list=>list.filter(c=>c.tier===id && c.pass).length;
    return {id,before:count(before),after:count(after),count:before.filter(c=>c.tier===id).length};
  });
  const a=recover(snapshot(),demoScope).winner;
  const b=recover(snapshot(),demoScope,{memory:[test],now}).winner;
  const pass=[...before,...after].every(c=>c.pass) && a?.hour===10 && b?.hour===11 &&
    b.cost===a.cost && b.id===a.id && b.policy.allow;
  return {pass,tiers,before:a?hourText(a.hour):'—',after:b?hourText(b.hour):'—',price:b?usd(b.cost):'—'};
}
async function changeLesson(key) {
  let next;
  if (key==='propose') {
    if (!state.decision || !state.actual || state.run.winner?.line!==4 ||
        (state.candidate && state.candidate.status!=='DEPRECATED')) return;
    next=propose(state.origin);
  } else {
    if (!state.candidate) return;
    if (key==='shadow' || key==='promote') {
      state.shadow=replay(state.candidate);
      if (!state.shadow.pass) {
        await record({type:'failed-replay',origin:state.candidate.origin,report:state.shadow});
        state.notice='Check failed. The lesson stays inactive.';
        return;
      }
      if (key==='shadow' && state.candidate.status==='SHADOW_VERIFIED') return;
    }
    const status=key==='shadow'?'SHADOW_VERIFIED':key==='promote'?'APPROVED_ACTIVE':'DEPRECATED';
    next=advance(state.candidate,status,state.shadow?.pass);
  }
  await record({type:'lesson',record:next,report:state.shadow});
  state.candidate=next;
  if (key==='promote' || key==='rollback') {
    await startReview();
    state.notice=key==='promote'?'Lesson approved in this browser. The schedule was rechecked.':'Lesson rolled back. The schedule was rechecked.';
  }
}
function download() {
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([jsonl(state.log)],{type:'application/x-ndjson'}));
  link.download='F50-ECN-4418.jsonl';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
const commands=[
  ['case-normal','Trace ECN-4418'],['case-shortage','Test an inventory shortage'],['case-messy','Inspect conflicting BOM rows'],
  ['case-timeout','Simulate MES timeout'],['verify','Run SD-8 model-disabled check'],['boundary','Check local mode'],
  ['export','Export F-50 audit'],['theme','Switch color theme']
];
function openPalette() {
  const input=byId('search');
  input.value='';
  const options=[...commands];
  if (state.candidate?.status==='APPROVED_ACTIVE') options.push(['rollback','Roll back lesson L-041']);
  const filter=()=>{
    byId('matches').innerHTML=options.filter(([,label])=>label.toLowerCase().includes(input.value.toLowerCase()))
      .map(([key,label])=>action(key,label)).join('') || '<p>No matching commands</p>';
  };
  input.oninput=filter;
  filter();
  palette.showModal();
  input.focus();
}

async function execute(key) {
  if (key==='commands') return openPalette();
  if (key==='theme') {
    state.dark=!state.dark;
    try {localStorage.setItem(themeKey,state.dark?'command':'paper');} catch { /* Tab only */ }
    document.documentElement.dataset.theme=state.dark?'command':'paper';
    document.querySelector('header [data-act="theme"]').textContent=state.dark?'Light mode':'Dark mode';
    return;
  }
  if (key==='dismiss') return notifyUser('');
  if (key==='boundary') {
    const urls=performance.getEntriesByType('resource').filter(e=>/^https?:/.test(e.name));
    return notifyUser('This document lists '+urls.length+' HTTP resource loads. The demo blocks connection requests. This is not a network measurement.');
  }
  if (key.startsWith('plan-')) {
    state.selection=key.slice(5);
    return render();
  }
  if (key==='verify') {
    const alt=recover(state.data,demoScope,{modelStatus:503,memory:[state.candidate]});
    const pass=canonical(alt.winner)===canonical(state.run.winner) && alt.status===state.run.status;
    if (state.ready) await record({type:'SD-8',origin:state.origin,pass,steps:alt.steps});
    if (!pass) lock('SD-8 mismatch. Review is paused.');
    return notifyUser(pass?'SD-8 passed. Simulating a model outage preserved the decision and status.':state.notice);
  }
  if (key.startsWith('case-') || key==='rerun') {
    if (key.startsWith('case-')) state.fault=key.slice(5);
    if (!state.locked) state.notice='';
    await startReview();
    return render();
  }
  if (!state.ready) return notifyUser('Audit unavailable. Decisions and lesson changes are paused.');
  if (key==='export') {
    if (!await verifyLog(state.log,state.log.at(-1)?.entry_sha256)) throw Error('Invalid F-50 chain');
    return download();
  }
  if (key==='review') {
    if (!state.checks.every(c=>c.pass) || state.decision || !state.run.canReview) return;
    const reason=byId('reason')?.value;
    if (state.selection!==state.run.winner.id && !reason) return notifyUser('Choose a reason before logging a different plan.');
    const fresh=recover(state.data,demoScope,{memory:[state.candidate]});
    if (canonical(fresh.plans)!==canonical(state.run.plans)) {
      await startReview();
      return notifyUser('The active lessons changed. Review the updated schedule.');
    }
    const decision=reviewDecision(fresh,state.selection,reason);
    await record({type:'decision',origin:state.origin,decision});
    state.decision=decision;
  } else if (key==='actual') {
    if (!state.decision || state.actual) return;
    const amount=byId('actual').valueAsNumber;
    if (!Number.isInteger(amount) || amount<0 || amount>1000000) return notifyUser('Enter whole dollars between 0 and 1,000,000.');
    const actual={cost:amount*100,met:byId('delivery').value==='On time'};
    await record({type:'outcome',origin:state.origin,actual});
    state.actual=actual;
  } else if (['propose','shadow','reject','promote','rollback'].includes(key)) await changeLesson(key);
  render();
}
async function dispatch(key) {
  if (busy) return;
  busy=true;
  try {await execute(key);}
  catch (error) {lock('Audit paused. '+error.message);render();}
  finally {busy=false;}
}
document.addEventListener('click',event=>{
  const btn=event.target.closest('button[data-act]');
  if (!btn || btn.disabled) return;
  if (palette.open) palette.close();
  void dispatch(btn.dataset.act);
});
document.addEventListener('keydown',event=>{
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase()==='k') {
    event.preventDefault();
    if (palette.open) palette.close(); else openPalette();
  } else if (palette.open && event.key==='Enter' && event.target===byId('search')) {
    event.preventDefault();
    byId('matches').querySelector('button')?.click();
  } else if (event.key==='Escape' && !palette.open && window.frameElement?.closest('dialog')) {
    window.frameElement.closest('dialog').close();
  }
});

async function boot() {
  busy=true;
  syncTheme();
  reviewInputs();
  render();
  try {
    try { saved=localStorage.getItem(logKey); }
    catch {persistent=false;state.notice='Tab-only session. Export the audit before closing.';}
    const log=JSON.parse(saved ?? '[]');
    if (!await verifyLog(log)) throw Error('Saved F-50 chain failed verification. Original records retained.');
    state.log=log;
    state.candidate=log.findLast(r=>r.payload.event.type==='lesson')?.payload.event.record;
    if (!globalThis.crypto?.subtle || !globalThis.crypto?.randomUUID) throw Error('Web Crypto unavailable. Use a secure browser context.');
    await startReview();
  } catch (error) {lock('Review paused. '+error.message);}
  finally {busy=false;render();}
}
void boot();
