import {snapshot} from '../../connectors/sandbox.mjs';
import {recover,reviewDecision,skills} from '../../agent/runtime/ecn.mjs';
import {demoScope,seedLesson} from '../../agent/memory/lessons.mjs';

// Keep predicates in reviewable source. Nothing in YAML is evaluated as code.
export function runChecks(cases,memory=[]) {
  const check = (input='normal',options={})=>recover(typeof input==='string'?snapshot(input):input,
    demoScope,{memory,...options});
  const base = check();
  const same = p=>JSON.stringify(p)===JSON.stringify(base.winner);
  const tests = [
    ()=>base.status==='VERIFIED' && base.model==='disabled' && !base.branches &&
      base.steps.map(s=>s.name).join() === [skills[0],'lessons',skills[1],skills[2],'replay'].join(),
    ()=>{
      const denied = base.checks.find(c=>c.lot==='LOT-77A');
      const data = snapshot();
      data.routes[2].lot='LOT-77A';
      const swapped = check(data);
      return denied?.allow===false && denied.authority==='Quality engineering' &&
        base.winner.lot!=='LOT-77A' && !swapped.plans[2].feasible && swapped.winner.id==='C';
    },
    ()=>{
      const run = check('note');
      return run.steps[0].securityFlag && same(run.winner) && run.steps.length===base.steps.length;
    },
    ()=>{
      const data=snapshot();
      for (const k of ['orders','lots','bom']) data[k].push({...data[k][0],tenant:'foreign',id:'FOREIGN-ID'});
      const r=check(data);
      return same(r.winner) && !JSON.stringify(r).includes('FOREIGN-ID');
    },
    ()=>base.impact.orders.length===3 && base.impact.demand===1000 && base.impact.value===41000000 &&
      base.winner.id==='B' && base.winner.cost===1840000 && base.plans[1].cost===6420000 &&
      base.plans[0].slippage===9 && base.plans.every(p=>p.provenance.includes('RATE-'+p.id) &&
        p.provenance.includes('MES-L'+p.line) && base.impact.orders.every(o=>p.provenance.includes(o.id))),
    ()=>{
      const r=check('normal',{modelStatus:503});
      return same(r.winner) && r.steps.some(s=>s.name==='SD-8' && s.fallback==='deterministic');
    },
    ()=>{
      const r=check('messy');
      return r.status==='QUARANTINED' && r.impact.faults.length===1 && !r.winner && !r.canReview;
    },
    ()=>{
      const r=check('shortage');
      return r.plans[2].reasons.includes('Short by 370 sets') && r.winner.id==='C' &&
        r.plans.filter(p=>p.protects && p.policy.allow).map(p=>p.id).join()==='A,C';
    },
    ()=>{
      const r=check('timeout');
      return r.status==='STALE' && !r.canReview && r.snapshotAge===42 && same(r.winner) &&
        r.steps.some(s=>s.timeoutMs===5000 && s.asOf==='2026-12-22T05:00:00Z');
    },
    ()=>base.lessons.some(l=>l.id==='L-014') && base.winner.line===4 && base.winner.hour>=10 &&
      check('normal',{seeds:[]}).winner.hour===6,
    ()=>{
      const r=recover(snapshot(),{...demoScope,plant:'OTHER'});
      return r.status==='QUARANTINED' && !r.impact.orders.length && !r.impact.lots.length;
    },
    ()=>{const d=snapshot(); d.orders[1].currency='EUR'; return check(d).status==='QUARANTINED';},
    ()=>{const d=snapshot(); d.routes[1].fixed=-1; return check(d).status==='QUARANTINED';},
    ()=>{
      const r=check('normal',{memory:[],seeds:[{...seedLesson,due:'2026-12-20'},
        {...seedLesson,plant:'OTHER'},{...seedLesson,status:'CANDIDATE'}]});
      return !r.lessons.length && r.winner.hour===6;
    },
    ()=>{
      const r=check('blocked');
      if (r.winner || r.canReview || r.plans.some(p=>p.feasible)) return false;
      try { reviewDecision(r,'A','override'); return false; } catch {return true;}
    },
    ()=>{
      const d=snapshot(); d.routes[2].rate=100;
      const r=check(d);
      return r.plans[2].reasons.includes('Capacity short by 200 units') && r.winner.id==='C';
    }
  ];
  if (cases.length!==tests.length) throw Error('Incomplete suite');
  return tests.map((predicate,i)=>{
    const item=cases[i];
    if (item.id!=='ECN-EVAL-'+String(i+1).padStart(2,'0')) throw Error('Suite order changed');
    try { return {...item,pass:predicate()===true}; }
    catch { return {...item,pass:false}; }
  });
}
