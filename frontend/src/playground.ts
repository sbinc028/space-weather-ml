import {latest,type Row} from './data';
import {pressure,vector} from './observatory';

export const AU=149_597_870.7, MOON_DISTANCE=384_400, L1_DISTANCE=1_500_000;
export const LIGHT=299_792.458;
export const DEFAULTS={speed:400,density:5,bx:3,by:2,bz:-3};
export type Conditions=typeof DEFAULTS;
export const limits={speed:[100,2000],density:[0,100],bx:[-100,100],by:[-100,100],bz:[-100,100]} as const;
export function travelSeconds(distance:number,speed:number){
  return Number.isFinite(distance)&&distance>=0&&Number.isFinite(speed)&&speed>0?distance/speed:null;
}
export function timeLabel(seconds:number|null){
  if(seconds===null)return '—';
  if(seconds>=86400)return (seconds/86400).toFixed(1)+' days';
  if(seconds>=3600)return (seconds/3600).toFixed(1)+' hours';
  return (seconds/60).toFixed(1)+' min';
}
export function safeValue(key:keyof Conditions,v:unknown):number|null{
  const [min,max]=limits[key];
  return typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:null;
}
export function measured(rows:Row[],source:string,now:number):Partial<Conditions>{
  const recent=(r:Row|undefined)=>r&&now-Date.parse(r[2])>=0&&now-Date.parse(r[2])<=1800000?r:undefined;
  const w=recent(latest(rows,'wind',source)),m=vector(recent(latest(rows,'mag',source)));
  const vals={speed:w?.[6][0],density:w?.[6][1],bx:m?.[0],by:m?.[1],bz:m?.[2]};
  return Object.fromEntries(Object.entries(vals).filter(([k,v])=>safeValue(k as keyof Conditions,v)!==null));
}
export function displayConditions(mode:'live'|'sandbox',wind:Row|undefined,mag:Row|undefined,sandbox:Conditions){
  return mode==='sandbox'?{speed:sandbox.speed,density:sandbox.density,bz:sandbox.bz}:{speed:wind?.[6][0],density:wind?.[6][1],bz:mag?.[6][2]};
}
export function shieldNose(p:number|null){return p==null?165:Math.max(132,Math.min(205,170+24*Math.log10(Math.max(.05,p)/2)));}
export {pressure};
export function fieldInfo(b:readonly number[]){
  if(b.length!==3||!b.every(Number.isFinite))return null;
  const magnitude=Math.hypot(...b);
  if(!Number.isFinite(magnitude))return null;
  return {magnitude,elevation:magnitude?Math.asin(b[2]/magnitude)*180/Math.PI:null,azimuth:Math.hypot(b[0],b[1])?Math.atan2(b[1],b[0])*180/Math.PI:null,direction:b[2]>0?'Northward':b[2]<0?'Southward':'Zero Bz'};
}
export const EMISSIONS=[
  {id:'green',name:'Atomic oxygen · green',min:100,max:200,color:'#43ed94',explanation:'Excited oxygen atoms release green light, often in the bright middle of a curtain.'},
  {id:'red',name:'Atomic oxygen · red',min:200,max:400,color:'#ff6577',explanation:'At higher altitudes, oxygen atoms can emit red light before colliding with other particles.'},
  {id:'blue',name:'Molecular nitrogen · blue',min:100,max:200,color:'#639dff',explanation:'Excited nitrogen molecules and ions can emit blue light.'},
  {id:'violet',name:'Nitrogen · reddish-violet',min:80,max:100,color:'#d48aff',explanation:'Nitrogen emissions can form a reddish-violet or pink lower edge.'}
] as const;
export function emission(id:string,altitude:number){
  const species=EMISSIONS.find(e=>e.id===id);
  if(!species||!Number.isFinite(altitude)||altitude<80||altitude>400)return null;
  return {...species,typical:altitude>=species.min&&altitude<=species.max};
}
export const OBJECTS=[
  {name:'Earth',icon:'🌍',diameter:12742,distance:0,detail:'Our home planet. Its magnetic field helps deflect charged particles.'},
  {name:'Moon',icon:'🌕',diameter:3475,distance:MOON_DISTANCE,detail:'About 30 Earth diameters from Earth, center to center.'},
  {name:'L1 region',icon:'🛰️',diameter:0,distance:L1_DISTANCE,detail:'A useful observing region about four Moon distances toward the Sun, not a solid object.'},
  {name:'Sun',icon:'☀️',diameter:1_400_000,distance:AU,detail:'About 110 Earth diameters across; light takes about eight minutes to reach us.'}
];
export function scaleFraction(km:number,span:number,log:boolean){
  if(!Number.isFinite(km)||km<0||!Number.isFinite(span)||span<=0)return null;
  return Math.min(1,log?Math.log1p(km)/Math.log1p(span):km/span);
}
