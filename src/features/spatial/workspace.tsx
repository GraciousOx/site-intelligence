import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X, ArrowRight } from '@phosphor-icons/react';
import { useActiveUser, usePersonaRoster, useService } from '../../services/service-provider';
import { useTheme } from '../../theme/theme-provider';
import { SimulationControls } from '../../app/simulation-controls';
import { useShellStore } from '../../app/providers';
import type { Approval, ExceptionDetail, ExceptionRow, Levers, ScenarioSet, Scope, SourceHealth, TopologyNode } from '../../types';
import { Header, Summary, Dock, Tools, Menu, Palette } from './controls';
import { Analytics, Inspector, Systems } from './insights';
import { Receipt, Workflow } from './decision';
import { anchors, graphPosition, names, physical } from './ontology';
import type { Selection } from './ontology';
import { Scene } from './scene';
import { useCamera } from './camera';
import { frame, landed, money, sameLevers } from './recovery';
import type { Lens, NodeId, Panel } from './recovery';
import workbenchDocument from '../../../ui/workbench/Site-Intelligence-Workbench.html?raw';
import './tokens.css';
import './scene.css';
import './workspace.css';

type BaseProps={scope:Scope;badge:ReactElement};
type Data={
  reviewId:string|undefined;rememberReview:(id:string|undefined)=>void;
  rows:ExceptionRow[];row:ExceptionRow;detail:ExceptionDetail;set:ScenarioSet;
  approvals:Approval[];plants:TopologyNode[];health:SourceHealth[];select:(id:string)=>void;
};

export default function Workspace({scope,badge}:BaseProps){
  const service=useService();
  const client=useQueryClient();
  const user=useActiveUser();
  const [choice,select]=useState<string>();
  // Keep the review drawer open across a persona change only if the case is still in scope.
  const [reviewId,rememberReview]=useState<string>();
  const options=useQuery({queryKey:['listExceptions','twin',scope,user?.id],queryFn:()=>service.listExceptions({},scope)});
  const approvals=useQuery({queryKey:['listApprovals','twin',scope,user?.id],queryFn:()=>service.listApprovals({},scope)});
  const health=useQuery({queryKey:['getSourceCatalogue','twin'],queryFn:()=>service.getSourceCatalogue()});
  const sites=useQuery({queryKey:['getTopology','twin',scope,user?.id],queryFn:()=>service.getTopology(scope)});
  const rows=options.data?.data??[];
  const queue=approvals.data?.data??[];
  const row=rows.find(r=>r.id===choice)??rows.find(r=>r.status==='open' && queue.some(a=>a.exceptionId===r.id&&a.status==='pending'))
    ??rows.find(r=>r.status==='open'&&r.severity==='critical')??rows.find(r=>r.status==='open')??rows[0];
  // Keep the decision in view after a write moves it out of the open queue.
  useEffect(()=>{if(approvals.isSuccess && row && choice!==row.id)select(row.id)},[choice,row?.id,approvals.isSuccess]);
  const detail=useQuery({queryKey:['getExceptionDetail','twin',row?.id,user?.id],enabled:!!row,
    queryFn:()=>service.getExceptionDetail(row!.id)});
  const plans=useQuery({queryKey:['getScenarioSet','twin',row?.id,user?.id],enabled:!!row,
    queryFn:()=>service.getScenarioSet(row!.id)});
  const error=[options,approvals,health,sites,detail,plans].find(q=>q.isError)?.error;
  const empty=options.isSuccess && !row;
  if(error||empty||!detail.data||!plans.data||!sites.data||!health.data||!approvals.data||!row)
    return <div className="si si-fallback stack">
      <div>{badge}<SimulationControls/></div>
      <h2 role={error?'alert':'status'}>{error?'Unable to load this recovery':empty?'No exceptions in this scope':'Preparing facility…'}</h2>
      {error&&<p>{error.message}</p>}
      {(error||empty)&&<button className="ghost" onClick={()=>void client.invalidateQueries()}>Refresh data</button>}
      <Link className="si-link" to="/canvas" state={{network:true}}>Open Map canvas and filters <ArrowRight/></Link>
    </div>;
  return <Board key={row.id} badge={badge} rows={rows} row={row} select={select} detail={detail.data.data}
    reviewId={reviewId} rememberReview={rememberReview}
    set={plans.data.data} plants={sites.data.data.plants} approvals={queue} health={health.data.data.health}/>;
}

