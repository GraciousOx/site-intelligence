import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, ArrowSquareOut } from '@phosphor-icons/react';
import { useActiveUser, usePersonaRoster } from '../../services/service-provider';
import { DEMO_CLOCK } from '../../types';
import type { SourceHealth } from '../../types';
import { Logic, OrderBook, PlanSteps } from './decision';
import type { Frame, NodeId, Panel } from './recovery';
import { date, money, num } from './recovery';
import { caption, names, relations } from './ontology';
import type { Selection } from './ontology';

type Props={f:Frame;locate:(node:NodeId)=>void;open:(panel:Panel)=>void};

export function Inspector({f,owner,selected,locate,open,trace,coords}:Props & {
  selected:Selection;owner:string;trace:()=>void;coords:string;
}){
  if(!selected)return null;
  const node=typeof selected==='string'?selected:selected.from;
  const edges=typeof selected==='string'?relations.filter(r=>r.from===node||r.to===node):[selected];
  const rec=f.detail.impactChain.find(item=>item.ref===caption(node,f,owner));
  return <div className="stack">
    <div className="row between"><span className="eyebrow">{typeof selected==='string'?'Floor and records':'Relationship'}</span>
      <code>{f.ex.id}</code></div>
    <h2>{typeof selected==='string'?names[node]:names[node]+' → '+names[selected.to]}</h2>
    <div className="si-box stack">
      <b className="row"><i className="dot" data-state={f.status(node)}/>{caption(node,f,owner)}</b>
      <dl className="si-ledger">
        <dt>Owner</dt><dd>{owner}</dd>
        <dt>Plant</dt><dd>{f.ex.plantId}</dd>
        {coords&&<><dt>Site location</dt><dd><code>{coords}</code></dd></>}
        <dt>Supplier</dt><dd>{f.ex.supplierId}</dd>
      </dl>
      <div className="row between"><span>On-time unit coverage</span><b className="metric">{f.covered===null?'—':f.covered+'%'}</b></div>
      <p>{num(f.units)} units · {money(f.delayed)} {f.projected?'delayed in forecast':'at risk'}</p>
    </div>
    <p>{rec?.detail??f.ex.whatChanged}</p>
    <div className="row wrap">{edges.map(edge=><button key={edge.verb} className="chip intent"
      onClick={()=>locate(edge.from===node?edge.to:edge.from)}>{names[edge.from]} · {edge.verb} · {names[edge.to]}</button>)}</div>
    <button className="ghost" onClick={trace}>Trace impact in synthesis</button>
    <button className="action" onClick={()=>open('Workflows')}>Review recovery options <ArrowRight/></button>
    <OrderBook f={f}/>
    <Link className="si-link" to={'/exceptions/'+f.ex.id}>View investigation <ArrowSquareOut/></Link>
  </div>;
}

