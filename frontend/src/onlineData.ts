export type OnlinePoint={t:number;score:number|null;flag:boolean|null;x:number[];ref:number[]|null;drift:string[];gap:boolean};
export type Match={n:number;start:number;end:number;coverage:number;counts:number[];minutes:number[];agreement:Record<string,number>;distributions:number[][];drift_events:number};
export type Replay={samples:number;comparison:Match|null;first:number|null;last:number|null;drift_events:number;seconds:number;state_bytes:number};
export type OnlineSource={source:string;status:'ready'|'warming_up';available:number;quality:Record<string,number>;learned:number;added:number;watermark:number|null;updated_at:number|null;persistence:string;recovery:string;last_rebuild:number|null;coverage:[number,number]|null;points:OnlinePoint[];latest_drift:{t:number;signals:string[]}|null;comparison:Match|null;replay:Replay;seconds:number};
export type OnlineData={schema:1;status:'ready'|'warming_up'|'error';generated_at:string;version:string;config:{window:number;threshold:number;grace:number};features:[string,string][];sources:OnlineSource[];seconds?:number;state_bytes?:number};
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const vec=(x:unknown,n:number):x is number[]=>Array.isArray(x)&&x.length===n&&x.every(finite);
const optionalNum=(x:unknown)=>x===null||finite(x);
const strings=(x:unknown)=>Array.isArray(x)&&x.every(v=>typeof v==='string');
function match(x:Match|null){return x===null||!!x&&finite(x.n)&&finite(x.start)&&finite(x.end)&&finite(x.coverage)&&vec(x.counts,3)&&vec(x.minutes,3)&&!!x.agreement&&Object.entries(x.agreement).every(([k,v])=>/^[01]{3}$/.test(k)&&finite(v))&&Array.isArray(x.distributions)&&x.distributions.length===3&&x.distributions.every(v=>vec(v,6))&&finite(x.drift_events);}
export function parseOnline(value:unknown):OnlineData{
 const d=value as OnlineData;
 if(!d||d.schema!==1||!['ready','warming_up','error'].includes(d.status)||!Number.isFinite(Date.parse(d.generated_at))||typeof d.version!=='string'||!d.config||!finite(d.config.window)||d.config.window<1||!finite(d.config.threshold)||d.config.threshold<=0||!finite(d.config.grace)||!Array.isArray(d.features)||d.features.length!==7||!d.features.every(v=>Array.isArray(v)&&v.length===2&&strings(v))||!Array.isArray(d.sources)||d.sources.length>100)throw Error('Invalid online snapshot');
 let n=0;
 for(const s of d.sources){
  if(typeof s.source!=='string'||!['ready','warming_up'].includes(s.status)||![s.available,s.learned,s.added,s.seconds].every(finite)||!optionalNum(s.watermark)||!optionalNum(s.updated_at)||!optionalNum(s.last_rebuild)||typeof s.persistence!=='string'||typeof s.recovery!=='string'||!(s.coverage===null||vec(s.coverage,2))||!Array.isArray(s.points)||!s.quality||!match(s.comparison)||!s.replay||![s.replay.samples,s.replay.seconds,s.replay.state_bytes,s.replay.drift_events].every(finite)||!optionalNum(s.replay.first)||!optionalNum(s.replay.last)||!match(s.replay.comparison)||!(s.latest_drift===null||finite(s.latest_drift.t)&&strings(s.latest_drift.signals)))throw Error('Invalid online source');
  n+=s.points.length;
  if(n>6000||!s.points.every((p,i)=>finite(p.t)&&(!i||p.t>s.points[i-1].t)&&optionalNum(p.score)&&(p.flag===null||typeof p.flag==='boolean')&&(p.score===null)===(p.flag===null)&&vec(p.x,7)&&(p.ref===null||vec(p.ref,7))&&strings(p.drift)&&typeof p.gap==='boolean'))throw Error('Invalid online points');
 }
 return d;
}
