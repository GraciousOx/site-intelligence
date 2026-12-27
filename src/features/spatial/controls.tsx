import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, CaretDown, ChartLine, Cube, Database, FlowArrow, Graph, MagnifyingGlass,
  Moon, Sun, Minus, Pause, Play, PlugsConnected, Plus, Scan, Stack, TreeStructure, X, Path, Crosshair, List, Sparkle, CirclesThreePlus } from '@phosphor-icons/react';
import { NAV_ITEMS } from '../../app/nav-items';
import { useTheme } from '../../theme/theme-provider';
import { DensitySwitch } from '../../theme/density-switch';
import { RoleSwitcher } from '../../app/role-switcher';
import { ScopeFilters } from '../../app/scope-filters';
import { SearchField } from '../../app/search-field';
import { useActiveUser } from '../../services/service-provider';
import { caption, names, nodes, relations } from './ontology';
import type { Relation } from './ontology';
import type { Camera } from './camera';
import { date, fuzzy, money, num } from './recovery';
import type { Frame, Lens, Panel, NodeId } from './recovery';

const lenses=[['Facility Twin',Cube],['Ontology',Graph],['Synthesis',Stack]] as const;
const tabs=[['Analytics',ChartLine],['Workflows',FlowArrow],['Integrations',PlugsConnected]] as const;
const rails=[['Data Sources',Database],['Logic Sources',TreeStructure],['Systems of Action',CirclesThreePlus]] as const;
export type Controls={
  f:Frame; lens:Lens; panel:Panel|null; site:string; owner:string;
  change:(lens:Lens)=>void; open:(p:Panel)=>void; locate:(n:NodeId)=>void; search:()=>void;
};
export function Header({f,lens,panel,site,change,open,search}:Controls){
  const {theme,setTheme}=useTheme();
  const night=theme==='command';
  return <header className="si-bar glass">
    <div className="row si-brand">
      <button className="tool" aria-label="Workspace menu" title="Workspace menu" onClick={()=>open('Workspace')}>
        <List size={20}/></button>
      <span className="row"><Cube weight="duotone" size={25}/><b>Site Intelligence</b></span>
      <button className="tool si-site" onClick={()=>open('Supply recovery')} title="Switch plant or exception">
        <i className="dot" data-state={f.applied?'good':'warn'}/>{site}<CaretDown size={12}/>
      </button>
    </div>
    <div className="si-lenses" role="group" aria-label="Spatial view">
      {lenses.map(([name,Icon],i)=><button className="tool" key={name} aria-pressed={lens===name} onClick={()=>change(name)}
        title={name+' · '+(i+1)}><Icon size={17}/>{name}</button>)}
    </div>
    <nav className="row si-nav" aria-label="AI and human teaming">
      {tabs.map(([tab,Icon])=><button className="tool" key={tab} aria-pressed={panel===tab}
        aria-label={tab} title={tab} onClick={()=>open(tab)}><Icon size={18}/><span>{tab}</span></button>)}
      <button type="button" className="tool" aria-label="Dark mode" aria-pressed={night}
        title={night?'Switch to light mode':'Switch to dark mode'} onClick={()=>setTheme(night?'paper':'command')}>
        {night?<Sun size={19} aria-hidden="true"/>:<Moon size={19} aria-hidden="true"/>}
      </button>
      <button className="tool si-search" aria-label="Search commands and records" onClick={search}><MagnifyingGlass size={17}/><kbd>⌘K</kbd></button>
    </nav>
  </header>;
}
export function Menu({night,toggle}:{night:boolean;toggle:()=>void}){
  const user=useActiveUser();
  return <div className="stack">
    <div className="si-navgrid">{NAV_ITEMS.filter(i=>!i.disabledReason).map(item=>
      <Link key={item.id} to={item.to} state={item.id==='canvas'?{network:true}:null} className="si-box row between">{item.label}<ArrowRight/></Link>)}</div>
    <button className="ghost" onClick={toggle}>{night?'Daylight':'Night shift'} theme</button>
    <div className="si-original stack">
      <b>{user?.name}</b><RoleSwitcher stayOnTwin/><ScopeFilters/><SearchField/>
      <DensitySwitch/>
    </div>
  </div>;
}

