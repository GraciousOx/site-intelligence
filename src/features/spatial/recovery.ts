import { solveSupplyDelay } from '../../domain/solver/solve-supply-delay';
import { DEMO_CLOCK } from '../../types';
import type {
  Approval, ExceptionDetail, ExceptionRow, Levers, Scenario, ScenarioSet, SolverCase, SolverResult,
} from '../../types';

export const money = (value: number) => new Intl.NumberFormat('en-US', {
  style:'currency', currency:'EUR', maximumFractionDigits:0,
}).format(value);
export const num = (value:number) => value.toLocaleString('en-US');
export const date = (iso:string) => new Date(iso.slice(0,10) + 'T00:00:00Z')
  .toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});

export type Lens = 'Facility Twin' | 'Ontology' | 'Synthesis';
export type Panel = 'Analytics' | 'Workflows' | 'Integrations' | 'Data Sources' | 'Logic Sources'
  | 'Systems of Action' | 'Inspector' | 'Workspace' | 'Supply recovery';
export type Status = 'good' | 'warn' | 'bad' | 'idle' | 'plan' | 'info';
export type Zone = 'dock'|'quality'|'stock'|'kit'|'line'|'test'|'ship';
export type NodeId = Zone|'owner'|'order'|'value';
export type Point = [number,number];
export type Chapter = {label:string; stamp:string; focus:NodeId; orderId?:string};

export function chapters(detail:ExceptionDetail, set:ScenarioSet): Chapter[] {
  const ex = detail.exception;
  const days = set.replayCase?.orders ?? ex.affectedLines;
  const sorted = [...days].sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  const opening = set.replayCase?.windowStart ?? DEMO_CLOCK;
  const detection = ex.type.includes('quality') ? 'quality' : ex.type.includes('capacity') ? 'line' : 'dock';
  return [
    {label:'Detected',stamp:ex.detectedAt,focus:detection},
    {label:'Line impact',stamp:DEMO_CLOCK,focus:'line'},
    {label:set.scenarios.length ? 'Plan forecast' : 'Order review',stamp:opening,focus:'kit'},
    ...sorted.map((row):Chapter=>({label:row.orderId,stamp:row.dueDate,focus:'order',orderId:row.orderId})),
  ];
}

// A sweep is read-only. Calling solveScenario on each slider tick would append spurious audit events.
export function frontier(input:SolverCase) {
  const {airSets,transferSets} = input;
  if (airSets.step <= 0 || transferSets.step <= 0) return [];
  const feasible: SolverResult[] = [];
  for (let a=0; a<=airSets.max; a+=airSets.step) {
    for (let t=0; t<=transferSets.max; t+=transferSets.step) {
      const plan=solveSupplyDelay(input,{airSets:a,transferSets:t});
      if (plan.constraintCheck==='pass' && plan.unitsLate===0) feasible.push(plan);
    }
  }
  return feasible.sort((a,b)=>a.addedCostEur-b.addedCostEur);
}

export function previewOf(set:ScenarioSet,id:string|undefined,levers:Levers|null):SolverResult|undefined {
  if (set.replayCase && levers) return solveSupplyDelay(set.replayCase,levers);
  return set.scenarios.find(s=>s.id===(id??set.recommendedId) && s.constraintCheck==='pass')
    ?? set.scenarios.find(s=>s.constraintCheck==='pass');
}

export function landed(record:Approval|undefined) {
  return record?.status==='approved' && record.writeBacks.length>0 &&
    record.writeBacks.every(w=>w.state==='succeeded');
}

export function frame(row:ExceptionRow,detail:ExceptionDetail,set:ScenarioSet,approvals:Approval[],
    chapter:number,selection:string|undefined,levers:Levers|null,simulate:boolean) {
  const ex=detail.exception;
  const timeline=chapters(detail,set);
  const step=timeline[chapter]??timeline[0]!;
  const history=approvals.filter(a=>a.exceptionId===ex.id);
  const executed=history.find(landed);
  const applied=ex.status==='resolved' && !!executed;
  const plan=previewOf(set,selection??(applied?executed?.scenarioId:undefined),levers);
  const preset=set.scenarios.find(s=>s===plan);
  const pending=history.find(a=>a.scenarioId===preset?.id && a.status==='pending');
  const confirmed=applied && executed?.scenarioId===preset?.id && !simulate && chapter>=2;
  const projected=!!plan && (simulate || chapter>=2);
  const baseline=set.scenarios.find(s=>s.origin==='solver' && !s.levers.airSets && !s.levers.transferSets);
  const reading=projected ? plan : baseline;
  const total=set.replayCase?.orders.reduce((n,o)=>n+o.quantity,0)
    ?? ex.affectedLines.reduce((n,o)=>n+o.unitsAtRisk,0);
  const units=reading?.unitsLate??total;
  const exposure=baseline?.revenueDelayedEur??row.revenueAtRiskEur;
  const delayed=reading?.revenueDelayedEur??exposure;
  const orders=reading?.ordersTotal??ex.affectedLines.length;
  const onTime=reading?.ordersOnTime;
  const covered=total?Math.max(0,Math.round(100*(total-units)/total)):null;
  const data=reading?.dailyClosingStock??detail.stockSeries;
  const stock=data.filter(d=>d.date<=step.stamp.slice(0,10)).at(-1);
  const due=reading?.orders.find(o=>o.orderId===step.orderId);
  const recovered=!!reading && units===0;
  const trigger=timeline[0]!.focus;
  const status=(node:NodeId):Status=>{
    if (node==='owner') return 'info';
    if (node==='quality' && trigger!=='quality') return 'idle';
    if (node==='test') return 'idle';
    if (chapter===0 && !simulate && node!==trigger) return 'idle';
    if (node==='ship' && due) return due.unitsLate?'bad':'good';
    if (projected && node==='kit' && plan?.sideEffects.length) return 'warn';
    if (recovered) return 'good';
    if (projected && node==='dock') return 'plan';
    if (node===trigger || node==='line' || node==='value') return 'bad';
    return 'warn';
  };
  return {row,detail,set,ex,timeline,step,history,executed,applied,confirmed,plan,preset,pending,
    projected,baseline,reading,total,units,exposure,delayed,orders,onTime,covered,stock,due,status,
    recovered,simulate,chapter};
}
export type Frame = ReturnType<typeof frame>;

export const sameLevers=(s:Scenario, l:Levers)=>s.levers.airSets===l.airSets && s.levers.transferSets===l.transferSets;
export function fuzzy(label:string, query:string){
  let at=0;
  const source=label.toLowerCase();
  for (const letter of query.toLowerCase().replace(/\s/g,'')) {
    const found=source.indexOf(letter,at);
    if (found<0) return false;
    at=found+1;
  }
  return true;
}
