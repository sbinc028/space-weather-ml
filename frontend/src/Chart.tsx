import {useEffect,useRef} from 'react';
import Plotly from 'plotly.js-basic-dist-min';
import type {Data,Layout} from 'plotly.js';
import {series,type Row,type Measurement} from './data';
import {COLORS} from './observatory';
import type {Source} from './mlData';
const DASH = ['solid','dash','dot','dashdot','longdash','longdashdot'] as const;
export default function Chart({rows,measurement,selected,start,end,dark,revision,allSources,anomalies}:{rows:Row[];measurement:Measurement;selected:string[];start:string;end:string;dark:boolean;revision:string;allSources:string[];anomalies?:Source[]}){
  const target=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=target.current!;
    const data:Data[]=selected.map(source=>{
      const i=allSources.indexOf(source);
      const values=series(rows,measurement,source);
      return {...values,type:'scatter',mode:values.y.length<=100?'lines+markers':'lines',marker:{size:4,color:COLORS[i%COLORS.length],symbol:['circle','square','diamond','cross','triangle-up','x'][i%6]},name:source,connectgaps:false,
        line:{color:COLORS[i%COLORS.length],dash:DASH[i%DASH.length],width:1.7},
        hovertemplate:'%{customdata[0]}<br>%{y:.5g} '+measurement.unit+'<br>NOAA active: %{customdata[1]}<br>Quality code: %{customdata[2]}<extra>%{fullData.name}</extra>'};
    });
    if(anomalies){
      for(const source of selected){
        const flags=anomalies.find(s=>s.source===source)?.points?.filter(p=>p.flags.some(Boolean))??[];
        const pressure=measurement.label==='Proton dynamic pressure';
        const rawIndex=pressure?7:measurement.feed==='wind'?measurement.index:3+measurement.index;
        const feedIndex=measurement.feed==='wind'?0:1;
        const points=flags.filter(p=>p.observed[feedIndex]*1000>=Date.parse(start)&&p.observed[feedIndex]*1000<=Date.parse(end));
        if(points.length)data.push({type:'scatter',mode:'markers',name:source+' ML flag',x:points.map(p=>new Date(p.observed[feedIndex]*1000).toISOString()),y:points.map(p=>p.raw[rawIndex]),marker:{color:'#e1785e',size:6,symbol:'diamond'},hovertemplate:'%{x}<br>%{y:.5g}<extra>%{fullData.name}</extra>'});
      }
    }
    const ink=dark?'#c1cedb':'#405369',grid=dark?'#27394a':'#e0e8ee';
    const layout:Partial<Layout>={autosize:true,margin:{l:58,r:12,t:8,b:40},paper_bgcolor:'transparent',plot_bgcolor:'transparent',
      font:{color:ink,size:11},xaxis:{type:'date',range:[start,end],gridcolor:grid,zeroline:false,tickformat:'%d %b\n%H:%M',title:{text:'UTC',font:{size:10}}},
      yaxis:{gridcolor:grid,zerolinecolor:grid,automargin:true,autorange:true,tickformat:'~s'},showlegend:false,hovermode:'closest',dragmode:'zoom',uirevision:revision};
    void Plotly.react(el,data,layout,{responsive:true,displaylogo:false,displayModeBar:'hover',modeBarButtonsToRemove:['lasso2d','select2d','toImage'],doubleClick:'reset',scrollZoom:true});
    const observer=new ResizeObserver(()=>{if(el.clientWidth&&el.clientHeight)void Plotly.Plots.resize(el);});observer.observe(el);
    return ()=>observer.disconnect();
  },[rows,measurement,selected,start,end,dark,revision,allSources,anomalies]);
  useEffect(()=>{const el=target.current;return ()=>{if(el)Plotly.purge(el);};},[]);
  return <div className="plot" ref={target} aria-label={measurement.label+' historical chart'}/>;
}
