import { ClipboardText, CurrencyEur, Factory, Van, Package, Truck, User, Warehouse, Microscope, Cpu } from '@phosphor-icons/react';
import type { KeyboardEvent } from 'react';
import type { Frame, NodeId, Point, Zone } from './recovery';
import { money, num, date } from './format';
import { project } from './architecture';

export const names: Record<NodeId,string>={
  dock:'Receiving',quality:'Inspection',stock:'High-bay storage',kit:'Kitting',line:'Assembly',
  test:'Testing',ship:'Dispatch',owner:'Owner',order:'Orders',value:'Commitment',
};
export const anchors:Record<NodeId,Point>={
  dock:project(-80,139,26),quality:project(103,408,21),stock:project(336,91,89),
  kit:project(326,236,43),line:project(524,413,22),test:project(710,258,48),
  ship:project(690,78,26),owner:[163,548],order:[873,556],value:[1076,632],
};
const positions:Record<NodeId,Point>={
  dock:[155,169],stock:[570,105],ship:[1030,140],quality:[190,377],
  kit:[465,315],line:[680,450],test:[942,327],order:[935,527],value:[1080,620],owner:[334,569],
};
const icons={dock:Truck,stock:Warehouse,ship:Van,quality:Microscope,kit:Package,
  line:Factory,test:Cpu,order:ClipboardText,value:CurrencyEur,owner:User};
export const nodes=Object.keys(names) as NodeId[];
export const physical=(node:NodeId):node is Zone=>node!=='owner'&&node!=='order'&&node!=='value';
export type Relation={from:NodeId;to:NodeId;verb:string;route?:boolean};
export const relations:Relation[]=[
  {from:'dock',to:'kit',verb:'Supplies',route:true},
  {from:'dock',to:'quality',verb:'Receives'},
  {from:'quality',to:'kit',verb:'Verifies'},
  {from:'stock',to:'kit',verb:'Replenishes'},
  {from:'kit',to:'line',verb:'Feeds',route:true},
  {from:'line',to:'test',verb:'Produces'},
  {from:'test',to:'ship',verb:'Releases'},
  {from:'owner',to:'line',verb:'Plans'},
  {from:'line',to:'order',verb:'Fulfils',route:true},
  {from:'order',to:'value',verb:'Commits',route:true},
];
// Visuals need only a projection of the case. The isolated public tour never imports the service.
export type SceneFrame = Pick<Frame, 'chapter'|'status'|'projected'|'confirmed'|'total'|'units'|'covered'|'orders'> & {
  ex: Pick<Frame['ex'],'id'|'type'|'lineId'|'materialId'|'plantId'|'purchaseOrderId'|'affectedLines'>;
  delayed:number|null;
  step:{orderId?:string};
  plan:{levers:{airSets:number;transferSets:number}}|null|undefined;
  reading:{unitsLate:number}|null|undefined;
  stock?:{units:number}|undefined;
  due?:{unitsLate:number}|undefined;
};
export function caption(id:NodeId,f:SceneFrame,owner:string){
  const {ex,step,stock,due}=f;
  switch(id){
    case 'dock':return ex.purchaseOrderId;
    case 'quality':return ex.type.includes('quality')?'Quality hold':'Lot inspection';
    case 'stock':return stock ? num(stock.units)+(stock.units===1?' set left':' sets left') : ex.plantId;
    case 'kit':return ex.materialId;
    case 'line':return ex.lineId;
    case 'test':return ex.affectedLines[0]?.productId??ex.plantId;
    case 'ship':return due ? (due.unitsLate?num(due.unitsLate)+' late':'On time') : ex.affectedLines[0]?date(ex.affectedLines[0].dueDate):ex.plantId;
    case 'owner':return owner;
    case 'order':return step.orderId??num(f.orders)+(f.orders===1?' order':' orders');
    case 'value':return f.delayed===null?(f.units?num(f.units)+' late':'On time'):money(f.delayed)+' delayed';
  }
}

