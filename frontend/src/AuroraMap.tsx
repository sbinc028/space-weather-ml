import {useEffect,useRef,useState} from 'react';
import {age,utc} from './data';
import {type Aurora,auroraValue,auroraExpired} from './observatory';
import coastlines from './coastlines.json';
const SIZE=360,C=180,R=154,MIN=40;
const rad=Math.PI/180;
function project(lon:number,lat:number,sign:number){
  const r=(90-sign*lat)/(90-MIN)*R;
  return [C+r*Math.sin(lon*rad)*sign,C-r*Math.cos(lon*rad)];
}
function coordinates(x:number,y:number,sign:number){
  const r=Math.hypot(x-C,y-C);
  return {lon:(Math.atan2((x-C)*sign,C-y)/rad+360)%360,lat:sign*(90-r/R*(90-MIN)),inside:r<=R};
}
function color(p:number){return p===0?[12,28,47]:[Math.round(15+2.35*p),Math.round(65+1.9*p),Math.round(90+0.35*p)];}
export default function AuroraMap({data,error,loading,now}:{data:Aurora|null;error:string;loading:boolean;now:number}){
  const [hemisphere,setHemisphere]=useState(1),[point,setPoint]=useState<{lon:number;lat:number}|null>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d');if(!ctx)return;
    const image=ctx.createImageData(SIZE,SIZE);
    for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
      const c=coordinates(x+.5,y+.5,hemisphere);if(!c.inside)continue;
      const rgb=data?color(auroraValue(data,c.lon,c.lat)):[12,28,47];
      const i=(y*SIZE+x)*4;image.data.set([...rgb,255],i);
    }
    ctx.putImageData(image,0,0);
    ctx.save();ctx.beginPath();ctx.arc(C,C,R,0,2*Math.PI);ctx.clip();
    ctx.strokeStyle='#c7d7e65c';ctx.lineWidth=.6;
    for(const lat of [40,50,60,70,80]){ctx.beginPath();ctx.arc(C,C,(90-lat)/50*R,0,2*Math.PI);ctx.stroke();}
    for(let lon=0;lon<360;lon+=45){const [x,y]=project(lon,hemisphere*MIN,hemisphere);ctx.beginPath();ctx.moveTo(C,C);ctx.lineTo(x,y);ctx.stroke();}
    ctx.strokeStyle='#b8d5e0';ctx.lineWidth=.8;
    for(const line of coastlines){ctx.beginPath();let drawing=false;for(const [lon,lat] of line){if(hemisphere*lat<MIN){drawing=false;continue;}const [x,y]=project(lon,lat,hemisphere);if(drawing)ctx.lineTo(x,y);else ctx.moveTo(x,y);drawing=true;}ctx.stroke();}
    ctx.restore();ctx.strokeStyle='#91aec4';ctx.beginPath();ctx.arc(C,C,R,0,2*Math.PI);ctx.stroke();
    ctx.fillStyle='#b8d5e0';ctx.textAlign='center';ctx.font='11px system-ui';ctx.fillText('0°',C,19);ctx.fillText('180°',C,350);ctx.fillText(hemisphere===1?'90°E':'90°W',346,C);ctx.fillText(hemisphere===1?'90°W':'90°E',14,C);
    if(point){const [x,y]=project(point.lon,point.lat,hemisphere);ctx.beginPath();ctx.arc(x,y,4,0,2*Math.PI);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();}
  },[data,hemisphere,point]);
  function pick(e:React.PointerEvent<HTMLCanvasElement>){const rect=e.currentTarget.getBoundingClientRect();const p=coordinates((e.clientX-rect.left)*SIZE/rect.width,(e.clientY-rect.top)*SIZE/rect.height,hemisphere);if(p.inside)setPoint({lon:Math.round(p.lon)%360,lat:Math.round(p.lat)});}
  return <article className="explore-card aurora-card"><div className="explore-heading"><div><h2>Aurora explorer</h2><p>Where might dazzling lights appear?</p></div><div className="range"><button aria-pressed={hemisphere===1} className={hemisphere===1?'selected':''} onClick={()=>{setHemisphere(1);setPoint(null);}}>North</button><button aria-pressed={hemisphere===-1} className={hemisphere===-1?'selected':''} onClick={()=>{setHemisphere(-1);setPoint(null);}}>South</button></div></div>
    <div className="aurora-body"><div className="polar"><canvas ref={canvas} width={SIZE} height={SIZE} onPointerMove={pick} onPointerDown={pick} aria-label="Polar map with geographic coastline and NOAA auroral probability"/>
    <div className="aurora-legend"><span>0%</span><i/><span>100%</span></div></div>
    <div className="aurora-info"><a href="https://www.swpc.noaa.gov/products/aurora-30-minute-forecast" target="_blank" rel="noreferrer">NOAA OVATION forecast ↗</a>
      {data?<><strong className={auroraExpired(data,now)||error?'warning':'good'}>{auroraExpired(data,now)?'Forecast time passed':error?'Refresh failed · previous forecast':'Forecast available'}</strong><small>Input observations: {utc(data.observation_time)} ({age(data.observation_time,now)})</small><small>Forecast valid at: {utc(data.forecast_time)}</small><small>Retrieved: {age(data.retrieved_at,now)}</small></>:<strong className="warning">{loading?'Loading forecast…':'Forecast unavailable'}</strong>}
      {error&&<small className="warning">{error}</small>}
      <p>Charged particles can make gases high in Earth's atmosphere glow. The colors estimate auroral probability, not guaranteed visibility from the ground.</p>
      <label className="map-coordinate">Latitude <input type="number" min={hemisphere===1?40:-90} max={hemisphere===1?90:-40} value={point?.lat??hemisphere*65} onChange={e=>setPoint({lon:point?.lon??0,lat:hemisphere*Math.max(40,Math.min(90,Math.abs(Number(e.target.value))))})}/></label>
      <label className="map-coordinate">Longitude <input type="number" min={0} max={359} value={point?.lon??0} onChange={e=>setPoint({lat:point?.lat??hemisphere*65,lon:Math.max(0,Math.min(359,Number(e.target.value)))})}/></label>
      <output>{data&&point?point.lat+'°, '+point.lon+'°E · '+auroraValue(data,point.lon,point.lat)+'%':'Point at the map or enter coordinates.'}</output><small>Geographic coordinates · Natural Earth coastlines</small>
    </div></div></article>;
}
