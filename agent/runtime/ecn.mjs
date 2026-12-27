import {traceImpact} from '../skills/ecn_bom_impact_trace/executor.mjs';
import {qualify} from '../skills/supplier_lot_containment/executor.mjs';
import {evaluate,rank} from '../skills/material_shortage_replan/executor.mjs';
import {retrieve,seedLesson} from '../memory/lessons.mjs';

export const skills = Object.freeze(['ecn_bom_impact_trace','supplier_lot_containment','material_shortage_replan']);
export const harness = 'ecn-1.0.0';

// Finite, read-only search over a catalog of independently priced routes.
// External tools, free-form directives and model calls are absent from the action set.
export function recover(data,scope,options={}) {
  const clock = options.clock ?? Date.now;
  const steps = [];
  const step = (name,start,result) => steps.push({name,ms:Math.max(0,clock()-start),...result});
  let start = clock();
  const impact = traceImpact(data,scope);
  step(skills[0],start,{orders:impact.orders.length,lots:impact.lots.length,
    quarantine:impact.faults,securityFlag:impact.securityFlag});
  const result = {harness,scope,impact,steps,lessons:[],checks:[],plans:[],winner:null,
    snapshotAge:null,canReview:false,mode:'deterministic',model:'disabled',branches:0};
  if (impact.faults.length) return {...result,status:'QUARANTINED'};
  if (options.modelStatus===503) step('SD-8',clock(),{fault:'simulated 503',fallback:'deterministic'});
  if (!data.mes.online) {
    result.snapshotAge = (Date.parse(data.asOf)-Date.parse(data.mes.snapshot))/60000;
    step('MES',clock(),{fault:'timeout',timeoutMs:5000,asOf:data.mes.snapshot,minutes:result.snapshotAge});
  }
  start = clock();
  if (data.routes.some(r=>r.line===4 && (new Date(data.cutIn).getUTCDay()+r.start)%7===2)) {
    const fixed = retrieve(options.seeds ?? [seedLesson],scope,Date.parse(data.asOf));
    const learned = retrieve(options.memory ?? [],scope,options.now ?? Date.now()).filter(l=>l.id==='L-041');
    result.lessons = [...fixed,...learned];
  }
  step('lessons',start,{ids:result.lessons.map(l=>l.id)});
  start = clock();
  result.checks = impact.lots.map(l=>({lot:l.id,cert:l.cert,...qualify(l,impact.part,data.cutIn)}));
  step(skills[1],start,{decisions:result.checks});
  start = clock();
  result.plans = data.routes.map(r=>evaluate(r,impact,data.cutIn,result.lessons));
  const best = rank(result.plans)[0];
  step(skills[2],start,{routes:result.plans.map(p=>({id:p.id,constraints:p.reasons,
    cost:p.cost,slippage:p.slippage,policy:p.policy,sources:p.provenance}))});
  if (!best) return {...result,status:'NO_ON_TIME_ROUTE'};
  start = clock();
  const replay = evaluate(data.routes.find(r=>r.id===best.id),impact,data.cutIn,result.lessons);
  if (!replay.protects || JSON.stringify(replay)!==JSON.stringify(best)) throw Error('Replay failed');
  step('replay',start,{winner:best.id,objectiveCents:best.cost});
  return {...result,status:data.mes.online?'VERIFIED':'STALE',canReview:data.mes.online,winner:best};
}

export function reviewDecision(run,id,reason) {
  const chosen = run.plans.find(p=>p.id===id);
  if (!run.canReview || !chosen?.protects || !chosen.policy.allow || !run.winner) throw Error('Plan is not eligible for review');
  if (chosen.id!==run.winner.id && !reason?.trim()) throw Error('Select a reason for the change');
  return {action:'review-only',by:'Demo plant lead',proposed:run.winner.id,selected:id,
    reason:reason || 'Accepted recommendation',lot:chosen.lot,forecast:chosen.cost,
    delta:chosen.cost-run.winner.cost,start:chosen.day,hour:chosen.hour};
}
