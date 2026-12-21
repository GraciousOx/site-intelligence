import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, Cube, Graph, Stack, Moon, Sun, Plus, Minus, Scan, X, Path, Sparkle, Play, Pause } from '@phosphor-icons/react';
import { Scene } from '../src/features/spatial/scene';
import { useCamera } from '../src/features/spatial/camera';
import { anchors, graphPosition, names, relations } from '../src/features/spatial/ontology';
import type { Selection, SceneFrame } from '../src/features/spatial/ontology';
import type { Lens, NodeId } from '../src/features/spatial/recovery';
import '../src/features/spatial/tokens.css';
import '../src/features/spatial/scene.css';
import '../src/features/spatial/workspace.css';
import './tour.css';

const lenses = [['Facility Twin', Cube], ['Ontology', Graph], ['Synthesis', Stack]] as const;
const stages = ['Delivery delay', 'Line impact', 'Transfer', 'Dispatch'];
const notes: Record<NodeId,string> = {
  dock:'The inbound truck is late. The receiving team checks which parts will miss the production run.',
  quality:'Incoming kits pass inspection before they enter stock.',
  stock:'The storage area has 30 spare kits available to transfer to the line.',
  kit:'Kitting prepares one set of parts for each finished unit.',
  line:'Assembly can complete one unit for every kit it receives.',
  test:'The test bench checks each assembled unit before release.',
  ship:'Dispatch can ship only units that have passed the test bench.',
  order:'One illustrative order calls for 100 units. Each late unit leaves one position unfilled.',
  owner:'The planning team chooses how many spare kits to move to the line.',
  value:'The commitment is to deliver all 100 units on time.',
};