export function Summary({f,open}:Controls){
  const type=f.ex.type.split('-').join(' ');
  const material=f.detail.impactChain.find(r=>r.kind==='material')?.label;
  const [part,grade]=material?.split(', ')??[];
  const item=part&&grade?grade+' '+part.charAt(0).toLowerCase()+part.slice(1):material;
  const title=f.ex.type==='supply-delay'&&item?item+' delayed':type.charAt(0).toUpperCase()+type.slice(1);
  return <>
    <button className="si-summary" onClick={()=>open('Workflows')}>
      <span className="eyebrow row"><i className="dot" data-state={f.recovered?'good':f.chapter===0?'warn':'bad'}/>
        {f.confirmed?'Approved plan':f.projected?'Recovery forecast':'Supply recovery'}</span>
      <h1>{f.step.orderId?f.step.orderId:title}</h1>
      <span className="si-stat">{f.due?(f.due.unitsLate?num(f.due.unitsLate)+' late':'On time'):money(f.delayed)}</span>
      <span className="si-note">{f.due?'Due '+date(f.step.stamp):f.projected?'delayed':'at risk'}</span>
      <p>{num(f.units)} units {f.projected?'late':'at risk'} · {f.orders} {f.orders===1?'order':'orders'}</p>
    </button>
    {f.plan&&<button className="si-recommend glass" onClick={()=>open('Workflows')}>
      <span className="row between"><span className="row ai"><Sparkle weight="duotone" size={16}/>
        {f.confirmed?'Executed in simulation':f.preset?.id===f.set.recommendedId?'Recommended':'Recovery option'}</span><ArrowRight size={17}/></span>
      <strong>{f.preset?.name??'Custom forecast'}</strong>
      <p>{f.plan.ordersOnTime}/{f.plan.ordersTotal} on time · {money(f.plan.addedCostEur)} cost</p>
    </button>}
  </>;
}

export function Palette({controls,close,review,trace,workbench}:{
  workbench:()=>void;
  controls:Controls;close:()=>void;review:(id:string)=>void;trace:(edge:Relation)=>void;
}){
  const {f,owner,open,change,locate}=controls;
  const dialog=useRef<HTMLDialogElement>(null);
  const navigate=useNavigate();
  const [query,type]=useState('');
  const [cursor,setCursor]=useState(0);
  useEffect(()=>{const el=dialog.current!;el.showModal();el.querySelector('input')?.focus();return ()=>el.close()},[]);
  const items=[
    ...nodes.map(id=>({title:names[id]+' · '+caption(id,f,owner),run:()=>locate(id)})),
    ...f.ex.affectedLines.map(o=>({title:o.orderId+' · '+o.productId,run:()=>locate('order')})),
    {title:f.ex.supplierId+' · '+f.ex.purchaseOrderId,run:()=>locate('dock')},
    {title:f.ex.id+' · '+f.ex.title,run:()=>open('Workflows')},
    ...relations.map(edge=>({title:names[edge.from]+' · '+edge.verb+' · '+names[edge.to],run:()=>trace(edge)})),
    ...lenses.map(([title])=>({title,run:()=>change(title)})),
    ...[...tabs,...rails].map(([title])=>({title,run:()=>open(title)})),
    ...f.set.scenarios.filter(s=>s.constraintCheck==='pass').map(s=>({title:s.id+' · '+s.name+' · review action',run:()=>review(s.id)})),
    ...NAV_ITEMS.filter(i=>!i.disabledReason).map(i=>({title:i.label,run:()=>navigate(i.to,{state:{network:true}})})),
    {title:'Engineering change workbench · Recovery agent',run:workbench},
    {title:'Search all identifiers',run:()=>open('Workspace')},
  ].filter(i=>fuzzy(i.title,query));
  function run(i:number){const item=items[i];if(item){close();item.run()}}
  useEffect(()=>{dialog.current?.querySelector('[aria-current=true]')?.scrollIntoView?.({block:'nearest'})},[cursor]);
  return <dialog className="si-modal si-palette" ref={dialog} aria-label="Search Site Intelligence"
    onCancel={e=>{e.preventDefault();close()}}>
    <div className="row"><MagnifyingGlass size={19}/>
      <input autoComplete="off" aria-label="Search the twin" placeholder="Find an asset, order, operator or action…" value={query}
        onChange={e=>{type(e.target.value);setCursor(0)}} onKeyDown={e=>{
          if(e.key==='Enter')run(cursor);
          if((e.key==='ArrowDown'||e.key==='ArrowUp')&&items.length){
            e.preventDefault();setCursor((cursor+(e.key==='ArrowDown'?1:-1)+items.length)%items.length);
          }
        }}/>
      <button className="tool" aria-label="Close search" onClick={close}><X size={16}/></button>
    </div>
    <div className="si-results">{items.map((item,i)=><button key={item.title+i} aria-current={i===cursor} onClick={()=>run(i)}>{item.title}</button>)}
      {!items.length&&<p>No match in this recovery. <button className="si-link" onClick={()=>{close();open('Workspace')}}>Search all identifiers</button></p>}
    </div>
  </dialog>;
}

