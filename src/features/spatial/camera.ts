import { useEffect, useRef, useState } from 'react';
import type { PointerEvent, MouseEvent } from 'react';
import type { Point } from './recovery';

const origin={k:1,x:0,y:0};
const clamp=(n:number)=>Math.max(.62,Math.min(n,4));
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function about(view:typeof origin, factor:number, [x,y]:Point, [u,v]:Point=[x,y]){
  const k=clamp(view.k*factor);
  return {k,x:u-(x-view.x)*k/view.k,y:v-(y-view.y)*k/view.k};
}

export function useCamera(){
  const surface=useRef<SVGSVGElement>(null);
  const [view,move]=useState(origin);
  const active=useRef(new Map<number,Point>());
  const moved=useRef(false);
  const [direct,setDirect]=useState(false);
  const [size,setSize]=useState({w:1280,h:690});
  const scale=Math.min(size.w/1280,size.h/690);
  useEffect(()=>{
    const svg=surface.current;
    if(!svg)return;
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(([entry])=>{
      if(entry && entry.contentRect.width && entry.contentRect.height)
        setSize({w:entry.contentRect.width,h:entry.contentRect.height});
    });
    observer?.observe(svg);
    let timer:number;
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();
      const {left,top,width,height}=svg.getBoundingClientRect();
      const anchor:Point=[e.clientX-left-width/2,e.clientY-top-height/2];
      setDirect(true);
      move(v=>about(v,Math.exp(-e.deltaY*(e.ctrlKey?.01:.002)),anchor));
      window.clearTimeout(timer);timer=window.setTimeout(()=>setDirect(false),130);
    };
    svg.addEventListener('wheel',wheel,{passive:false});
    return ()=>{observer?.disconnect();svg.removeEventListener('wheel',wheel);window.clearTimeout(timer)};
  },[]);
  const point=(e:PointerEvent<SVGSVGElement>):Point=>{
    const r=e.currentTarget.getBoundingClientRect();
    return [e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2];
  };
  const release=(e:PointerEvent<SVGSVGElement>)=>{
    active.current.delete(e.pointerId);
    if(!active.current.size)setDirect(false);
  };
  const handlers={
    onPointerDown(e:PointerEvent<SVGSVGElement>){
      if(e.button!==0)return;
      if(!active.current.size)moved.current=false;
      active.current.set(e.pointerId,point(e));
      if(active.current.size>1)moved.current=true;
    },
    onPointerMove(e:PointerEvent<SVGSVGElement>){
      const old=active.current.get(e.pointerId);
      if(!old)return;
      const next=point(e);
      if(!moved.current && distance(old,next)<4)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      moved.current=true;setDirect(true);
      const other=[...active.current].find(([key])=>key!==e.pointerId)?.[1];
      if(other){
        const ratio=distance(other,next)/Math.max(1,distance(other,old));
        move(v=>about(v,ratio,other));
      }else move(v=>about(v,1,old,next));
      active.current.set(e.pointerId,next);
    },
    onPointerUp:release,onPointerCancel:release,
    onPointerLeave(e:PointerEvent<SVGSVGElement>){if(!e.currentTarget.hasPointerCapture(e.pointerId))release(e)},
    onClickCapture(e:MouseEvent){if(moved.current && e.detail)e.stopPropagation()},
  };
  const portrait=size.w<680 && size.h>size.w*1.35;
  return {surface,view,direct,handlers,scale,size,portrait,reset:()=>move(origin),
    zoom:(by:number)=>move(v=>about(v,by,[0,0])),
    focus:([x,y]:Point,k=1.72)=>move({k,x:(640-x)*scale*k,y:(345-y)*scale*k})};
}
export type Camera=ReturnType<typeof useCamera>;