function Tour(){
  const camera = useCamera();
  const [lens, setLens] = useState<Lens>('Facility Twin');
  const [selected, select] = useState<Selection>(null);
  const [night, theme] = useState(false);
  const [chapter, seek] = useState(1);
  const [kits, transfer] = useState(30);
  const [flow, showFlow] = useState(false);
  const [playing, play] = useState(false);
  const [compare, setCompare] = useState(false);
  const node = typeof selected === 'string' ? selected : selected?.from;
  const panel = compare || !!node;
  const projected = chapter >= 2;
  const moved = projected ? kits : 0;
  const units = 30 - moved;
  const f: SceneFrame = {
    chapter, projected, confirmed:false, units, orders:1, total:100, covered:100-units, delayed:null,
    step:{}, stock:{units:30-moved}, plan:{levers:{airSets:0,transferSets:moved}}, reading:{unitsLate:units},
    ex:{type:'supply-delay',lineId:'Assembly line',purchaseOrderId:'Inbound kits',materialId:'Parts kit',
      plantId:'Demo factory',id:'Simulation',affectedLines:[]},
    status(id){
      if (id==='owner') return 'info';
      if (id==='quality' || id==='test' || (chapter===0 && id!=='dock')) return 'idle';
      if (!units) return 'good';
      if (id==='dock'||id==='line'||id==='value') return 'bad';
      return 'warn';
    },
  };
  function close(){ select(null);setCompare(false) }
  function pick(s: Selection){ setCompare(false);select(s) }
  function change(next: Lens){ setLens(next); camera.reset() }
  function review(){ play(false);select(null);setCompare(true);camera.reset() }
  function jump(i: number){ play(false);seek(i) }
  function toggle(){ if (chapter===3) seek(0);play(!playing) }
  useEffect(()=>{
    if (!playing) return;
    if (chapter===3){ play(false);return }
    const timer=window.setTimeout(()=>seek(chapter+1),3200);
    return ()=>window.clearTimeout(timer);
  },[chapter,playing]);
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if (e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented) return;
      if (e.key==='Escape') close();
      if (e.target instanceof HTMLInputElement) return;
      const choice = lenses[Number(e.key)-1];
      if (choice) change(choice[0]);
      if (e.key==='f') showFlow(!flow);
      if (e.key==='r') camera.reset();
      if (e.key==='o') change(lens==='Synthesis'?'Facility Twin':'Synthesis');
      if (e.key===' ' && e.target===document.body){e.preventDefault();toggle()}
    }
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });
  return <main className="si si-board tour" data-night={night} data-panel={panel} data-preview={projected}>
    <header className="si-bar glass">
      <div className="row si-brand"><Cube size={24} weight="duotone"/><b>Site Intelligence</b></div>
      <div className="si-lenses" role="group" aria-label="View">
        {lenses.map(([label,Icon])=><button key={label} className="tool" aria-pressed={lens===label}
          onClick={()=>change(label)}><Icon size={17}/>{label}</button>)}
      </div>
      <div className="row"><button className="tool" onClick={review}><Sparkle size={16}/>Simulate</button>
        <button className="tool" aria-label="Night shift" aria-pressed={night} onClick={()=>theme(!night)}>{night?<Sun size={18}/>:<Moon size={18}/>}</button>
      </div>
    </header>
    <div className="si-field">
      <Scene camera={camera} f={f} lens={lens} flow={flow} selected={selected} owner="Planning"
        pick={pick} dismiss={close} focus={id=>camera.focus(lens==='Facility Twin'?anchors[id]:graphPosition(id,lens==='Synthesis',camera.portrait))}/>
      {camera.view.k===1&&<>
        <button className="si-summary" onClick={review}>
          <span className="eyebrow row"><i className="dot" data-state={units?'bad':'good'}/>Supply recovery</span>
          <h1>{chapter===3?'Dispatch forecast':projected?'Transfer forecast':'Inbound kits delayed'}</h1>
          <span className="si-stat">{100-units}%</span> <span className="si-note">on time</span>
          <p>{units} of 100 units {chapter===3?'late':'at risk'}</p>
        </button>
        <button className="si-recommend glass" onClick={review}>
          <span className="row between ai"><Sparkle/>{projected?'Simulation':'Recovery option'}<ArrowRight/></span>
          <strong>Transfer {kits} spare {kits===1?'kit':'kits'}</strong><p>{70+kits} of 100 units on time</p>
        </button>
      </>}
      <div className="si-tools glass">
        <button aria-label="Show flow" aria-pressed={flow} onClick={()=>{change('Facility Twin');showFlow(!flow)}}><Path/></button>
        <button aria-label="Zoom in" onClick={()=>camera.zoom(1.25)}><Plus/></button>
        <button aria-label="Zoom out" onClick={()=>camera.zoom(.8)}><Minus/></button>
        <button aria-label="Reset camera" onClick={camera.reset}><Scan/></button>
      </div>
      <span className="si-badge chip">Illustrative simulation</span>
    </div>
    <footer className="tour-controls glass">
      <button className="action" aria-label={playing?'Pause':'Play'} onClick={toggle}>{playing?<Pause/>:<Play weight="fill"/>}</button>
      {stages.map((label,i)=><button className="tool" key={label} aria-current={chapter===i} onClick={()=>jump(i)}>
        <i className="dot"/>{label}</button>)}
    </footer>
    {panel&&<aside className="si-drawer glass" aria-label="Details">
      <div className="row between si-drawer-head"><h2>{node?names[node]:'Simulate recovery'}</h2>
        <button className="tool" aria-label="Close" onClick={close}><X size={18}/></button></div>
      <div className="stack">
        {node?<>
          <p>{notes[node]}</p>
          <span className="eyebrow">Connections</span>
          {relations.filter(r=>r.from===node||r.to===node).map(r=><button className="ghost" key={r.verb}
            onClick={()=>{change('Synthesis');pick(r.from===node?r.to:r.from)}}>{names[r.from]} {r.verb.toLowerCase()} {names[r.to]} <ArrowRight/></button>)}
          <button className="action" onClick={review}>Compare recovery</button>
        </>:<>
          <p>A late delivery leaves assembly with 70 kits for 100 units. Each spare kit transferred from storage covers one more unit.</p>
          <label className="stack">Transfer {kits} of 30 spare kits
            <input type="range" min="0" max="30" value={kits} onChange={e=>{transfer(Number(e.target.value));jump(2)}}/>
          </label>
          <div className="si-box stack" aria-live="polite"><span className="eyebrow">Dispatch forecast</span>
            <b className="metric">{70+kits}% on time</b>
            <p>{30-kits} {kits===29?'unit':'units'} late · {30-kits} spare {kits===29?'kit':'kits'} remaining</p>
          </div>
          <button className="action" onClick={()=>{jump(2);close()}}>Simulate on Twin <ArrowRight/></button>
          <button className="ghost" onClick={()=>{jump(1);close()}}>Return to baseline</button>
        </>}
      </div>
    </aside>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Tour/>);