export function Analytics({f,locate}:Props){
  const [index,hover]=useState<number|null>(null);
  const {plan,baseline,ex}=f;
  const before=baseline?.dailyClosingStock??f.detail.stockSeries;
  const after=plan?.dailyClosingStock??[];
  const series=after.length?after:before;
  const peak=Math.max(1,...after.map(d=>d.units),...before.map(d=>d.units));
  const x=(i:number)=>10+316*i/Math.max(1,series.length-1);
  const y=(n:number)=>106-93*n/peak;
  const path=(s:typeof before)=>s.flatMap(d=>{
    const i=series.findIndex(p=>p.date===d.date);
    return i<0?[]:[x(i)+','+y(d.units)];
  }).join(' ');
  const cursor=index??Math.max(0,series.findIndex(d=>d.date>=f.step.stamp.slice(0,10)));
  const point=series[cursor];
  const metrics:[string,string,string,NodeId][]=[
    ['Revenue at risk',money(f.exposure),plan?money(Math.max(0,f.exposure-plan.revenueDelayedEur))+' avoided':'Unmitigated','value'],
    ['Units at risk',num(f.total),plan?num(plan.unitsLate)+' late with plan':ex.severity,'line'],
    ['Orders',num(f.orders),plan?plan.ordersOnTime+' on time with plan':'Exposed','order'],
    ['Time to impact',ex.daysToImpact+' d',plan?plan.lineIdleDays+' idle days with plan':'From detection','kit'],
  ];
  return <div className="stack">
    <span className="eyebrow">Exception · {f.ex.id}</span>
    <div className="si-metrics">{metrics.map(([label,value,delta,id])=>
      <button key={id} className="si-box" onClick={()=>locate(id)}>
        <small>{label}</small><b>{value}</b><span>{delta}</span>
      </button>)}</div>
    {point && <div className="stack si-box">
      <h3>Closing stock · sets</h3>
      <div className="row between"><code>{date(point.date)}</code>
        <b className="ai">{after.length?'Plan':'Stock'} · {num(point.units)}</b>
        {before.length>0&&<small>Baseline · {num(before.find(d=>d.date===point.date)?.units??0)}</small>}</div>
      <button aria-label="Locate inventory on floor" onClick={()=>locate('stock')}>
        <svg viewBox="0 0 336 118" onPointerMove={e=>{
          const r=e.currentTarget.getBoundingClientRect();
          hover(Math.min(series.length-1,Math.max(0,Math.round(((e.clientX-r.left)/r.width*336-10)/316*(series.length-1)))));
        }} onPointerLeave={()=>hover(null)}>
          {[13,44,75,106].map(n=><path d={'M10 '+n+'h316'} stroke="var(--line)" key={n}/>)}
          <polygon points={x(0)+','+y(0)+' '+path(series)+' '+x(series.length-1)+','+y(0)} fill="var(--violet)" opacity=".1"/>
          <polyline points={path(series)} stroke="var(--violet)" strokeWidth="2.3" fill="none"/>
          <polyline points={path(before)} stroke="var(--meta)" strokeDasharray="4 4" strokeWidth="1.75" fill="none"/>
          <path d={'M'+x(cursor)+' 6V111'} stroke="var(--deep)" strokeDasharray="2 2"/>
          <circle cx={x(cursor)} cy={y(point.units)} r="4" fill="var(--deep)"/>
        </svg>
      </button>
      <input aria-label="Inspect closing stock by day" type="range" value={cursor} max={series.length-1} onChange={e=>hover(e.target.valueAsNumber)}/>
      <small>Modelled working days. No measured output feed.</small>
    </div>}
    <OrderBook f={f}/>
    <Link className="si-link" to="/overview">All site metrics <ArrowRight/></Link>
  </div>;
}

export function Systems({f,tab,health,open}:{f:Frame;tab:Panel;health:SourceHealth[];open:Props['open']}){
  const users=usePersonaRoster();
  const audit=useActiveUser()?.permissions.includes('audit.read');
  if(tab==='Logic Sources')return <Logic f={f}/>;
  return <div className="stack">
    {tab!=='Systems of Action'&&<>
      <p>Source age at the simulation clock. Writes are local to this browser session.</p>
      <div>{health.map(s=>{
        const age=Math.round((Date.parse(DEMO_CLOCK)-Date.parse(s.asOf))/60000);
        const targets=f.plan?.writeBacks.filter(w=>w.system===s.source)??[];
        return <details className="si-record" key={s.source}>
          <summary className="row between"><span className="row">
            <i className="dot" data-state={s.state==='fresh'?'good':s.state==='unavailable'?'bad':'warn'}/>{s.label}</span>
            <code>{targets.length?'R / W':'READ'}</code><small>{s.state} · {age}m</small></summary>
          <time>{s.asOf}</time>{targets.map(w=><p key={w.recordRef}>{w.recordRef} · {w.description}</p>)}
        </details>;
      })}</div>
      {tab==='Integrations'&&<button className="ghost" onClick={()=>open('Logic Sources')}>Inspect logic sources</button>}
    </>}
    {tab!=='Data Sources'&&<>
      <h3>Simulated transactions</h3>
      {!f.history.length && <p>No approval requests for this exception.</p>}
      {f.history.map(a=><div className="si-box stack" key={a.id}>
        <Link to={'/approvals/'+a.id} className="si-link">{a.id} · {a.status} <ArrowRight/></Link>
        <code>{a.scenarioId}</code>
        <p>{a.decidedBy?'Decision by ':'Requested by '}{users?.find(u=>u.id===(a.decidedBy??a.requestedBy))?.name??a.decidedBy??a.requestedBy}</p>
        {a.decidedAt && <time>{a.decidedAt}</time>}
        {a.decision && <p>{a.decision.comment}</p>}
        <PlanSteps steps={a.writeBacks}/>
      </div>)}
      {audit?<Link className="si-link" to="/audit">Audit log <ArrowRight/></Link>:<small>Full audit access requires an audit-enabled role.</small>}
    </>}
  </div>;
}
