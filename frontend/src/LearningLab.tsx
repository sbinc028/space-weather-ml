import {useEffect,useState} from 'react';
import type {Data} from 'plotly.js';
import MLPlot from './MLPlot';
import {scenarios,simulate,type Scenario} from './learningLab';
export default function LearningLab({dark}:{dark:boolean}){
 const [scenario,setScenario]=useState<Scenario>('Sudden shift'),[alpha,setAlpha]=useState(.08),[count,setCount]=useState(1),[playing,setPlaying]=useState(false);
 useEffect(()=>{if(!playing)return;const id=setInterval(()=>setCount(n=>Math.min(n+1,160)),150);return()=>clearInterval(id);},[playing]);
 useEffect(()=>{if(count===160)setPlaying(false);},[count]);
 const points=simulate(scenario,alpha,count),last=points.at(-1)!;
 const traces:Data[]=[
  {type:'scatter',mode:'lines+markers',name:'Measurement',x:points.map(p=>p.i),y:points.map(p=>p.x),marker:{size:4},line:{color:'#93a4bd'}},
  {type:'scatter',mode:'lines',name:'Fixed reference',x:points.map(p=>p.i),y:points.map(p=>p.fixed),line:{color:'#a08ad9',dash:'dash'}},
  {type:'scatter',mode:'lines',name:'Adaptive reference',x:points.map(p=>p.i),y:points.map(p=>p.adaptive),line:{color:'#e4ae48'}},
  ...(['fixedFlag','adaptiveFlag'] as const).map((key,i)=>({type:'scatter',mode:'markers',name:i?'Adaptive flag':'Fixed flag',x:points.filter(p=>p[key]).map(p=>p.i),y:points.filter(p=>p[key]).map(p=>p.x+(i?4:-4)),marker:{color:i?'#e4ae48':'#a08ad9',symbol:i?'diamond':'x',size:9}} as Data))
 ];
 return <article className="explore-card"><h3>Interactive learning lab</h3><p>Synthetic example, not NOAA data or the actual River algorithm. A point is flagged if it differs from its prior reference by more than 30 km/s.</p>
 <div className="filters"><label>Scenario <select aria-label="Scenario" value={scenario} onChange={e=>{setScenario(e.target.value as Scenario);setCount(1);setPlaying(false);}}>{scenarios.map(v=><option key={v}>{v}</option>)}</select></label><label>Adaptation speed <input aria-label="Adaptation speed" type="range" min=".01" max=".3" step=".01" value={alpha} onChange={e=>setAlpha(+e.target.value)}/> {Math.round(alpha*100)}%</label></div>
 <div className="filters"><button onClick={()=>setPlaying(v=>!v)} disabled={count===160}>{playing?'Pause':'Play'}</button><button onClick={()=>{setPlaying(false);setCount(n=>Math.min(n+1,160));}} disabled={count===160}>Step</button><button onClick={()=>{setPlaying(false);setCount(1);}}>Reset</button><small>{count}/160 samples</small></div>
 <MLPlot data={traces} layout={{xaxis:{range:[0,159],title:{text:'Sample'}},yaxis:{range:[360,530],title:{text:'Solar-wind speed (km/s)'}}}} dark={dark} label="Synthetic fixed and adaptive learning simulation"/>
 <div className="ml-agreement"><div><small>Fixed flags</small><strong>{points.filter(p=>p.fixedFlag).length}</strong></div><div><small>Adaptive flags</small><strong>{points.filter(p=>p.adaptiveFlag).length}</strong></div><div><small>Latest measurement</small><strong>{Math.round(last.x)} km/s</strong></div></div><p>Fixed model keeps its original reference. Adaptive model learns after scoring, so a sustained shift eventually becomes familiar. Fast learning can also absorb genuine anomalies.</p></article>;
}
