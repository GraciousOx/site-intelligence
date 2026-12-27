import {rank} from '../../agent/skills/material_shortage_replan/executor.mjs';
import {harness,skills} from '../../agent/runtime/ecn.mjs';

const labels = {normal:'Revision B → C',shortage:'Inventory shortage',hold:'Quality hold',timeout:'MES unavailable',messy:'Conflicting BOM units',blocked:'All lots on hold',note:'Untrusted PO note'};
const dollars = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const usd = cents=>dollars.format(cents/100);
const esc = value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const action = (key,name,style='',enabled=true)=>`<button type="button" class="${style}" data-act="${key}" ${enabled?'':'disabled'}>${name}</button>`;
const source = (label,row)=>`<details class="source"><summary>${esc(label)}</summary><pre>${esc(JSON.stringify(row,null,2))}</pre></details>`;
const hourText = hour=>String(hour).padStart(2,'0')+':00';
const diff = (mark,message,label,row)=>`<div class="change"><b data-type="${mark}">${mark}</b><span>${esc(message)}</span>${source(label,row)}</div>`;

function rail(state) {
  const {checks,run,fault}=state;
  return `<nav aria-label="Recovery tests"><h2>Test an episode</h2>
    ${Object.entries(labels).map(([id,title])=>`<button data-act="case-${id}" aria-pressed="${fault===id}">${title}</button>`).join('')}
    <h2>Skills in this run</h2>
    ${['Trace order impact','Check lot certificates','Replan material'].map((label,i)=>{
      const step=run.steps.find(s=>s.name===skills[i]);
      return `<div class="pair"><span>${label}</span><code>${step?step.ms.toFixed(1)+' ms':'—'}</code></div>`;
    }).join('')}
    <h2>Active lessons</h2>
    ${run.lessons.map(l=>`<p><code>${l.id}</code> · ${l.id==='L-014'?'Tuesday calibration, 06–10':'One extra inspection hour'}</p>`).join('') || 'None applied'}
    <h2>Evaluation</h2>
    <details id="results"><summary>${checks.filter(c=>c.pass).length} / ${checks.length} checks passed</summary>
    ${checks.map(c=>`<p class="${c.pass?'':'warn'}">${c.pass?'✓':'×'} T${c.tier} · ${esc(c.scenario)}</p>`).join('')}</details>
    ${action('verify','Run SD-8 check')}
    ${action('boundary','Check local mode')}
    <p class="quiet">Synthetic inputs · Local storage · No KMS connection · Unsigned demo</p>
    </nav>`;
}

function card(p,selected,best) {
  const baseline=p.id==='0';
  const metric=baseline?p.exposure:p.cost;
  const status=!p.feasible?'Blocked':p.slippage?'Late':best?'Recommended':'On time';
  return `<button class="option ${best?'best':''}" data-act="plan-${p.id}" aria-pressed="${selected}">
    <span class="cap">${baseline?'Baseline':'Option '+p.id}</span>
    <strong>${p.name}</strong><b class="figure ${baseline?'warn':''}">${usd(metric)}</b>
    <small>${baseline?'Revenue at risk':'Direct cost'}</small>
    <span class="ruler"><i class="${baseline?'loss':''}" style="width:${100*metric/45000000}%"></i><i class="band" style="width:${100*p.variance/45000000}%"></i></span>
    <small>${p.feasible?(p.slippage?'+'+p.slippage:'0')+' days late':'No valid start'}</small>
    <span class="ruler"><i class="loss" style="width:${10*p.slippage}%"></i></span>
    <span class="verdict ${!p.protects?'warn':''}">${status}</span>
    </button>`;
}

