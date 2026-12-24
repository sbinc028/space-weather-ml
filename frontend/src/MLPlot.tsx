import {useEffect,useRef} from 'react';
import Plotly from 'plotly.js-basic-dist-min';
import type {Data,Layout,PlotlyHTMLElement,PlotMouseEvent} from 'plotly.js';

export default function MLPlot({data,layout,dark,onSelect,label}:{data:Data[];layout:Partial<Layout>;dark:boolean;onSelect?:(t:number)=>void;label:string}){
 const ref=useRef<HTMLDivElement>(null);
 const handler=useRef(onSelect);handler.current=onSelect;
 useEffect(()=>{
   const el=ref.current!;let disposed=false;
   const ink=dark?'#c1cedb':'#405369',grid=dark?'#27394a':'#e0e8ee';
   const click=(e:PlotMouseEvent)=>{const t=e.points[0]?.customdata;if(typeof t==='number')handler.current?.(t);};
   void Plotly.react(el,data,{autosize:true,margin:{l:55,r:55,t:12,b:44},paper_bgcolor:'transparent',plot_bgcolor:'transparent',font:{color:ink,size:11},legend:{orientation:'h'},hovermode:'closest',...layout,xaxis:{gridcolor:grid,...layout.xaxis},yaxis:{gridcolor:grid,...layout.yaxis}},{responsive:true,displaylogo:false,scrollZoom:true}).then(g=>{if(!disposed)(g as PlotlyHTMLElement).on('plotly_click',click);});
   const observer=new ResizeObserver(()=>{if(el.clientWidth&&el.clientHeight)void Plotly.Plots.resize(el);});observer.observe(el);
   return()=>{disposed=true;observer.disconnect();(el as unknown as PlotlyHTMLElement).removeAllListeners?.('plotly_click');};
 },[data,layout,dark]);
 useEffect(()=>{const el=ref.current;return()=>{if(el)Plotly.purge(el);};},[]);
 return <div ref={ref} className="ml-plot" aria-label={label}/>;
}
