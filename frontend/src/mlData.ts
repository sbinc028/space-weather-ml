export type Point={t:number;x:number[];raw:number[];observed:number[];s:number;f:number;flags:[boolean,boolean];d:number[];z:number[];pc:number[]};
export type Interval={start:number;end:number;count:number;peak:number};
export type Comparison={n:number;counts:number[];minutes:number[];both:number;neither:number;only:number[];coverage:number;distributions:number[][];daily:{day:number;n:number;counts:number[]}[]};
export type Source={source:string;status:'ready'|'warming_up';available:number;quality:Record<string,number>;points?:Point[];intervals?:Interval[];comparison?:Comparison;thresholds?:number[];periods?:Record<string,number[]>;evaluation?:Comparison;reference?:number[];explained?:number[];trained_at?:number};
export type MLData={schema:1;status:'ready'|'warming_up'|'error';generated_at:string;version:string;feature_version:string;features:[string,string][];sources:Source[]};
export const RAW_LABELS=['Speed (km/s)','Density (cm⁻³)','Temperature (K)','Bx (nT)','By (nT)','Bz (nT)','Total field (nT)','Proton pressure (nPa)'];
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const vec=(x:unknown,n:number):x is number[]=>Array.isArray(x)&&x.length===n&&x.every(finite);
export function parseML(value:unknown):MLData{
  if(!value||typeof value!=='object')throw Error('Invalid ML snapshot');
  const d=value as MLData;
  if(d.schema!==1||!['ready','warming_up','error'].includes(d.status)||!Number.isFinite(Date.parse(d.generated_at))||!Array.isArray(d.features)||d.features.length!==7||!d.features.every(f=>Array.isArray(f)&&f.length===2&&f.every(v=>typeof v==='string'))||!Array.isArray(d.sources)||d.sources.length>60000)throw Error('Invalid ML snapshot');
  let count=0;
  for(const s of d.sources){
    if(typeof s.source!=='string'||!['ready','warming_up'].includes(s.status)||!finite(s.available)||!s.quality)throw Error('Invalid source');
    if(s.status==='ready'){
      if(!Array.isArray(s.points)||!s.points.length||!Array.isArray(s.intervals)||!s.comparison||!s.evaluation||!s.periods||!vec(s.thresholds,2)||!vec(s.reference,7)||!vec(s.explained,2))throw Error('Invalid model');
      count+=s.points.length;
      if(count>12000||!s.points.every((p,i)=>finite(p.t)&&(!i||p.t>s.points![i-1].t)&&finite(p.s)&&finite(p.f)&&vec(p.x,7)&&vec(p.raw,8)&&vec(p.observed,2)&&vec(p.d,7)&&vec(p.z,7)&&vec(p.pc,2)&&Array.isArray(p.flags)&&p.flags.length===2&&p.flags.every(v=>typeof v==='boolean')))throw Error('Invalid ML points');
      for(const key of ['train','validation','holdout'])if(!vec(s.periods[key],3))throw Error('Invalid periods');
      for(const c of [s.comparison,s.evaluation])if(!finite(c.n)||!finite(c.coverage)||!finite(c.both)||!finite(c.neither)||!vec(c.counts,2)||!vec(c.minutes,2)||!vec(c.only,2)||!Array.isArray(c.daily)||!Array.isArray(c.distributions)||c.distributions.length!==2||!c.distributions.every(a=>vec(a,6)))throw Error('Invalid comparison');
      if(!s.intervals.every(v=>finite(v.start)&&finite(v.end)&&finite(v.peak)&&finite(v.count)))throw Error('Invalid intervals');
    }
  }
  return d;
}
export function flag(p:Point,model:string){return model==='stat'?p.flags[0]:model==='forest'?p.flags[1]:p.flags.some(Boolean);}