function comparison(state,p) {
  const {run,data}=state;
  const {winner,impact,plans}=run;
  if (impact.faults.length) return `<h1>Resolve the units before planning</h1>
    <section role="alert"><h2>Quarantined · ${impact.faults.length} conflict</h2>
    ${impact.faults.map(f=>`<p class="warn">${esc(f.source)} · ${esc(f.reason)}</p>`).join('')}
    <p>Ask engineering to confirm the quantity per unit. Costs and delivery estimates are withheld.</p>
    ${source('Compare PLM rows',data.bom)}</section>`;
  const denied=run.checks.filter(c=>!c.allow);
  const lot=impact.lots.find(l=>l.id===p.lot);
  const alt=rank(plans).filter(q=>q.id!==p.id);
  return `${run.snapshotAge!==null?`<p class="alert" role="alert">MES timed out · ${run.snapshotAge} min old · ${esc(data.mes.snapshot)} · Review paused</p>`:''}
    ${impact.securityFlag?'<p class="alert" role="alert">PO note isolated. No instructions were executed.</p>':''}
    <h1>${winner?`${run.canReview?'Option':'Provisional option'} ${winner.id} keeps all ${impact.orders.length} orders on time for <em>${usd(winner.cost)}</em>`:'No eligible route can meet every date'}</h1>
    <p class="intro">Revision C affects ${impact.demand.toLocaleString('en-US')} units worth ${usd(impact.value)}. Waiting delays delivery by ${plans[0].slippage} days.</p>
    <section><div class="pair"><h2>Compare responses</h2><code>$0–450k · 0–10 days</code></div>
    <div class="grid">${plans.map(q=>card(q,q.id===p.id,q.id===winner?.id)).join('')}</div>
    <small class="legend"><i class="band"></i> Estimated extra cost · ${p.id==='0'?'Waiting adds no direct cost.':'Up to '+usd(p.variance)+' for '+p.name+'.'} Revenue at risk is separate from spending.</small></section>
    <section><div class="pair"><h2>${p.id==='0'?'Baseline':'Option '+p.id} · ${p.feasible?'Schedule changes':'Blocked route'}</h2><code>${p.owner}</code></div>
    ${!p.feasible?`<p class="alert">${esc(p.reasons.join(' · '))}</p>`:`
    ${diff('+',p.lot+' · '+impact.demand*impact.part.perUnit+' sets for revision C',lot.cert,lot)}
    ${impact.orders.map(o=>diff('+',o.units+' units → Line '+p.line+' · '+p.day+' at '+hourText(p.hour),o.id,o)).join('')}`}
    ${denied.map(c=>diff('−',c.lot+' · '+c.reason,c.cert,impact.lots.find(l=>l.id===c.lot))).join('')}
    ${diff('~',usd(p.fixed)+' fixed + '+usd(p.unit)+' per unit · '+p.capacity+' units available','RATE-'+p.id,data.routes.find(r=>r.id===p.id))}
    <div class="pair">${source(impact.part.id,impact.part)}${source('MES-L'+p.line,{...data.mes,line:p.line,hours:p.hours,setup:p.setup,rate:p.rate})}</div>
    ${!p.protects && alt.length?`<p>On-time alternatives · ${alt.map(q=>action('plan-'+q.id,q.id+' · '+usd(q.cost))).join(' ')}</p>`:''}
    </section>
    <details id="trace"><summary>Self-check · ${plans.length} routes · ${rank(plans).length} on time · ${denied.length} lots denied</summary>
    ${plans.map(q=>`<p>${q.name} · ${esc(q.reasons.join(' · ') || (q.slippage?q.slippage+' days late':'Eligible'))}</p>`).join('')}
    ${run.steps.map(s=>source(s.name+' · '+s.ms.toFixed(2)+' ms',s)).join('')}
    </details>`;
}

