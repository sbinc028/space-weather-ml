import {useEffect,useMemo,useRef,useState} from 'react';
import Plotly from 'plotly.js-gl3d-dist-min';
import type {Data} from 'plotly.js';
import {type Row,utc} from './data';
import {magneticRows,selectedIndex,vector} from './observatory';
export default function MagneticVector({rows,sources,dark}:{rows:Row[];sources:string[];dark:boolean}){
  const [choice,setChoice]=useState(''),[offset,setOffset]=useState(0),[reset,setReset]=useState(0);
  const source=sources.includes(choice)?choice:sources[0]??'';
  const history=useMemo(()=>magneticRows(rows,source),[rows,source]);
  const index=selectedIndex(history.length,offset),row=history[index],b=useMemo(()=>vector(row),[row]);
  return <article className="chart-card vector-card"><div className="chart-heading"><h3>Interplanetary magnetic field · GSM</h3><button onClick={()=>setReset(r=>r+1)}>Reset view</button></div><div className="vector-controls"><label>Spacecraft <select value={source} onChange={e=>{setChoice(e.target.value);setOffset(0);}}>{sources.map(s=><option key={s}>{s}</option>)}</select></label><span>{utc(row?.[2])}</span></div>
    <VectorPlot b={b} dark={dark} reset={reset}/>
    <label className="history-slider">Historical observation {history.length?index+1:0}/{history.length}<input type="range" min={0} max={Math.max(0,history.length-1)} value={index} disabled={!history.length} onChange={e=>setOffset(history.length-1-Number(e.target.value))}/></label>
    {b?<div className="vector-values">{['Bx','By','Bz','|B| calculated'].map((name,i)=><div key={name}><small>{name}</small><strong>{(i===3?Math.hypot(...b):b[i]).toFixed(2)} nT</strong></div>)}</div>:<p className="notice">No complete magnetic vector at this observation.</p>}
    <p className="description">GSM: geocentric solar magnetospheric coordinates. Marker is the measured vector endpoint; axes share one scale. Drag to rotate, scroll to zoom.</p></article>;
}

export function VectorPlot({b,dark,reset}:{b:[number,number,number]|null;dark:boolean;reset:number}){
  const [failed,setFailed]=useState(false);
  const el=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const target=el.current;if(!target)return;
    const v=b,limit=Math.max(1,...(v??[]).map(Math.abs))*1.2;
    const ink=dark?'#dce8f9':'#24394d';
    const axis=(title:string)=>({title:{text:title+' (nT)'},range:[-limit,limit],gridcolor:dark?'#385069':'#cedbe5',zerolinecolor:ink});
    const traces:Data[]=v?[{type:'scatter3d',mode:'lines+markers',x:[0,v[0]],y:[0,v[1]],z:[0,v[2]],marker:{size:[3,7],color:['#a4b2c4','#17c4ad']},line:{color:'#17c4ad',width:8},hovertemplate:'Bx %{x:.3g}<br>By %{y:.3g}<br>Bz %{z:.3g} nT<extra></extra>'}]:[];
    let active=true;
    void Plotly.react(target,traces,{margin:{l:0,r:0,b:0,t:0},paper_bgcolor:'transparent',font:{color:ink},scene:{xaxis:axis('Bx'),yaxis:axis('By'),zaxis:axis('Bz'),aspectmode:'cube'},uirevision:String(reset),showlegend:false},{responsive:true,displaylogo:false,displayModeBar:'hover'}).then(()=>{if(active)setFailed(false);}).catch(()=>{if(active)setFailed(true);});
    const observer=new ResizeObserver(()=>{if(target.clientWidth&&target.clientHeight)void Plotly.Plots.resize(target);});observer.observe(target);
    return()=>{active=false;observer.disconnect();};
  },[b,dark,reset]);
  useEffect(()=>{const target=el.current;return()=>{if(target)Plotly.purge(target);};},[]);
  return <><div className="vector-plot" ref={el} aria-label="Rotatable magnetic field vector in GSM coordinates"/>{failed&&<p className="warning">3D rendering unavailable. Numeric components remain below.</p>}</>;
}
