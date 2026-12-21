import { memo } from 'react';
import type { ReactNode } from 'react';
import type { Point, Zone } from './recovery';

// One oblique projection for the building, its routing paths and the ontology anchors.
export const project=(x:number,y:number,z=0):Point=>[440+x-.75*y,108+.30*x+.54*y-z];
const offset=(x:number,y:number,z=0)=>[x-.75*y,.30*x+.54*y-z].join(',');
const at=(x:number,y:number,z=0)=>'translate('+offset(x,y,z)+')';
const times=(n:number,fn:(i:number)=>ReactNode)=>Array.from({length:n},(_,i)=><g key={i}>{fn(i)}</g>);
const use=(id:string,x=0,y=0,z=0)=><use href={'#si-'+id} transform={at(x,y,z)}/>;

const finishes={
  wall:['#ffffff','#eff3f7','#d9e1eb'], floor:['url(#si-floor)','#d5dee9','#c2ccdc'],
  white:['#fff','#e1e8ef','#bdc9d6'], alloy:['#d9e1e9','#96a9b8','#75889b'],
  steel:['#99afc0','#53697f','#3d5269'], glass:['#eaf7ff','#b6d2e1','#a0c1d4'],
  rubber:['#48596e','#243649','#162538'], carton:['#f8e4c1','#dbba86','#b99a6d'],
  tape:['#fff1d4','#e7ce9f','#c8ac7e'], wood:['#dabc91','#b79562','#8f704b'],
  blue:['#bddbeb','#6f9fb9','#4d789d'], bin:['#d7e6df','#8fbba9','#699785'],
  yellow:['#ffe198','#f6b545','#da8c33'], label:['#fff','#fafcfe','#dfe7ed'],
  violet:['#e9e2ff','#b29aff','#8065d5'],
};
type Finish=keyof typeof finishes;
function block(x:number,y:number,z:number,w:number,d:number,h:number,f:Finish='white') {
  const [lid,front,side]=finishes[f];
  const a=offset(x,y,z+h),b=offset(x+w,y,z+h),c=offset(x+w,y+d,z+h),e=offset(x,y+d,z+h);
  const u=offset(x,y+d,z),v=offset(x+w,y+d,z),r=offset(x+w,y,z);
  return <g stroke="#344761" strokeOpacity=".13" strokeWidth=".55" strokeLinejoin="round">
    <polygon points={[e,c,v,u].join(' ')} fill={front}/>
    <polygon points={[c,b,r,v].join(' ')} fill={side}/>
    <polygon points={[a,b,c,e].join(' ')} fill={lid}/>
  </g>;
}
const floor=(x:number,y:number,z=0)=>'matrix(1 .3 -.75 .54 '+offset(x,y,z).replace(',',' ')+')';
function shadow(x:number,y:number,w:number,d:number){
  return <g transform={floor(x,y)}>
    <rect x={-3} y={-2} width={w+11} height={d+12} rx="5" fill="#627991" opacity=".10"/>
    <rect width={w+4} height={d+5} fill="#233953" opacity=".115"/>
  </g>;
}
function crate(x:number,y:number,z:number,f:Finish='carton'){
  return <g>{block(x,y,z,12,11,10,f)}{block(x+5,y,z+10,2,11,.25,'tape')}
    {block(x+1,y+11,z+4,3,.2,3,'label')}</g>;
}
function load(f:Finish){
  return <>{block(0,0,0,28,26,2,'wood')}{times(4,i=>block(i*7,0,2,5,26,1,'tape'))}
    {times(2,k=>times(4,i=>crate(1+14*(i%2),1+13*Math.floor(i/2),3+11*k,f)))}</>;
}
function rack(){
  return <>{shadow(0,0,112,28)}
    {times(5,i=>block(i*28,0,0,2,2,89,'steel'))}
    {times(3,k=><>
      {block(0,0,k*28+2,114,29,2,'steel')}
      {times(4,i=>use((i+k)%3?'load':'totes',i*28+1,1,k*28+4))}
      {block(0,29,k*28+3,114,1,2,'yellow')}
    </>)}
    {times(5,i=>block(i*28,28,0,2,2,89,'steel'))}
    {block(0,0,88,114,30,2,'alloy')}</>;
}
function display(){
  return <g transform="matrix(1 .3 0 1 0 0)">
    <rect width="34" height="20" rx="1.4" fill="#34475c"/>
    <rect x="1" y="1" width="32" height="18" fill="#f4fbff"/>
    <path d="M3 4H17 M3 7H9 M3 9H13" stroke="#8295aa" strokeWidth="1.2"/>
    <path d="M3 16L9 13L13 14L18 11L22 12L29 8" fill="none" stroke="currentColor" strokeWidth="1.6"/>
    <rect x="23" y="3" width="8" height="3" fill="currentColor" rx=".8"/>
  </g>;
}
function bench(){
  return <>{shadow(0,0,60,25)}
    {times(2,i=><>{block(i*56,1,0,2,2,51,'steel')}{block(i*56,21,0,2,2,21,'alloy')}</>)}
    {block(2,1,4,54,19,2,'alloy')}{block(3,3,6,19,16,14,'white')}
    {block(-1,0,20,61,26,3,'white')}{block(1,0,48,57,3,2,'alloy')}
    {block(2,0,24,54,3,3,'steel')}{block(22,1,26,2,3,9,'alloy')}
    {use('screen',6,3,47)}
    {block(5,10,23,31,13,.6,'steel')}{block(11,12,24,17,8,2,'alloy')}
    {times(3,i=><>{block(39,2+8*i,23,17,7,5,'blue')}{block(41,3+8*i,28,13,5,.3,'rubber')}</>)}
    {block(0,25,21,60,1,1,'alloy')}</>;
}
function worker(vest:boolean){
  return <g>
    <ellipse cx="2" cy="1" rx="10" ry="4.8" fill="#27394f" opacity=".17"/>
    <path d="M-3 -17L-4 -1H-7M3 -17L5 0H2" stroke="#2a3b54" strokeWidth="4" strokeLinecap="round" fill="none"/>
    <path d="M-5 -17L-6 -29Q0 -34 6 -28L5 -15Q0 -12 -5 -17Z" fill={vest?'#f39136':'#405c84'}/>
    <path d="M-5 -27L-8 -20L-11 -23M5 -26L9 -23L11 -26" stroke="#384d68" strokeWidth="3.5" strokeLinecap="round" fill="none"/>
    <path d="M-5 -20L5 -18M-4 -24L5 -22" stroke={vest?'#fff1a9':'#7d9bb8'} strokeWidth="1.5"/>
    <circle cy="-33" r="4" fill="#b57e62"/><path d="M-5 -34Q-5 -42 2 -39Q6 -38 5 -33L-6 -34" fill={vest?'#f4ae31':'#264466'}/>
  </g>;
}
function truck(){
  return <>{shadow(0,0,172,45)}
    {block(6,1,8,162,42,6,'rubber')}
    {times(5,i=><g transform={at([15,46,128,143,158][i]!,44,8)}>
      <ellipse rx="7" ry="8.5" fill="#263950"/><ellipse rx="4.4" ry="5" fill="#abbaCA"/><circle r="2.6" fill="#697c92"/></g>)}
    {block(0,0,15,34,43,28)}{block(4,0,43,30,43,6)}
    {block(1,43,29,20,1,12,'rubber')}{block(3,44,30,16,.4,10,'steel')}
    {block(0,43,15,33,1,3,'alloy')}{block(2,43,19,5,1,3,'yellow')}
    {block(38,0,16,136,44,42,'wall')}
    {times(16,i=>block(41+i*8,44,18,.5,.2,37,'white'))}
    {block(38,44,16,136,1,2,'alloy')}{times(6,i=>block(43+i*22,45,17,4,.5,1,'yellow'))}
    {block(170,0,16,4,45,42,'alloy')}</>;
}
function testCell(){
  return <>{shadow(0,0,55,47)}{block(0,0,0,55,46,22)}
    {block(0,0,22,54,45,3,'steel')}{block(0,0,25,54,4,41)}
    {block(1,3,25,4,40,40,'alloy')}{block(48,3,25,6,40,40,'white')}
    {block(15,12,25,25,19,9,'steel')}{block(25,12,34,7,7,18,'yellow')}
    {block(13,15,50,19,7,6,'yellow')}{block(13,16,41,5,5,9,'steel')}
    {block(0,0,64,55,45,5)}
    {block(2,43,24,2,3,40,'steel')}{block(48,43,24,2,3,40,'steel')}
    {block(52,42,28,14,6,28)}<g transform={at(52,49,52)}><g transform="scale(.4)">{use('screen')}</g></g>
    {block(47,5,69,3,3,6,'steel')}{block(47,5,75,3,3,5,'bin')}</>;
}
function forklift(){
  return <>{shadow(0,0,47,24)}{block(5,0,5,32,20,11,'yellow')}
    {times(2,i=><g transform={at(10+i*20,20,5)}><circle r="6" fill="#26384e"/><circle r="3" fill="#9aafbf"/></g>)}
    {block(11,4,16,11,12,8,'steel')}{block(10,1,16,2,18,19,'steel')}{block(27,1,16,2,18,19,'steel')}
    {block(7,0,34,25,21,3,'yellow')}{block(35,1,1,3,20,38,'rubber')}
    {times(2,i=>block(38,3+12*i,1,20,2,2,'steel'))}</>;
}