type Replay={
  time:number;play:()=>void;playing:boolean;speed:number;faster:()=>void;seek:(t:number)=>void;
  guide:boolean;toggleGuide:()=>void;
};
export function Dock({controls,replay}:{controls:Controls;replay:Replay}){
  const {f,panel,open}=controls;
  const {time,play,playing,speed,faster,seek,guide,toggleGuide}=replay;
  const end=f.timeline.length-1;
  return <footer className="si-foot">
    <div className="si-replay glass">
      <button className="si-play" aria-label={playing?'Pause replay':'Play replay'} onClick={play}>
        {playing?<Pause weight="fill" size={17}/>:<Play weight="fill" size={17}/>}</button>
      <div className="si-time"><b>{f.step.label}</b><time>{date(f.step.stamp)} {f.step.stamp.slice(11,16)}</time></div>
      <button className="tool" title="Playback speed" aria-label={'Playback speed '+speed+'x'} onClick={faster}>{speed}×</button>
      <div className="si-track">
        <input type="range" min="0" max={end} step=".001" value={time} aria-label="Recovery timeline"
          style={{background:'linear-gradient(to right,var(--deep) '+time/end*100+'%,var(--stem) 0)'}}
          aria-valuetext={f.step.label} onChange={e=>seek(e.target.valueAsNumber)}/>
        <div>{f.timeline.map((ch,i)=><button key={i} style={{left:i/end*100+'%'}} aria-current={i===f.chapter}
          title={date(ch.stamp)+' · '+ch.label} onClick={()=>seek(i)}>{ch.label}</button>)}</div>
      </div>
      <button className="tool" aria-label="Guide camera through chapters" title="Follow chapters" aria-pressed={guide} onClick={toggleGuide}><Crosshair size={18}/></button>
    </div>
    <div className="row si-rails">{rails.map(([p,Icon])=><button key={p} aria-pressed={p===panel} onClick={()=>open(p)}
      className="glass tool"><Icon size={15}/>{p}</button>)}</div>
  </footer>;
}
export function Tools({camera,flow,paths,overlay,toggle}:{camera:Camera;flow:boolean;paths:()=>void;overlay:boolean;toggle:()=>void}){
  return <div className="si-tools glass">
    <button title="Zoom in" aria-label="Zoom in" onClick={()=>camera.zoom(1.22)}><Plus/></button>
    <button title="Zoom out" aria-label="Zoom out" onClick={()=>camera.zoom(1/1.22)}><Minus/></button>
    <button title="Reset camera · R" aria-label="Reset camera" onClick={camera.reset}><Scan/></button>
    <button title="Synthesis · O" aria-label="Toggle X-ray" aria-pressed={overlay} onClick={toggle}><Stack/></button>
    <button title="Flow paths · F" aria-label="Toggle flow paths" aria-pressed={flow} onClick={paths}><Path/></button>
  </div>;
}
