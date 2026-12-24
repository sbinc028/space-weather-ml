import {useEffect,useState} from 'react';
import type {Data,Layout} from 'plotly.js';
import MLPlot from './MLPlot';
import OnlineLearning,{LabSection} from './OnlineLearning';
import {parseOnline,type OnlineData} from './onlineData';
import {parseML,flag,RAW_LABELS,type MLData,type Point,type Comparison} from './mlData';
const STAT='#2ba6a0',FOREST='#a08ad9',ALERT='#e1785e';
const time=(t:number)=>new Date(t*1000).toISOString();
const date=(t:number)=>time(t).slice(0,16).replace('T',' ')+' UTC';
const fmt=(v:number)=>Number(v.toPrecision(4)).toLocaleString('en-US');
const pct=(v:number)=>Math.round(v*100)+'%';
const trace=(points:Point[],key:'s'|'f',name:string,color:string,yaxis:'y'|'y2'):Data=>({type:'scatter',mode:'markers',name,x:points.map(p=>time(p.t)),y:points.map(p=>p[key]),customdata:points.map(p=>p.t),marker:{color,size:points.map(p=>p.flags[key==='s'?0:1]?7:3)},yaxis,hovertemplate:'%{x}<br>%{y:.4g}<extra>%{fullData.name}</extra>'});
function ComparisonPanel({c,label}:{c:Comparison;label:string}){
 return <div className="ml-comparison"><h3>{label}</h3><p>{c.n.toLocaleString()} scored · {pct(c.coverage)} coverage between first and last scored bins</p>
  {['Statistical','Isolation Forest'].map((m,i)=><div key={m} className="ml-meter"><span>{m}</span><div><i style={{width:pct(c.counts[i]/Math.max(c.n,1)),background:i?FOREST:STAT}}/></div><strong>{c.counts[i]} · {c.minutes[i]} min</strong></div>)}
  <div className="ml-agreement">{[['Both',c.both],['Stat only',c.only[0]],['Forest only',c.only[1]],['Neither',c.neither]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div></div>;
}
export default function MachineLearning({dark,now,reload}:{dark:boolean;now:number;reload:number}){
 const [online,setOnline]=useState<OnlineData|null>(null),[onlineError,setOnlineError]=useState(false);
 const [data,setData]=useState<MLData|null>(null),[error,setError]=useState(false),[loading,setLoading]=useState(true);
 const [source,setSource]=useState(''),[hours,setHours]=useState(24),[model,setModel]=useState('both'),[selected,setSelected]=useState<number|null>(null),[raw,setRaw]=useState(0);
 useEffect(()=>{let controller:AbortController|undefined;
  async function load(){controller?.abort();controller=new AbortController();const signal=controller.signal;setLoading(true);
   try{const res=await fetch(import.meta.env.BASE_URL+'ml.json',{signal,cache:'no-store'});if(!res.ok)throw Error();const body=await res.text();if(body.length>8*1024*1024)throw Error();const d=parseML(JSON.parse(body));if(!signal.aborted){setData(d);setError(false);}}
   catch{if(!signal.aborted)setError(true);}finally{if(!signal.aborted)setLoading(false);}}
  let onlineController:AbortController|undefined;
  async function loadOnline(){onlineController?.abort();onlineController=new AbortController();const signal=onlineController.signal;
    try{const res=await fetch(import.meta.env.BASE_URL+'online.json',{signal,cache:'no-store'});if(!res.ok)throw Error();const body=await res.text();if(body.length>8*1024*1024)throw Error();const d=parseOnline(JSON.parse(body));if(!signal.aborted){setOnline(d);setOnlineError(d.status==='error');}}catch{if(!signal.aborted)setOnlineError(true);}}
  function refresh(){void load();void loadOnline();}refresh();const timer=setInterval(refresh,300000);return()=>{controller?.abort();onlineController?.abort();clearInterval(timer);};
 },[reload]);
 const sourceNames=[...new Set([...(data?.sources??[]).map(v=>v.source),...(online?.sources??[]).map(v=>v.source)])];
 const chosen=sourceNames.includes(source)?source:data?.sources.find(v=>v.status==='ready')?.source??sourceNames[0];
 const s=data?.sources.find(v=>v.source===chosen);
 const live=online?.sources.find(v=>v.source===chosen);
 const stale=data&&now-Date.parse(data.generated_at)>45*60000;
 const points=s?.points??[];
 const end=Math.max(data?Date.parse(data.generated_at)/1000:0,online?Date.parse(online.generated_at)/1000:0);
 const visible=points.filter(p=>p.t>=end-hours*3600);
 const current=points.at(-1),p=selected!==null?visible.find(v=>v.t===selected):visible.filter(v=>flag(v,model)).at(-1)??visible.at(-1);
 const choose=(t:number)=>setSelected(t);
 const highlighted:{start:number;end:number;count:number;peak:number}[]=[];
 for(const v of visible.filter(v=>flag(v,model))){const last=highlighted.at(-1);if(last&&v.t-last.end===300){last.end=v.t;last.count++;}else highlighted.push({start:v.t,end:v.t,count:1,peak:v.t});}
 return <section className="ml-page">
  <div className="toolbar"><div><h2>Machine learning observatory</h2><p>Unusual solar-wind measurements · experimental analysis, not a storm forecast.</p></div><label>Spacecraft <select aria-label="Spacecraft" value={chosen??''} onChange={e=>{setSource(e.target.value);setSelected(null);}}>{sourceNames.map(v=><option key={v}>{v}</option>)}</select></label></div>
  {error&&<p className="notice" role="alert">ML refresh unavailable. {data?'Showing last loaded snapshot.':'Check collection workflow and SQL migration.'}</p>}
  {stale&&<p className="notice">ML snapshot is delayed.</p>}
  {onlineError&&<p className="notice">Online state unavailable; batch ML and telemetry remain independent. Check the V0.4 SQL migration and workflow. {live?'Showing last loaded online snapshot.':''}</p>}
  {online&&now-Date.parse(online.generated_at)>45*60000&&<p className="notice">Online snapshot is delayed.</p>}
  <div className="filters"><span className="eyebrow">Time range</span>{[6,24,72,168].map(h=><button key={h} className={h===hours?'selected':''} onClick={()=>{setHours(h);setSelected(null);}}>{h===168?'7d':h+'h'}</button>)}</div>
  {online&&live&&<OnlineLearning data={online} source={live} batch={s} dark={dark} hours={hours} end={end} selected={selected} onSelect={choose}/>}
  {(!s||s.status!=='ready'||!current)?<article className="explore-card"><h3>{loading&&!data?'Loading ML…':data?.status==='error'?'ML pipeline unavailable':'Model warming up'}</h3><p>Requires at least 288 training, 72 validation and 72 holdout complete five-minute feature samples per spacecraft, before the UTC daily training cutoff.</p><p>Usable samples: {s?.available??0}. Existing observations remain available in Science.</p>{s&&<p>Coverage diagnostics: {Object.entries(s.quality).map(([k,v])=>k.replaceAll('_',' ')+': '+v).join(' · ')}</p>}</article>:<details className="technical" open={!live}><summary>Batch model details · inspector & PCA</summary>
   <div className="ml-kpis">{[['Model readiness', 'Ready',data!.version],['Statistical',fmt(current.s),'Threshold '+fmt(s.thresholds![0])],['Isolation Forest',fmt(current.f),'Threshold '+fmt(s.thresholds![1])],['Training samples',s.periods!.train[2].toLocaleString(),date(s.periods!.train[0])+' – '+date(s.periods!.train[1])],['Coverage',pct(s.comparison!.coverage),'Scored bins in published span'],['Latest model cutoff',date(s.trained_at!),data!.feature_version]].map(([label,val,detail])=><div key={label}><span className="eyebrow">{label}</span><strong>{val}</strong><small>{detail}</small></div>)}</div>
   <p className="coverage">ML updated {new Date(data!.generated_at).toLocaleString('en-GB',{timeZone:'UTC'})} UTC · latest score {date(current.t)}{end-current.t>1800?' (delayed observation)':''} · latest flagged interval {s.intervals!.length?date(s.intervals!.at(-1)!.start)+' – '+date(s.intervals!.at(-1)!.end):'none in published span'}</p>
   <div className="filters"><label>Highlight <select value={model} onChange={e=>setModel(e.target.value)}><option value="both">Either model</option><option value="stat">Statistical</option><option value="forest">Isolation Forest</option></select></label></div>
   {!visible.length&&<p className="notice">No scored observations in this range. Try a longer range.</p>}
   <div className="ml-grid"><article className="explore-card"><details open={!live}><summary>Batch anomaly timeline / intervals</summary><h3>Anomaly timeline</h3><p>Click a point to inspect it. Higher scores are more unusual; axes differ.</p>
   <MLPlot label="Anomaly scores" dark={dark} onSelect={choose} data={[trace(visible,'s','Statistical',STAT,'y'),trace(visible,'f','Isolation Forest',FOREST,'y2')]} layout={{uirevision:s.source+hours,xaxis:{type:'date'},yaxis:{title:{text:'Robust deviation'}},yaxis2:{title:{text:'Forest score'},overlaying:'y',side:'right'},shapes:[
    ...s.thresholds!.map((v,i)=>({type:'line' as const,xref:'paper' as const,x0:0,x1:1,yref:(i?'y2':'y') as 'y'|'y2',y0:v,y1:v,line:{color:i?FOREST:STAT,dash:'dash' as const}})),
    ...highlighted.map(v=>({type:'rect' as const,xref:'x' as const,yref:'paper' as const,x0:time(Math.max(v.start-300,end-hours*3600)),x1:time(v.end),y0:0,y1:1,fillcolor:ALERT,opacity:.13,line:{width:0},layer:'below' as const})),
    ...(p?[{type:'line' as const,xref:'x' as const,yref:'paper' as const,x0:time(p.t),x1:time(p.t),y0:0,y1:1,line:{color:ALERT,width:2}}]:[])
   ]}}/>
   <label>Flagged interval <select value={highlighted.find(v=>p&&p.t>=v.start&&p.t<=v.end)?.peak??''} onChange={e=>choose(Number(e.target.value))}><option value="">Select interval</option>{highlighted.map(v=><option key={v.start} value={v.peak}>{date(v.start)} · {v.count*5} min</option>)}</select></label></details></article>
   <article className="explore-card"><h3>Measurement history</h3><p>Original paired samples, plotted at completed bin time.</p><select aria-label="Measurement" value={raw} onChange={e=>setRaw(Number(e.target.value))}>{RAW_LABELS.map((v,i)=><option value={i} key={v}>{v}</option>)}</select><MLPlot dark={dark} label="Historical measurement" onSelect={choose} data={[{type:'scatter',mode:'markers',name:RAW_LABELS[raw],x:visible.map(v=>time(v.t)),y:visible.map(v=>v.raw[raw]),customdata:visible.map(v=>v.t),marker:{size:visible.map(v=>flag(v,model)?7:3),color:visible.map(v=>v.t===p?.t?'#e7b54b':flag(v,model)?ALERT:STAT)}}]} layout={{uirevision:s.source+hours+raw,xaxis:{type:'date'},yaxis:{title:{text:RAW_LABELS[raw]}}}}/></article>
   <article className="explore-card"><h3>Anomaly inspector</h3>{p?<><p>{date(p.t)} · {s.source} · original plasma {date(p.observed[0])} / magnetic {date(p.observed[1])}</p><div className="ml-agreement"><div><small>Statistical</small><strong>{fmt(p.s)} · {p.flags[0]?'Flagged':'Normal'}</strong></div><div><small>Isolation Forest</small><strong>{fmt(p.f)} · {p.flags[1]?'Flagged':'Normal'}</strong></div></div><p>{p.flags.every(Boolean)?'Both models identify unusual behavior.':p.flags.some(Boolean)?'Models disagree: a single-variable extreme or unusual combination may be detected by only one method.':'Neither threshold is exceeded.'} Largest robust deviations are shown first (descriptive, not forest attribution).</p><div className="ml-raw">{RAW_LABELS.map((label,i)=><div key={label}><small>{label}</small><strong>{fmt(p.raw[i])}</strong></div>)}</div>
   {[...p.d.keys()].sort((a,b)=>Math.abs(p.d[b])-Math.abs(p.d[a])).map(i=><div className="ml-feature" key={i}><div><strong>{data!.features[i][0].replaceAll('_',' ')}</strong><small>{fmt(p.x[i])} vs {fmt(s.reference![i])} {data!.features[i][1]}</small></div><div className="ml-diverge"><i style={{width:Math.min(50,Math.abs(p.d[i])*5)+'%',left:p.d[i]<0?(50-Math.min(50,Math.abs(p.d[i])*5))+'%':'50%',background:Math.abs(p.d[i])>=s.thresholds![0]?ALERT:STAT}}/></div><strong>{fmt(p.d[i])}σ<small> z {fmt(p.z[i])}</small></strong></div>)}</>:<p>Select a scored observation.</p>}</article>
   <article className="explore-card"><h3>Multivariate explorer · PCA</h3><p>Training-fitted projection; not the anomaly model. Click any point to inspect.</p><MLPlot dark={dark} label="PCA feature scatter" onSelect={choose} data={[{type:'scatter',mode:'markers',name:'Observations',x:visible.map(v=>v.pc[0]),y:visible.map(v=>v.pc[1]),customdata:visible.map(v=>v.t),text:visible.map(v=>date(v.t)),hovertemplate:'%{text}<br>PC1 %{x:.3g}<br>PC2 %{y:.3g}<extra></extra>',marker:{size:visible.map(v=>v.t===p?.t?12:flag(v,model)?7:4),color:visible.map(v=>v.t===p?.t?'#e7b54b':flag(v,model)?ALERT:STAT),opacity:.8}}]} layout={{uirevision:s.source+hours,xaxis:{title:{text:'PC1 · '+pct(s.explained![0])}},yaxis:{title:{text:'PC2 · '+pct(s.explained![1])}}}}/><p>Teal: not flagged by selected model · orange: flagged · gold: selected</p></article>
   <article className="explore-card"><h3>Model comparison</h3><ComparisonPanel c={s.comparison!} label="Published scored span"/><ComparisonPanel c={s.evaluation!} label="Chronological holdout"/><p>Flagged minutes = count × 5; not confirmed event duration. Agreement is not accuracy.</p></article>
   <article className="explore-card"><h3>Score distributions · holdout</h3><p>Quantiles: minimum, 25%, median, 75%, 95%, maximum. Independent axes.</p><MLPlot label="Holdout score quantiles" dark={dark} data={s.evaluation!.distributions.map((v,i)=>({type:'scatter',mode:'lines+markers',name:i?'Forest':'Statistical',x:['Min','25%','50%','75%','95%','Max'],y:v,yaxis:i?'y2':'y',line:{color:i?FOREST:STAT}} as Data))} layout={{yaxis:{title:{text:'Robust deviation'}},yaxis2:{overlaying:'y',side:'right',title:{text:'Forest score'}}}}/><p>Daily holdout flags: {s.evaluation!.daily.map(v=>new Date(v.day*86400000).toISOString().slice(5,10)+': '+v.counts.join('/')+' of '+v.n).join(' · ')}</p></article>
   </div>
   <details className="technical"><summary>Training periods, coverage & limitations</summary>{Object.entries(s.periods!).map(([k,v])=><p key={k}>{k}: {date(v[0])} – {date(v[1])} · {v[2]} samples</p>)}<p>{Object.entries(s.quality).map(([k,v])=>k.replaceAll('_',' ')+': '+v).join(' · ')}</p><p>Statistical: maximum absolute training median/MAD deviation (SD fallback). Isolation Forest: fixed-seed trees detect uncommon feature combinations; threshold is validation 98th percentile. No labels or storm probabilities. Spacecraft, instrument quality, changing conditions and limited history affect results. PCA is fit on training observations only.</p></details>
  </details>}
 <LabSection dark={dark}/>
 </section>;
}