function Board({row,rows,detail,set,select,plants,approvals,health,badge,reviewId,rememberReview}:Data & {badge:ReactElement}){
  const roster=usePersonaRoster();
  const settings=useShellStore(s=>s.simulationOpen);
  const camera=useCamera();
  const {theme,setTheme}=useTheme();
  const night=theme==='command';
  const workbench=useRef<HTMLDialogElement>(null);
  const [mounted,mount]=useState(false);
  function launchWorkbench(){
    play(false);
    mount(true);
    workbench.current?.showModal();
  }
  function closeWorkbench(){
    mount(false);
    try {
      const saved=window.localStorage.getItem('site-intelligence:theme');
      if(saved==='paper'||saved==='command')setTheme(saved);
    } catch { /* The embedded demo also supports tab-only themes. */ }
  }
  const [panel,setPanel]=useState<Panel|null>(reviewId===row.id?'Workflows':null);
  useEffect(()=>rememberReview(panel==='Workflows'?row.id:undefined),[panel,row.id,rememberReview]);
  const [selected,pick]=useState<Selection>(null);
  const [lens,setLens]=useState<Lens>('Facility Twin');
  const [flow,setFlow]=useState(false);
  const [palette,search]=useState(false);
  const [receipt,notify]=useState<Approval|null>(null);
  const [time,seek]=useState(detail.exception.status==='resolved'?2:1);
  const [speed,rate]=useState(1);
  const [guide,guiding]=useState(false);
  const [playing,play]=useState(false);
  const [scenarioId,choose]=useState<string|undefined>(()=>[...approvals].reverse()
    .find(a=>a.exceptionId===row.id && a.status==='pending')?.scenarioId);
  const [levers,custom]=useState<Levers|null>(null);
  const [simulate,preview]=useState(false);
  const chapter=Math.floor(time);
  const f=frame(row,detail,set,approvals,chapter,scenarioId,levers,simulate);
  const end=f.timeline.length-1;
  const owner=roster?.find(u=>u.id===f.ex.ownerId)?.name??f.ex.ownerId;
  const plant=plants.find(p=>p.id===row.plantId);
  const site=plant?.label??row.plantId;
  const coords=plant?plant.latitude.toFixed(4)+'°, '+plant.longitude.toFixed(4)+'°':'';
  const lastTrigger=useRef<HTMLElement|null>(null);
  const drawer=useRef<HTMLElement>(null);
  const close=()=>{
    setPanel(null);pick(null);
    lastTrigger.current?.focus({preventScroll:true});
  };
  const open=(next:Panel)=>{
    if(panel===next){close();return}
    if(!panel && document.activeElement instanceof HTMLElement)lastTrigger.current=document.activeElement;
    setPanel(next);
  };
  function change(next:Lens){
    setLens(next);camera.reset();
  }
  const focus=(node:NodeId)=>{
    const mode=lens==='Facility Twin'&&!physical(node)?'Synthesis':lens;
    setLens(mode);
    camera.focus(mode==='Facility Twin'?anchors[node]:graphPosition(node,mode==='Synthesis',camera.portrait));
  };
  const locate=(node:NodeId)=>{
    pick(node);focus(node);
    if(!panel||panel==='Workspace')setPanel('Inspector');
  };
  const toggle=()=>change(lens==='Synthesis'?'Facility Twin':'Synthesis');
  const paths=()=>{if(lens!=='Facility Twin')change('Facility Twin');setFlow(!flow)};
  const jump=(value:number)=>{play(false);seek(value)};
  const togglePlay=()=>{if(time>=end)seek(0);play(!playing)};
  const selectPlan=(id:string)=>{choose(id);custom(null)};
  function adjust(l:Levers){
    const match=set.scenarios.find(s=>sameLevers(s,l)&&s.constraintCheck==='pass');
    if(match)selectPlan(match.id);
    else custom(l);
    preview(true);play(false);
  }
  function success(a:Approval){
    notify(a);play(false);preview(false);
    if(landed(a)){seek(end);choose(a.scenarioId);setPanel('Systems of Action');camera.reset()}
    else if(a.status==='approved'){seek(1);setPanel('Systems of Action')}
  }
  function dismiss(){
    close();if(simulate)preview(false);
  }
  useEffect(()=>{
    if(panel) {drawer.current?.scrollTo?.(0,0);drawer.current?.focus({preventScroll:true})}
  },[panel]);
  useEffect(()=>{
    if(!playing)return;
    const clock=window.setInterval(()=>seek(v=>Math.min(end,v+speed/60)),50);
    return ()=>window.clearInterval(clock);
  },[playing,speed,end]);
  useEffect(()=>{if(time>=end)play(false)},[time,end]);
  useEffect(()=>{
    if(guide){pick(f.step.focus);focus(f.step.focus)}
  },[chapter,guide]);
  useEffect(()=>{
    function keys(e:KeyboardEvent){
      if(settings||palette||document.querySelector('dialog[open]')||e.altKey||e.defaultPrevented)return;
      const key=e.key.toLowerCase();
      if(key==='escape'){if(simulate)preview(false);else close();return}
      if((e.target as Element)?.closest?.('input,textarea,select,[contenteditable=true]'))return;
      if(key==='/'||((e.metaKey||e.ctrlKey)&&key==='k')){e.preventDefault();search(true);return}
      if(e.ctrlKey||e.metaKey)return;
      switch(key){
        case '1':change('Facility Twin');break;
        case '2':change('Ontology');break;
        case '3':change('Synthesis');break;
        case 'o':toggle();break;
        case 'r':camera.reset();break;
        case 'f':paths();break;
        case ' ':
          if((e.target as Element)?.closest?.('button,a,summary,[role=button]'))return;
          e.preventDefault();if(!e.repeat)togglePlay();
      }
    }
    window.addEventListener('keydown',keys,true);
    return ()=>window.removeEventListener('keydown',keys,true);
  });
  const controls={f,lens,panel,site,owner,change,open,locate,search:()=>search(true)};
  const replay={time,speed,playing,guide,toggleGuide:()=>guiding(!guide),seek:jump,play:togglePlay,
    faster:()=>rate(speed===1?2:speed===2?5:1)};
  const searchProps={...controls,open:setPanel};
  return <div className="si si-board" data-night={night} data-panel={!!panel} data-preview={simulate}>
    <Header {...controls}/>
    <div className="si-field">
      <Scene camera={camera} lens={lens} flow={flow} f={f} owner={owner} selected={selected}
        pick={s=>{pick(s);setPanel('Inspector')}} focus={focus} dismiss={dismiss}/>
      {camera.view.k===1 && !simulate && <Summary {...controls}/>}
      {simulate&&<button className="glass si-preview" onClick={()=>preview(false)}>
        <b>Simulation preview</b> · {money(f.exposure-f.delayed)} less delayed <X size={15}/></button>}
      {guide&&!simulate&&<div className="glass si-guide">{f.step.label} · {names[f.step.focus]}</div>}
      <Tools camera={camera} flow={flow} paths={paths} overlay={lens==='Synthesis'} toggle={toggle}/>
      <div className="si-badge">{badge}<SimulationControls/></div>
      {f.confirmed&&<button className="glass si-delta" onClick={()=>{jump(1);preview(false)}}>{money(f.exposure)} → {money(f.delayed)} delayed · Compare</button>}
    </div>
    <Dock controls={controls} replay={replay}/>
    {panel&&<aside tabIndex={-1} ref={drawer} aria-label={panel} className="si-drawer glass">
      <div className="row between si-drawer-head"><h2>{panel}</h2>
        <button className="tool" aria-label="Close drawer" onClick={close}><X size={17}/></button>
      </div>
      {panel==='Workflows'&&<button type="button" className="ghost" onClick={launchWorkbench}>
        Engineering change workbench <ArrowRight size={15}/>
      </button>}
      {panel==='Supply recovery'?<div className="stack">
        {Array.from(new Set(rows.map(r=>r.plantId))).map(id=><section key={id}>
          <h3>{plants.find(p=>p.id===id)?.label??id}</h3>
          {rows.filter(r=>r.plantId===id).map(r=><button key={r.id} className="si-case si-record"
            aria-current={r.id===row.id} onClick={()=>{select(r.id);close()}}>
            <small>{r.id} · {r.status} · {r.severity}</small><b>{r.title}</b>
          </button>)}
        </section>)}
      </div>:panel==='Workspace'?<Menu night={night} toggle={()=>setTheme(night?'paper':'command')}/>:
        panel==='Inspector'?<Inspector {...controls} coords={coords} selected={selected} trace={()=>change('Synthesis')}/>:
        panel==='Workflows'?<Workflow f={f} locate={locate} choose={selectPlan} adjust={adjust}
          simulate={()=>{play(false);preview(!simulate);camera.reset()}} success={success}/>:
        panel==='Analytics'?<Analytics {...controls}/>:
        <Systems f={f} tab={panel} health={health} open={open}/>}
    </aside>}
    <dialog className="si-workbench" ref={workbench} aria-label="Engineering change recovery" onClose={closeWorkbench}>
      <button type="button" className="ghost" onClick={()=>workbench.current?.close()}>← Return to Facility Twin</button>
      {mounted&&<iframe title="Engineering change workbench" srcDoc={workbenchDocument}/>}
    </dialog>
    {palette&&<Palette controls={searchProps} workbench={launchWorkbench} close={()=>search(false)}
      review={id=>{selectPlan(id);setPanel('Workflows')}}
      trace={edge=>{change('Synthesis');pick(edge);setPanel('Inspector')}}/>}
    {receipt&&<Receipt record={receipt} close={()=>notify(null)}/>}
    {receipt&&landed(receipt)&&<svg className="si-pulse" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="M84 54Q57 22 40 61T55 97"/>
    </svg>}
  </div>;
}