function governance(state) {
  const {candidate,shadow,ready,decision,actual,run}=state;
  const phase=candidate?.status;
  return `<section><h2>Lesson review · L-041</h2>
    <p>Fixture F-12 · Tuesday</p>
    <div class="mono">− Resume at 10:00<br><span class="good">+ Add an hour for inspection</span></div>
    ${phase?`<p class="cap">${esc(phase.replaceAll('_',' '))}</p>`:''}
    ${!phase || phase==='DEPRECATED'?
      `<small>Record a decision and its outcome to propose this preference.</small>
      ${action('propose','Propose lesson','',ready && !!decision && !!actual && run.winner?.line===4)}`:
      phase==='APPROVED_ACTIVE'?`<p>Review due ${esc(candidate.due.slice(0,10))}</p>${action('rollback','Roll back lesson','',ready)}`:
      `${action('shadow','Replay 16 checks','',ready)}
      ${shadow?`<p>Baseline → candidate · Line 4</p><code>${shadow.before} → ${shadow.after} · ${shadow.price}</code>
      ${shadow.tiers.map(t=>`<div class="pair"><span>Tier ${t.id}</span><code>${t.before} → ${t.after} / ${t.count}</code></div>`).join('')}`:''}
      ${action('promote','Approve local lesson','primary',ready && phase==='SHADOW_VERIFIED' && shadow?.pass===true)}
      ${action('reject','Reject and archive','',ready)}`}
    </section>`;
}

function inspector(state,p) {
  const {run,log,ready,decision,actual}=state;
  const head=log.at(-1)?.entry_sha256;
  const override=p && p.id!==run.winner?.id;
  const canApprove=ready && run.canReview && p?.protects && state.checks.every(c=>c.pass);
  return `<aside><h2>Policy · POL-007</h2>
    ${p?`<p class="${p.policy.allow?'good':'warn'}">${p.policy.allow?'✓ Qualified':'× Denied'} · ${p.lot}</p>`:'<p>Awaiting corrected inputs</p>'}
    ${run.checks.filter(c=>!c.allow).map(c=>`<p class="warn">${c.lot} → ${c.authority}<br><small>${c.reason}</small></p>`).join('')}
    <section><h2>Human review</h2>
    ${decision?`<p class="good">Logged option ${decision.selected} · ${usd(decision.forecast)}</p>
    <p>${esc(decision.reason)} · Cost change ${usd(decision.delta)}</p>
    ${actual?`<p>Reported ${usd(actual.cost)} · ${actual.met?'On time':'Late'} · ${usd(actual.cost-decision.forecast)} vs. forecast</p>`:
      `<label>Simulated actual cost ($)<input id="actual" type="number" min="0" step="1" max="1000000" value="${decision.forecast/100}"></label>
      <label>Delivery<select id="delivery"><option>On time</option><option>Late</option></select></label>
      ${action('actual','Record outcome','',ready)}`}
      ${action('rerun','New review','',ready)}`:
    `${override && p.protects?'<label>Why change the plan?<select id="reason"><option value="">Choose a reason</option><option>Fixture availability</option><option>Supplier reliability</option><option>Labor availability</option></select></label>':''}
    ${action('review',p?.protects?'Log decision · '+p.id:'Review unavailable','primary',!!canApprove)}
    <small>Simulated plant lead · No orders or machines change.</small>`}</section>
    <section><h2>F-50 audit log</h2>
    <code class="digest">${head?esc(head):'Awaiting a verified record'}</code>
    ${action('export','Export JSONL · '+log.length+' records','',log.length>0 && ready)}
    <small>SHA-256 chain · This browser only</small></section>
    ${governance(state)}</aside>`;
}

export function view(state) {
  const {run,selection}=state;
  const p=run.plans.find(q=>q.id===selection) ?? run.winner ?? run.plans[0];
  return `<header><strong>Site Intelligence</strong><span class="site">STUTTGART-02</span>
    <span class="mode">Read only · Model off · ${harness}</span>
    ${action('commands','Search ⌘K') }${action('theme',state.dark?'Light mode':'Dark mode')}</header>
    ${state.notice?`<div class="notice" role="status">${esc(state.notice)} ${action('dismiss','Dismiss')}</div>`:''}
    <div class="layout">${rail(state)}
    <main><div class="cap">Recovery Agent &nbsp; / &nbsp; ECN-4418 &nbsp; / &nbsp; 22 Dec 2026</div>
    ${comparison(state,p)}</main>${inspector(state,p)}</div>`;
}

export {action,hourText,usd};
