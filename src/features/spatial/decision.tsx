import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, CheckCircle, Sparkle, X } from '@phosphor-icons/react';
import { RoleSwitcher } from '../../app/role-switcher';
import { useActiveUser, useService } from '../../services/service-provider';
import { FREE_TEXT_MAX_LENGTH, SOURCE_LABELS } from '../../types';
import type { Approval, Levers, WriteBack } from '../../types';
import { ReviewPanel, lessonKey } from './review-panel';
import { date, frontier, money, num } from './recovery';
import type { Frame, NodeId } from './recovery';

export function PlanSteps({steps}:{steps:WriteBack[]}){
  return <div className="si-steps">{steps.map(step=><details key={step.recordRef}>
    <summary className="row between"><span>{step.sequence} · {SOURCE_LABELS[step.system]}</span>
      <small className={step.state==='failed'?'danger':step.state==='succeeded'?'healthy':''}>{step.state}</small></summary>
    <code>{step.recordRef}</code><p>{step.description}</p>
  </details>)}</div>;
}

export function Logic({f}:{f:Frame}){
  const input=f.set.replayCase;
  return <div className="stack">
    <p>{f.set.recommendationRule||f.detail.confidence.reason}</p>
    {input && <dl className="si-ledger">
      <dt>Model</dt><dd>{input.id}</dd>
      <dt>Build rate</dt><dd>{num(input.ratePerDay)} per working day</dd>
      <dt>Air freight</dt><dd>{money(input.airFreightCostPerSetEur)} / set · max {num(input.airSets.max)}</dd>
      <dt>Transfer</dt><dd>{money(input.transferCostPerSetEur)} / set · max {num(input.transferSets.max)}</dd>
    </dl>}
    {f.set.rejected.map(r=><p key={r.scenarioId}><b>{r.scenarioId}</b> · {r.blockingConstraint}</p>)}
    {f.detail.missingInputs.map(m=><p className="caution" key={m}>Missing · {m}</p>)}
    <p>Confidence · {f.detail.confidence.level}. {f.detail.confidence.reason}</p>
    <Link className="si-link" to={'/exceptions/'+f.ex.id}>Inspect source records <ArrowRight/></Link>
  </div>;
}

export function OrderBook({f}:{f:Frame}){
  return <div>{f.ex.affectedLines.map(o=>{
    const outcome=f.reading?.orders.find(item=>item.orderId===o.orderId);
    const quantity=f.set.replayCase?.orders.find(item=>item.orderId===o.orderId)?.quantity??o.unitsAtRisk;
    return <div key={o.orderId} className="si-record">
      <div className="row between"><code>{o.orderId}</code><b>{date(o.dueDate)}</b></div>
      <div className="row between"><small>{o.productId} · {o.plantId} · {num(quantity)} units</small>
        <b className={outcome?.unitsLate===0?'healthy':'caution'}>{outcome?outcome.unitsLate?num(outcome.unitsLate)+' late':'On time':'At risk'}</b></div>
    </div>;
  })}</div>;
}

type Props={
  f:Frame; choose:(id:string)=>void; adjust:(l:Levers)=>void; simulate:()=>void;
  locate:(id:NodeId)=>void; success:(record:Approval)=>void;
};

function LeversForm({f,adjust}:Pick<Props,'f'|'adjust'>){
  const input=f.set.replayCase;
  const [expanded,setExpanded]=useState(false);
  const options=useMemo(()=>input&&expanded?frontier(input):[],[input,expanded]);
  if(!input||!f.plan)return null;
  const current=f.plan.levers;
  const cheapest=options[0], fewest=options.reduce((best,s)=>best && best.levers.transferSets<=s.levers.transferSets?best:s,cheapest);
  return <details className="si-disclosure" open={!f.preset||undefined} onToggle={e=>setExpanded(e.currentTarget.open)}>
    <summary>Adjust air freight and transfers</summary>
    <div className="stack">
      {(['airSets','transferSets'] as const).map(key=><label key={key}>
        <span className="row between">{key==='airSets'?'Sets by air':'Sets transferred'}<b>{num(current[key])}</b></span>
        <input type="range" min={0} max={input[key].max} step={input[key].step} value={current[key]}
          onChange={e=>adjust({...current,[key]:e.target.valueAsNumber})}/>
      </label>)}
      {cheapest && <div className="row wrap">
        <button className="chip intent" onClick={()=>adjust(cheapest.levers)}>Lowest direct cost · {money(cheapest.addedCostEur)}</button>
        {fewest && <button className="chip" onClick={()=>adjust(fewest.levers)}>Fewest transfers · {num(fewest.levers.transferSets)}</button>}
      </div>}
      <small>{options.length} combinations meet every date. Direct cost excludes idle time and deferred kits.</small>
    </div>
  </details>;
}