const bays: Record<Zone,[number,number,number,number]>={
  dock:[-195,42,327,186], quality:[20,310,213,208],stock:[184,8,318,144],
  kit:[186,185,285,92],line:[305,351,455,183],test:[597,199,196,118],ship:[545,15,236,142],
};
export const zones:Zone[]=['dock','stock','ship','kit','quality','test','line'];
export function Footprint({id}:{id:Zone}) {
  const [x,y,w,h]=bays[id];
  return <rect transform={floor(x,y)} width={w} height={h} rx="7" className="footprint"/>;
}

function zoneArt(id:Zone) {
  switch(id){
    case 'dock': return <>{times(2,i=><>
      {block(0,42+i*94,0,7,76,70,'alloy')}{block(6,49+i*94,0,2,62,62,'rubber')}
      {times(5,k=>block(8,51+i*94,44+k*4,1,58,3,'white'))}
      {use('truck',-175,58+i*94)}{use('load',36,68+i*94)}
      {use('crew',72,90+i*94)}{use('totes',78,57+i*94)}
    </>)}</>;
    case 'stock': return <>{times(3,i=>times(2,j=>use('rack',200+144*j,14+i*57)))}</>;
    case 'kit':return <>
      {times(2,i=>use('rack',202+126*i,195))}
      {times(6,i=>use(i%2?'totes':'load',207+i*37,236))}
      <g transform={at(190,275)}><g transform="matrix(1 .3 0 1 0 0)">
        <rect width="278" height="53" y="-53" fill="url(#si-mesh)" stroke="#657989" strokeWidth="2"/>
        {times(8,i=><path d={'M'+i*39.7+' 0v-56'} stroke="#6c8197" strokeWidth="2.2"/>)}
      </g></g>
      {use('person',459,254)}
    </>;
    case 'ship':return <>
      {times(2,k=>times(4,i=>use('load',570+i*34,25+35*k)))}
      {block(736,1,0,64,5,65,'steel')}{times(12,k=>block(739,6,k*5,58,1,4.7,'alloy'))}
      {use('lift',592,116)}{use('crew',683,129)}{use('load',716,110)}
    </>;
    case 'quality':return <>
      {times(2,k=><>{times(2,i=>use('bench',37+66*i,332+k*95))}
        {use(k?'crew':'person',78,375+k*95)}{use('person',146,369+k*95)}
        {use('totes',188,321+k*95)}{use('load',185,356+k*95)}</>)}
    </>;
    case 'line':return <>
      {times(2,k=><>
        {shadow(310,357+k*106,435,32)}
        {times(7,i=>use('bench',313+i*62,359+k*106))}
        {block(312,387+k*106,18,435,8,4,'steel')}
        {times(35,i=>block(313+i*12.4,387+k*106,22,10,8,.5,'alloy'))}
        {times(3,i=><>{use('person',351+i*139+k*22,405+k*106)}{use('totes',382+i*138,402+k*106)}</>)}
      </>)}
    </>;
    case 'test':return <>{block(580,180,0,230,6,72,'wall')}{use('screen',684,188,62)}
      {times(3,i=>use('cell',596+i*68,211))}{use('person',632,281)}{use('person',743,276)}
      {block(580,185,0,6,122,56,'wall')}{block(584,304,0,44,4,23,'glass')}
      {block(692,304,0,114,4,23,'glass')}</>;
  }
}

