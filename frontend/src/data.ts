export type Feed = 'wind' | 'mag';
export type Row = [Feed, string, string, 1|5|30, boolean|null, number|null, (number|null)[]];
export type Health = {started_at:string;finished_at:string|null;status:'success'|'partial'|'failed'|'running';counts:Record<Feed,Record<string,number>>};
export type Dataset = {schema:1;as_of:string;published_at:string;last_success:string|null;latest_run:Health|null;rows:Row[]};
export const RANGES = {'1h':1,'6h':6,'24h':24,'7d':168,'30d':720} as const;
export type Range = keyof typeof RANGES;
export const MEASUREMENTS = [
  {feed:'wind',index:0,label:'Solar wind speed',unit:'km/s',color:'#2ba6a0',description:'How fast solar particles travel past the spacecraft.'},
  {feed:'wind',index:1,label:'Proton density',unit:'cm⁻³',color:'#d99a30',description:'Number of protons per cubic centimetre of solar wind.'},
  {feed:'wind',index:2,label:'Proton temperature',unit:'K',color:'#e1785e',description:'Temperature of solar-wind protons, reflecting their random motion.'},
  {feed:'mag',index:0,label:'Bx',unit:'nT',color:'#4b91db',description:'Magnetic field along the Earth–Sun axis in GSM coordinates.'},
  {feed:'mag',index:1,label:'By',unit:'nT',color:'#a08ad9',description:'Magnetic field component along the GSM y-axis.'},
  {feed:'mag',index:2,label:'Bz',unit:'nT',color:'#d967a6',description:'North–south magnetic field in GSM coordinates; negative values point south.'},
  {feed:'mag',index:3,label:'Total field · Bt',unit:'nT',color:'#62ad67',description:'Overall magnetic field magnitude, independent of direction.'}
] as const;
export type Measurement = {feed:Feed;index:number;label:string;unit:string;color:string;description:string};
const timestamp = (x:unknown): x is string => typeof x==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(x) && Number.isFinite(Date.parse(x));
const object = (x:unknown): x is Record<string,unknown> => !!x && typeof x==='object' && !Array.isArray(x);
const nullableTime = (x:unknown) => x===null || timestamp(x);
export function parseDataset(raw:unknown): Dataset {
  if(!object(raw)||raw.schema!==1||!timestamp(raw.as_of)||!timestamp(raw.published_at)||!nullableTime(raw.last_success)||!Array.isArray(raw.rows)||raw.rows.length>60000) throw Error('Invalid dashboard dataset');
  const health=raw.latest_run;
  if(health!==null && (!object(health)||!timestamp(health.started_at)||!nullableTime(health.finished_at)||!['success','partial','failed','running'].includes(String(health.status))||!object(health.counts)||!['wind','mag'].every(f=>object((health.counts as Record<string,unknown>)[f]) && Object.values((health.counts as Record<string,Record<string,unknown>>)[f]).every(v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0)))) throw Error('Invalid pipeline diagnostics');
  const seen=new Set<string>();
  let last=-Infinity;
  for(const r of raw.rows){
    if(!Array.isArray(r)||r.length!==7||!['wind','mag'].includes(r[0])||typeof r[1]!=='string'||!r[1].trim()||r[1].length>64||!timestamp(r[2])||![1,5,30].includes(r[3])||(r[4]!==null&&typeof r[4]!=='boolean')||(r[5]!==null&&(!Number.isInteger(r[5])||r[5]<0))||!Array.isArray(r[6])||r[6].length!==(r[0]==='wind'?3:4)||!r[6].every((v:unknown,i:number)=>v===null||(typeof v==='number'&&Number.isFinite(v)&&((r[0]==='mag'&&i<3)||v>=0)))) throw Error('Invalid observation');
    const t=Date.parse(r[2]), end=Date.parse(raw.as_of);
    const res=t>end-86400000?1:t>end-7*86400000?5:30;
    const key=JSON.stringify(r.slice(0,3));
    if(t<last||t<=end-30*86400000||t>end+300000||r[3]!==res||seen.has(key)) throw Error('Invalid observation order or window');
    seen.add(key); last=t;
  }
  return raw as Dataset;
}
export function sources(data:Dataset):string[]{return [...new Set(data.rows.map(r=>r[1]))].sort();}
export function windowRows(data:Dataset,range:Range,selected:string[]):Row[]{
  const end=Date.parse(data.as_of), start=end-RANGES[range]*3600000;
  const set=new Set(selected);
  return data.rows.filter(r=>set.has(r[1])&&Date.parse(r[2])>=start&&Date.parse(r[2])<=end);
}
export function latest(rows:Row[],feed:Feed,source:string):Row|undefined {
  return rows.findLast(r=>r[0]===feed&&r[1]===source);
}
export function freshness(row:Row|undefined,index:number,now:number):'Unavailable'|'Missing'|'Stale'|'Current'|'Future' {
  if(!row)return 'Unavailable';
  if(row[6][index]===null)return 'Missing';
  const age=now-Date.parse(row[2]);
  if(age<0)return 'Future';
  return age>30*60000?'Stale':'Current';
}
export function series(rows:Row[],measurement:Measurement,source:string){
  const x:string[]=[], y:(number|null)[]=[], customdata:string[][]=[];
  let prev:Row|undefined;
  for(const r of rows){
    if(r[0]!==measurement.feed||r[1]!==source)continue;
    if(prev && Date.parse(r[2])-Date.parse(prev[2]) > (r[3]===1&&prev[3]===1?1.5:2.5)*Math.max(r[3],prev[3])*60000){
      x.push(new Date((Date.parse(r[2])+Date.parse(prev[2]))/2).toISOString()); y.push(null);customdata.push(['','','']);
    }
    x.push(r[2]);y.push(r[6][measurement.index]);customdata.push([r[2],r[4]===null?'Unknown':r[4]?'Yes':'No',r[5]===null?'—':String(r[5])]);prev=r;
  }
  return {x,y,customdata};
}
export function utc(value:string|null|undefined):string {
  return value?value.replace('T',' ').replace(/\.\d+Z$/,'Z').replace('Z',' UTC'):'Unavailable';
}
export function age(value:string|null|undefined,now:number):string {
  if(!value)return 'Unavailable';
  const mins=Math.floor((now-Date.parse(value))/60000);
  if(mins<0)return 'Future timestamp';
  return mins<60?mins+' min ago':mins<1440?Math.floor(mins/60)+' h ago':Math.floor(mins/1440)+' d ago';
}