function Confirmation({f,close,success}:Pick<Props,'f'|'success'> & {close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [comment,setComment]=useState('');
  const [busy,working]=useState(false);
  const [failure,error]=useState('');
  const lock=useRef(false);
  const actor=useActiveUser();
  const service=useService();
  // Freeze the reviewed payload while invalidations refetch the underlying records.
  const [{pending,preset}]=useState(()=>({pending:f.pending,preset:f.preset}));
  useEffect(()=>{
    const modal=dialog.current!;
    modal.showModal();
    return ()=>modal.close();
  },[]);
  if(!preset)return null;
  const steps=pending?.writeBacks??preset.writeBacks;
  const request={exceptionId:f.ex.id,scenarioId:preset.id};
  const decision={action:'approve' as const,comment:comment.trim()};
  async function confirm(){
    if(lock.current)return;
    lock.current=true;working(true);error('');
    try{
      const reply=pending?await service.decideApproval(pending.id,decision):await service.requestApproval(request);
      success(reply.data);
      close();
    }catch(e){
      if(pending && (e as {type?:string})?.type==='simulated-write-back'){
        const updated=await service.getApproval(pending.id).catch(()=>null);
        if(updated){success(updated.data);close();return}
      }
      error((e as {message?:string})?.message??'The service could not confirm this change. Check the audit trail.');
    }finally{working(false);lock.current=false}
  }
  return <dialog ref={dialog} className="si-modal" aria-label="Review recovery action"
    onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <div className="stack">
      <div className="row between"><b className="eyebrow">Simulated write-back</b>
        <button disabled={busy} className="tool" aria-label="Cancel review" onClick={close}><X size={18}/></button></div>
      <h2>{pending?'Approve '+pending.id:'Request approval'}</h2>
      <p>{actor?.name} · {preset.name}. {pending?'Approval runs the steps below in this browser.':'A separate approver must review the request before any step runs.'}</p>
      <div className="si-box">{num(preset.unitsLate)} units late · {money(preset.addedCostEur)} cost · {money(preset.revenueDelayedEur)} delayed</div>
      {preset.sideEffects.map(s=><p key={s.productId} className="caution">{num(s.kitsDelayed)} {s.productId} kits deferred by {s.daysDeferred} days · {money(s.valueDeferredEur)}</p>)}
      <PlanSteps steps={steps}/>
      {pending && <label>Decision note
        <textarea required maxLength={FREE_TEXT_MAX_LENGTH} value={comment} onChange={e=>setComment(e.target.value)} placeholder="Explain the trade-off for the audit trail"/>
      </label>}
      <details><summary>Structured payload</summary>
        <pre>{JSON.stringify(pending?{approvalId:pending.id,decision,steps}:{request,steps},null,2)}</pre></details>
      {failure&&<p role="alert" className="danger">{failure}</p>}
      <button className="action" disabled={busy||!!pending&&!comment.trim()} onClick={confirm}>
        {busy?'Recording…':pending?'Approve and execute':'Submit request'}</button>
    </div>
  </dialog>;
}

export function Workflow(props:Props){
  const {f,choose,locate,simulate,success}=props;
  const {set,ex,plan,preset,pending}=f;
  const [review,show]=useState(false);
  const user=useActiveUser();
  const allowed=user && pending && user.id!==pending.requestedBy && pending.eligibleApproverRoles.includes(user.role) &&
    user.permissions.includes('approval.decide');
  const ask=!pending && user?.permissions.includes('approval.request');
  const options=set.scenarios.filter(s=>s.constraintCheck==='pass');
  const decided=f.history.find(a=>a.scenarioId===preset?.id&&a.status!=='pending');
  const noChange=preset===f.baseline;
  const served=preset?.id===set.recommendedId;
  const recommended=options.find(s=>s.id===set.recommendedId);
  return <div className="stack">
    <span className="eyebrow">{ex.id} · {ex.status}</span>
    <h2>{ex.title}</h2>
    <div className="row wrap">{(['dock','kit','line','order'] as const).map((id,i)=>
      <button className="chip intent" key={id} onClick={()=>locate(id)}>
        {[ex.purchaseOrderId,ex.materialId,ex.lineId,f.orders+' orders'][i]}</button>)}</div>
    {plan ? <>
      <div className="si-compare">
        <div className="si-columns"><span>Plan</span><span>On time</span><span>Late units</span><span>Cost</span></div>
        {options.map(s=><button key={s.id} aria-pressed={preset===s} className="si-columns" onClick={()=>choose(s.id)}>
          <span>{s.name}{s.id===set.recommendedId && <small className="ai">Recommended</small>}</span>
          <span>{s.ordersOnTime} / {s.ordersTotal}</span><span>{num(s.unitsLate)}</span><span>{money(s.addedCostEur)}</span>
        </button>)}
      </div>
      {user && set.replayCase && recommended && ex.status==='open' &&
        <ReviewPanel input={set.replayCase} saved={recommended.levers} missing={f.detail.missingInputs}
          memoryKey={lessonKey(user.id,ex.plantId,ex.materialId)} adjust={props.adjust}/>}
      <LeversForm {...props}/>
      <div className="si-box stack">
        <b className="row ai"><Sparkle weight="duotone" size={17}/>{served?'Recommended plan':preset?'Selected plan':'Custom forecast'}</b>
        {set.replayCase && <p>{num(plan.levers.airSets)} sets by air · {num(plan.levers.transferSets)} transferred</p>}
        <h3>{money(plan.revenueDelayedEur)} delayed · {money(plan.addedCostEur)} cost</h3>
        <p>{num(plan.unitsLate)} units late · {plan.lineIdleDays} idle days · {plan.confidence.level} confidence</p>
        {plan.sideEffects.map(s=><p className="caution" key={s.productId}>Defers {num(s.kitsDelayed)} {s.productId} kits worth {money(s.valueDeferredEur)} by {s.daysDeferred} days.</p>)}
      </div>
      <div className="stack">
        <button className="ghost" onClick={simulate}>{f.simulate?'Exit simulation':'Simulate on Twin'}</button>
        {!preset?<small>Custom forecasts are preview only. Select a saved plan to request approval.</small>:
          noChange?<small>The baseline makes no change to production.</small>:
          decided?<Link className="si-link" to={'/approvals/'+decided.id}>{decided.id} · {decided.status} · Inspect steps</Link>:
          ex.status!=='open'?<small>The exception is {ex.status}.</small>:
          allowed||ask?<button className="action" onClick={()=>show(true)}><Sparkle/>{allowed?'ACTION · Review and execute':'ACTION · Request approval'}</button>:
          pending?<div className="si-box stack">
            <Link className="si-link" to={'/approvals/'+pending.id}>{pending.id} · Awaiting approval <ArrowRight/></Link>
            <p>For this simulation, switch to {pending.eligibleApproverRoles.join(' or ')} to review the request.</p>
            <RoleSwitcher stayOnTwin/>
          </div>:<small>This role cannot request approval.</small>}
      </div>
      {review && <Confirmation f={f} success={success} close={()=>show(false)}/>}
    </>:<p>{ex.whatChanged}</p>}
    <details className="si-disclosure"><summary>Inspect logic and data sources</summary><Logic f={f}/></details>
    <OrderBook f={f}/>
    <Link className="si-link" to={'/exceptions/'+ex.id+(plan?'/scenarios':'')}>Open full {plan?'comparison':'investigation'} <ArrowRight/></Link>
  </div>;
}

export function Receipt({record,close}:{record:Approval;close:()=>void}){
  const audit=useActiveUser()?.permissions.includes('audit.read');
  const done=record.writeBacks.filter(w=>w.state==='succeeded').length;
  const confirmed=record.status==='approved' && done>0 && done===record.writeBacks.length;
  return <div className="si-toast glass row" role="status">
    {confirmed?<CheckCircle className="healthy" size={23}/>:<Sparkle className="ai" size={21}/>}
    <div><b>{record.status==='pending'?'Approval requested':confirmed?'Simulated writes complete':'Write-back needs attention'}</b>
      <p>{record.id} · {done}/{record.writeBacks.length} steps{confirmed?' · '+money(record.protectedRevenueEur)+' protected in model':''}</p></div>
    <Link className="si-link" to={audit?'/audit':'/approvals/'+record.id}>{audit?'Audit log':'Review steps'}</Link><button aria-label="Dismiss receipt" className="tool" onClick={close}><X/></button>
  </div>;
}