export const activate=(run:()=>void)=>(e:KeyboardEvent<SVGGElement>)=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();run()}
};
export type Selection=NodeId|Relation|null;
export type SceneProps={
  f:SceneFrame; owner:string; selected:Selection; pick:(node:Selection)=>void;
  focus:(node:NodeId)=>void; hover:(node:NodeId|null)=>void;
};
// A portrait graph can use the space above and below the floor without shrinking the labels.
const portraitPositions:Record<NodeId,Point>={
  dock:[262,-342],quality:[1018,-342],stock:[262,-12],kit:[1018,-12],
  owner:[262,318],line:[1018,318],test:[262,648],order:[1018,648],
  ship:[262,978],value:[1018,978],
};
export function graphPosition(id:NodeId,synthesis:boolean,portrait=false):Point{
  if(portrait)return portraitPositions[id];
  if(!synthesis)return positions[id];
  const [x,y]=anchors[id];
  if(id==='ship')return [x+44,y-94];
  if(id==='stock')return [x,y-70];
  return [x,y-39];
}
export function Graph({f,owner,selected,pick,focus,hover,synthesis,portrait}:SceneProps & {synthesis:boolean;portrait:boolean}){
  const pos=(node:NodeId)=>graphPosition(node,synthesis,portrait);
  const factor=portrait?1.88:1;
  const trace=selected!==null;
  const links=relations.map(edge=>edge.from==='kit'&&f.projected?
    {...edge,verb:f.plan?.levers.transferSets?'Transfer':f.plan?.levers.airSets?'Expedite':'Feeds'}:edge);
  const target=typeof selected==='string'?selected:selected?.from;
  const visible=(e:Relation)=>!target||e.from===target||e.to===target||
    (e.route && links.some(l=>l.route && (l.from===target||l.to===target)));
  return <>
    {!portrait&&<path d="M20 446L388 21L1255 209L918 678Z" className="si-plane"/>}
    {synthesis && nodes.filter(physical).map(id=><g key={id}>
      <path d={'M'+pos(id)+'L'+anchors[id]} stroke="var(--deep)" strokeDasharray="2 4" strokeWidth="1.5"/>
      <circle cx={anchors[id][0]} cy={anchors[id][1]} r="4" fill="var(--violet)"/>
    </g>)}
    {links.map(edge=>{
      const {from,to,verb}=edge;
      const [x,y]=pos(from),[u,v]=pos(to);
      const active=trace?visible(edge):edge.route && (f.chapter>0 || from==='dock');
      const path='M'+x+' '+y+' C'+(x+(u-x)*.37)+' '+y+' '+(u-(u-x)*.37)+' '+v+' '+u+' '+v;
      const color=active?(f.projected?'var(--violet)':from==='dock'?'var(--warn)':'var(--deep)'):'var(--stem)';
      const width=verb.length*7+24;
      const labelX=(x+u)/2;
      const labelY=(y+v)/2+(portrait&&v!==y?42:0);
      return <g key={from+to} className="si-object edge" data-dim={!visible(edge)}
        role="button" aria-label={names[from]+' '+verb+' '+names[to]} tabIndex={0}
        onClick={()=>pick(edge)} onKeyDown={activate(()=>pick(edge))}>
        <path d={path} stroke="transparent" strokeWidth="22" fill="none"/>
        <path d={path} fill="none" stroke={color} strokeWidth={active?2.6:1.6}
          className={f.projected&&edge.route&&!f.confirmed?'stream':''}/>
        <g transform={'translate('+labelX+' '+labelY+') scale('+factor+')'}>
          <rect x={-width/2} y="-13" rx="13" width={width} height="26" fill="var(--tag)" stroke={active?'var(--edge)':'none'}/>
          <text y="4" className="verb">{verb}</text>
        </g>
      </g>;
    })}
    {nodes.map(id=>{
      const Icon=icons[id];
      const [x,y]=pos(id);
      const active=target===id;
      return <g key={id} transform={'translate('+x+' '+y+') scale('+factor+')'} className="si-object node" role="button"
        aria-label={names[id]+' · '+caption(id,f,owner)} tabIndex={0} data-state={f.status(id)}
        data-dim={!links.some(e=>visible(e)&&(e.from===id||e.to===id))}
        onClick={()=>pick(id)} onDoubleClick={()=>focus(id)} onKeyDown={activate(()=>pick(id))}
        onPointerEnter={()=>hover(id)} onPointerLeave={()=>hover(null)}>
        <ellipse cy="5" rx="48" ry="22" fill="var(--stem)" opacity=".45"/>
        <ellipse rx="47" ry="22" fill="var(--paper)" stroke={active?'var(--violet)':'var(--edge)'} strokeWidth={active?3:1.4}/>
        <ellipse rx="37" ry="16" fill="var(--wash)"/>
        <Icon x={-26} y={-47} size={52} weight="duotone" color="var(--deep)"/>
        <circle cx="38" cy="-10" r="6" fill="var(--signal)" stroke="var(--paper)" strokeWidth="2"/>
        <text y="40" className="node-label">{names[id]}</text>
        <text y="56" className="node-meta">{caption(id,f,owner)}</text>
      </g>;
    })}
  </>;
}