const shell=<>
  <defs>
    <linearGradient id="si-floor" x1="0" y1="0" x2=".5" y2="1"><stop stopColor="#e4eaf1"/><stop offset=".7" stopColor="#f9fbfc"/></linearGradient>
    <pattern id="si-mesh" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0H4V4" fill="none" stroke="#586f84" strokeWidth=".72"/></pattern>
    <pattern id="si-grid" width="83" height="83" patternUnits="userSpaceOnUse"><path d="M0 0H83V83" fill="none" stroke="#c8d4e0" strokeWidth=".8"/></pattern>
    <g id="si-load">{load('carton')}</g><g id="si-totes">{load('blue')}</g>
    <g id="si-rack">{rack()}</g><g id="si-screen">{display()}</g>
    <g id="si-bench">{bench()}</g><g id="si-cell">{testCell()}</g>
    <g id="si-truck">{truck()}</g><g id="si-crew">{worker(true)}</g>
    <g id="si-person">{worker(false)}</g><g id="si-lift">{forklift()}</g>
  </defs>
  <g transform={floor(8,10,-15)}>
    <rect width="810" height="555" fill="#7189aa" opacity=".27" style={{filter:'blur(15px)'}}/>
  </g>
  {block(0,0,-15,810,555,15,'floor')}
  <g transform={floor(0,0)}>
    <rect width="810" height="555" fill="url(#si-grid)"/>
    <g stroke="#eab308" strokeOpacity=".62" fill="none" strokeWidth="2.4">
      <path d="M10 249H156V7M169 6V292H475V8M515 9V171H792M18 296H247V533H18ZM292 534V336H789M293 434H774M563 176V315H792"/>
      {times(2,i=><rect x="17" y={48+i*94} width="112" height="70"/>)}
      {times(12,i=><path d={'M'+(159+i*7)+' 258v23'} strokeWidth="4"/>)}
      {times(8,i=><path d={'M257 '+(354+i*8)+'h26'} strokeWidth="4"/>)}
    </g>
  </g>
  {block(0,0,0,810,8,90,'wall')}{block(800,0,0,10,555,37,'wall')}
  {block(0,0,0,9,42,86,'wall')}{block(0,227,0,9,325,48,'wall')}
  {times(9,i=>block(8+i*94,7,0,6,5,90))}
  {block(508,5,0,7,148,80,'wall')}
  {block(273,496,0,6,57,48,'wall')}
</>;

export const Building = memo(function Building(){
  return shell;
});
const artwork=zones.map(zone=>zoneArt(zone));
export const Equipment=memo(function Equipment({id}:{id:Zone}){
  return artwork[zones.indexOf(id)];
});
export const FrontWall=memo(function FrontWall(){
  return <>{block(0,548,0,810,7,13,'wall')}{block(0,538,0,12,16,29,'wall')}{block(796,538,0,14,16,29,'wall')}</>;
});
export function Display({x}:{x:number}){
  return <g transform={at(x,10,78)}><g transform="scale(1.65)">{use('screen')}</g></g>;
}
