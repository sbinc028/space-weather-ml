import type {Row} from './data';
export const COLORS=['#2ba6a0','#dd9b32','#a08ad9','#e1785e','#4b91db','#d967a6'];
export const PRESSURE={feed:'wind',index:0,label:'Proton dynamic pressure',unit:'nPa',color:'#2ba6a0',description:'Approximate proton-only pressure: n × proton mass × speed². Alpha particles excluded.'} as const;
export function pressure(speed:unknown,density:unknown):number|null{
  if(typeof speed!=='number'||typeof density!=='number'||!Number.isFinite(speed)||!Number.isFinite(density)||speed<0||density<0)return null;
  const p=1.67262192369e-6*density*speed*speed;
  return Number.isFinite(p)?p:null;
}
export function pressureRows(rows:Row[]):Row[]{return rows.filter(r=>r[0]==='wind').map(r=>[...r.slice(0,6),[pressure(r[6][0],r[6][1]),null,null]] as Row);}
export function vector(r:Row|undefined):[number,number,number]|null{
  if(!r||r[0]!=='mag')return null;
  const b=r[6].slice(0,3);
  return b.length===3&&b.every(v=>typeof v==='number'&&Number.isFinite(v))?b as [number,number,number]:null;
}
export function magneticRows(rows:Row[],source:string){return rows.filter(r=>r[0]==='mag'&&r[1]===source);}
export function selectedIndex(length:number,offset:number){return Math.max(0,length-1-Math.max(0,Math.floor(offset)));}
export type Aurora={schema:1;observation_time:string;forecast_time:string;retrieved_at:string;grid:number[]};
export function parseAurora(x:unknown):Aurora{
  if(!x||typeof x!=='object')throw Error('Invalid aurora data');
  const a=x as Aurora;
  const validTime=(t:unknown)=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(t)&&Number.isFinite(Date.parse(t));
  if(a.schema!==1||![a.observation_time,a.forecast_time,a.retrieved_at].every(validTime)||!Array.isArray(a.grid)||a.grid.length!==65160||!a.grid.every(v=>Number.isInteger(v)&&v>=0&&v<=100))throw Error('Invalid aurora grid');
  const lead=Date.parse(a.forecast_time)-Date.parse(a.observation_time);
  if(lead<0||lead>10800000)throw Error('Invalid forecast time');
  return a;
}
export function auroraExpired(a:Aurora,now:number){return now>Date.parse(a.forecast_time);}
export function auroraValue(a:Aurora,lon:number,lat:number){return a.grid[((Math.round(lon)%360+360)%360)*181+Math.max(0,Math.min(180,Math.round(lat)+90))];}
