import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Building, Display, Equipment, Footprint, FrontWall, zones } from './architecture';
import { activate, anchors, caption, Graph, graphPosition, names } from './ontology';
import type { SceneProps } from './ontology';
import type { Camera } from './camera';
import { money, num } from './format';
import type { Lens, NodeId, Point, Zone } from './recovery';

const aisle=[[402,249],[495,374],[899,484]] as const;
const conveyor=[[460,307,432,130],[381,365,432,129]].map(([x,y,w,h])=>'M'+x+' '+y+'l'+w+' '+h).join(' ');
const labels:Record<Zone,Point>={
  dock:[332,38],stock:[810,60],ship:[1168,191],kit:[474,229],quality:[105,472],line:[540,622],test:[1150,506],
};
export function Scene({camera,lens,flow,dismiss,...props}:Omit<SceneProps,'hover'> & {
  camera:Camera;lens:Lens;flow:boolean;dismiss:()=>void;
}){
  const {f,owner,pick,focus,selected}=props;
  const [over,hover]=useState<NodeId|null>(null);
  const twin=lens==='Facility Twin', overlay=lens==='Synthesis';
  const {view:{x,y,k},scale,size,direct}=camera;
  const zoomed=k>1.28;
  const node=direct||size.w<680?null:over;
  const [nx,ny]=node?(twin?anchors[node]:graphPosition(node,overlay,camera.portrait)):[0,0];
  const style={
    transform:'translate('+x+'px,'+y+'px) scale('+k+')',
    transition:direct?'none':undefined,
  };
  const tip:CSSProperties={left:Math.max(6,Math.min(size.w-234,size.w/2+x+(nx-640)*scale*k-114)),
    top:Math.max(6,Math.min(size.h-155,size.h/2+y+(ny-345)*scale*k-166))};
  const pos=(id:NodeId)=>typeof selected==='string'?selected===id:selected?.from===id||selected?.to===id;
  return <div className="si-stage" onPointerLeave={()=>hover(null)}>
    <svg ref={camera.surface} className="si-scene" {...camera.handlers}
      role="group" aria-label={lens+' · '+f.ex.plantId}
      onClick={e=>{if(!(e.target as Element).closest('[role=button]'))dismiss()}}>
      <g className="camera" style={style}>
        <svg width="100%" height="100%" viewBox="0 0 1280 690" overflow="visible">
          <g className="si-building" data-lens={lens} aria-hidden={!twin}>
            <g transform="translate(440 108)">
              <Building/>
              {zones.map(id=><g key={id} data-state={f.status(id)} data-picked={pos(id)}
                className="si-object zone" role="button" tabIndex={twin?0:-1}
                aria-label={names[id]+' · '+caption(id,f,owner)}
                onKeyDown={activate(()=>pick(id))} onClick={()=>pick(id)} onDoubleClick={()=>focus(id)}
                onPointerEnter={()=>hover(id)} onPointerLeave={()=>hover(null)}>
                <Footprint id={id}/><Equipment id={id}/>
                {id==='dock'?<Display x={68}/>:id==='ship'?<Display x={602}/>:null}
              </g>)}
              <FrontWall/>
            </g>
            {twin && <g className="si-flows" aria-hidden="true">
              {(flow||f.projected) && <path className={'stream route '+(f.projected?'preview':'')}
                d={'M'+anchors.dock+' L'+aisle[0]+' L'+anchors.kit+' L'+aisle[1]+' L'+anchors.line+' L'+aisle[2]+' L'+anchors.test+' L'+anchors.ship}/>}
              {f.projected && !!f.plan?.levers.transferSets && <path className="stream route preview"
                d={'M'+anchors.stock+' Q883 207 '+anchors.kit}/>}
              {f.projected && !!f.plan?.levers.airSets && <path className="stream route preview"
                d={'M'+anchors.dock+' Q430 58 '+anchors.kit}/>}
              {f.reading && f.reading.unitsLate<f.total && <path className="stream production"
                d={conveyor}/>}
            </g>}
            {twin && zones.map(id=>{
              const [a,b]=anchors[id], [u,v]=labels[id];
              const active=f.status(id)==='bad'||pos(id);
              const detail=zoomed||pos(id);
              const sub=id==='line'?num(f.units)+' late':caption(id,f,owner);
              const title=id==='line'?f.ex.lineId:names[id];
              const width=Math.max(title.length*8.2+52,detail?sub.length*7.6+28:0);
              return <g key={id} className="si-pin" data-state={f.status(id)}
                onClick={e=>{e.stopPropagation();pick(id)}} onDoubleClick={()=>focus(id)}
                onPointerEnter={()=>hover(id)} onPointerLeave={()=>hover(null)}>
                <path d={'M'+a+' '+b+'L'+u+' '+v} stroke="var(--signal)" strokeWidth="1.6" opacity=".8"/>
                {active&&<circle className="beacon" cx={a} cy={b} r="13" fill="var(--signal)"/>}
                <circle cx={a} cy={b} r={active?7:5} stroke="white" strokeWidth="2.5" fill="var(--signal)"/>
                <g transform={'translate('+u+' '+v+') scale('+Math.max(.74,Math.min(1.84,1/(scale*k)))+')'}>
                  <rect x={-width/2} y="-17" rx="16" width={width} height={detail?53:34} fill="var(--paper)" stroke={active?'var(--signal)':'var(--line)'} strokeWidth="1.3"/>
                  <circle cx={15-width/2} r="4" fill="var(--signal)"/>
                  <text x="7" y="5" fontSize="14" fontWeight="600">{title}</text>
                  {detail&&<text y="23" fontSize="12">{sub}</text>}
                </g>
              </g>;
            })}
          </g>
          {!twin && <g className="si-graph" data-portrait={camera.portrait} key={lens}><Graph {...props} portrait={camera.portrait} hover={hover} synthesis={overlay}/></g>}
        </svg>
      </g>
    </svg>
    {node && <div className="si-callout glass" style={tip} data-state={f.status(node)}>
      <div className="row between"><code>{caption(node,f,owner)}</code><i className="dot" data-state={f.status(node)}/></div>
      <h3>{names[node]} · {f.ex.plantId}</h3>
      <small>{owner} · {f.ex.id}</small>
      <div className="row between"><b className="metric">{f.covered===null?'—':f.covered+'%'}</b><small>Units covered</small></div>
      <p>{f.delayed===null?num(f.units)+' units late':money(f.delayed)+' in delayed revenue'}</p>
    </div>}
  </div>;
}
