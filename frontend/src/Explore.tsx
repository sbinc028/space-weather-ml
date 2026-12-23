import {useState} from 'react';
import {age,latest,utc,type Dataset,type Row} from './data';
import {COLORS,pressure,type Aurora} from './observatory';
import AuroraMap from './AuroraMap';
import {DEFAULTS,displayConditions,shieldNose,type Conditions} from './playground';
import {ConditionSlider} from './LabControls';
const MISSIONS:Record<string,{name:string;description:string;instruments:string;fact:string;url:string}>={
  ACE:{name:'Advanced Composition Explorer',description:'Studies particles from the Sun and beyond.',instruments:'SWEPAM (plasma) · MAG (magnetic field)',fact:'ACE launched in 1997!',url:'https://science.nasa.gov/mission/ace/'},
  IMAP:{name:'Interstellar Mapping and Acceleration Probe',description:'Maps the outer boundary of the huge bubble of solar wind around our solar system.',instruments:'SWAPI (ions) · MAG (magnetic field)',fact:'IMAP carries ten scientific instruments.',url:'https://science.nasa.gov/mission/imap/'},
  SOLAR1:{name:'Space Weather Observations at L1 to Advance Readiness',description:'Watches the Sun and solar wind from the L1 region.',instruments:'SWiPS (plasma) · MAG (magnetic field) · CCOR-2 (corona)',fact:'SOLAR-1 and IMAP launched together in 2025.',url:'https://www.ncei.noaa.gov/products/space-weather/swfo'}
};
const mission=(s:string)=>MISSIONS[s.toUpperCase().replace(/[^A-Z0-9]/g,'')];
const stars=Array.from({length:64},(_,i)=>({x:(i*137.6+21)%760,y:(i*71.3+13)%260,r:i%7===0?1.4:.6}));
function Satellite({x=0,y=0,color='#76d4df'}:{x?:number;y?:number;color?:string}){
  return <g transform={`translate(${x} ${y})`}><rect x="-24" y="-6" width="17" height="12" rx="1" fill="#326b9e" stroke={color}/><rect x="7" y="-6" width="17" height="12" rx="1" fill="#326b9e" stroke={color}/><path d="M-19 -6v12m7 -12v12m24 -12v12m7 -12v12" stroke="#90cdec" strokeWidth=".6"/><rect x="-7" y="-9" width="14" height="18" rx="3" fill="#e1c58e" stroke="#fff"/><path d="M0 -9V-18m-5 0h10" stroke="#fff"/><circle r="3" fill="#61778d"/></g>;
}
export function Earth({x,y,r}:{x:number;y:number;r:number}){
  return <g transform={`translate(${x} ${y}) scale(${r/30})`}><circle r="34" fill="#4dd8fa" opacity=".12"/><circle r="30" fill="#2875bd" stroke="#72cdea"/><path d="M-20 -17L-8 -25 6 -19 4 -9 -6 -5 -8 3 -18 -3 -23 -12M8 1 21 -4 27 7 15 13 10 23 4 14Z" fill="#73b998"/><path d="M-25 9Q0 24 26 9M-21 -22Q0 -10 23 -21" fill="none" stroke="#c6ecff" opacity=".4"/></g>;
}
function value(r:Row|undefined,i:number,unit:string){const v=r?.[6][i];return v==null?'—':v.toLocaleString('en-US',{maximumSignificantDigits:4})+' '+unit;}
export function LiveObservatory({data,all,now,aurora,auroraError,auroraLoading}:{data:Dataset;all:string[];now:number;aurora:Aurora|null;auroraError:string;auroraLoading:boolean}){
  const [choice,setChoice]=useState(''),[fact,setFact]=useState(false),[mode,setMode]=useState<'live'|'sandbox'>('live'),[sandbox,setSandbox]=useState<Conditions>({...DEFAULTS}),[paused,setPaused]=useState(false);
  const source=all.includes(choice)?choice:(all.find(s=>latest(data.rows,'wind',s)?.[4]===true)??all[0]??'');
  const wind=latest(data.rows,'wind',source),mag=latest(data.rows,'mag',source);
  const {speed,density,bz}=displayConditions(mode,wind,mag,sandbox),p=pressure(speed,density);
  const simulated=mode==='sandbox';
  const m=mission(source),magFresh=mag&&now-Date.parse(mag[2])<=1800000&&now>=Date.parse(mag[2]),windFresh=wind&&now-Date.parse(wind[2])<=1800000&&now>=Date.parse(wind[2]);
  const flow=speed!=null&&speed>0&&density!=null&&density>0&&(simulated||windFresh);
  const count=flow?Math.round(Math.max(8,Math.min(48,density*3))):0;
  const duration=flow?Math.max(1.2,Math.min(7,1600/speed)):5;
  const set=(key:keyof Conditions,v:number)=>setSandbox(old=>({...old,[key]:v}));
  return <div className="observatory">
    <div className="explore-intro"><div><h2>Explore our solar neighborhood</h2><p>Follow the solar wind, meet the spacecraft and discover Earth's magnetic shield.</p></div><span className="eyebrow">{simulated?"Sandbox · simulated values":"Measured by real spacecraft · NOAA"}</span></div>
    <section className="explore-card mode-bar"><div className="lab-actions"><button aria-pressed={!simulated} className={!simulated?'selected':''} onClick={()=>setMode('live')}>● Live</button><button aria-pressed={simulated} className={simulated?'selected':''} onClick={()=>setMode('sandbox')}>🧪 Sandbox</button><button onClick={()=>setPaused(v=>!v)}>{paused?'Resume':'Pause'} animation</button></div><p>{simulated?'Simulation only. Spacecraft readings and NOAA aurora below remain real data.':'Displays the latest published readings, which may be stale.'}</p>{simulated&&<div className="lab-sliders">{(['speed','density','bz'] as const).map(k=><ConditionSlider key={k} field={k} value={sandbox[k]} onChange={v=>set(k,v)}/>)}<button onClick={()=>setSandbox({...DEFAULTS})}>Reset sandbox</button></div>}</section>
    {!all.length&&!simulated&&<p className="notice">No published spacecraft data. Try Sandbox or Science Playground while observations are unavailable.</p>}
    <article className="explore-card journey"><div className="explore-heading"><div><h2>Journey from the Sun</h2><p>Our spacecraft watch the stream of particles heading toward Earth.</p></div><button onClick={()=>setFact(v=>!v)} aria-expanded={fact}>☀ Sun fact</button></div>
    <div className={'journey-scene '+(paused?'animation-paused':'')}><svg viewBox="0 0 760 260" role="group" aria-label="Schematic Sun, L1 spacecraft and Earth">
      <defs><radialGradient id="sun-core"><stop stopColor="#fff4b0"/><stop offset=".65" stopColor="#ffba45"/><stop offset="1" stopColor="#e96a29"/></radialGradient><radialGradient id="sun-glow"><stop stopColor="#ffb332" stopOpacity=".33"/><stop offset="1" stopColor="#ff9d24" stopOpacity="0"/></radialGradient></defs>
      {stars.map((s,i)=><circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#b9d1f6" opacity=".65"/>)}
      <circle cx="101" cy="128" r="95" fill="url(#sun-glow)"/><circle cx="101" cy="128" r="58" fill="url(#sun-core)"/>
      {Array.from({length:6},(_,i)=><path key={i} d={`M${65+i*10} ${95+i*5}q22 -18 36 4`} stroke="#ffdf78" strokeWidth="2" opacity=".45" fill="none"/>)}
      {Array.from({length:count},(_,i)=><circle key={i} className="wind-particle" cx="174" cy={55+(i*37)%140} r={i%3===0?2:1.2} fill="#f3c477" style={{animationDuration:duration+'s',animationDelay:-(i/count)*duration+'s'}}/>)}
      <path d="M174 128H654" stroke="#a8bdd1" opacity=".24" strokeDasharray="4 7"/>
      <ellipse cx="516" cy="128" rx="39" ry="99" fill="none" stroke="#8ca7c5" strokeDasharray="5 6"/><ellipse cx="516" cy="128" rx="64" ry="76" transform="rotate(-20 516 128)" fill="none" stroke="#8ca7c5" strokeDasharray="3 7" opacity=".5"/>
      <Earth x={668} y={128} r={36}/>
      {all.slice(0,6).map((s,i)=>{const a=(i/all.slice(0,6).length)*Math.PI*2-Math.PI/2,x=516+42*Math.cos(a),y=128+93*Math.sin(a);return <g key={s} role="button" tabIndex={0} aria-label={'Inspect '+s} aria-pressed={s===source} onClick={()=>setChoice(s)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setChoice(s);}}} className="satellite-button"><circle cx={x} cy={y} r="23" fill={s===source?'#6da9ca40':'transparent'} stroke={s===source?COLORS[i%6]:'transparent'}/><Satellite x={x} y={y} color={COLORS[i%6]}/><text x={x-30} y={y+23} fill="#e1efff" fontSize="12" textAnchor="middle">{s}</text></g>;})}
      <g fill="#e1efff" fontSize="14" textAnchor="middle"><text x="101" y="215">Sun</text><text x="516" y="253">L1 region</text><text x="668" y="190">Earth</text><text x="326" y="36">Solar wind →</text></g>
    </svg></div>
    <div className="journey-bottom"><small>Schematic positions and orbits · not to scale · {simulated?'Simulated solar wind':(source||'No spacecraft')+' · '+(windFresh?'recent plasma observation':'plasma stale or unavailable; animation paused')}</small><div className="explore-stats"><div><small>Wind speed</small><strong>{speed==null?'—':speed.toLocaleString()+' km/s'}</strong></div><div><small>Particles per cm³</small><strong>{density==null?'—':density.toLocaleString()}</strong></div><div><small>Speed in km/h</small><strong>{speed==null?'—':Math.round(speed*3600).toLocaleString()}</strong></div></div><small>{simulated?"User-controlled experiment, no observation timestamp.":"Plasma observed "+utc(wind?.[2])+" · "+age(wind?.[2],now)}</small>{fact&&<p className="fact">Sunlight takes about eight minutes to reach Earth. Solar-wind particles travel much more slowly!</p>}</div></article>
    <div className="explore-grid"><article className="explore-card"><div className="explore-heading"><div><h2>Earth's invisible shield</h2><p>See how the solar wind pushes on our magnetic field.</p></div></div>
    <ShieldScene p={p} bz={bz}/><div className="explore-stats"><div><small>Proton pressure</small><strong>{p==null?'—':p.toFixed(2)+' nPa'}</strong></div><div><small>North/south Bz</small><strong>{bz==null?'—':bz.toLocaleString()+' nT'}</strong></div></div><small>{simulated?'Simulated pressure and Bz':('Plasma: '+(windFresh?'recent':'stale or unavailable')+' · '+age(wind?.[2],now)+' · magnetic: '+(magFresh?'recent':'stale or unavailable')+' · '+age(mag?.[2],now))}</small><p>Stronger pressure can squeeze the magnetic shield. The magnetic field direction also affects how solar wind interacts with Earth.</p><small>Simplified illustration, not a physical simulation. If data are missing, the outline is neutral.</small></article>
    <AuroraMap data={aurora} error={auroraError} loading={auroraLoading} now={now}/></div>
    <article className="explore-card"><div className="explore-heading"><div><h2>Meet the spacecraft · NOAA observations</h2><p>Pick a spacecraft to explore its mission and most recent readings.</p></div></div><div className="mission-grid">{all.map((s,i)=><button key={s} className={'mission '+(source===s?'selected':'')} onClick={()=>setChoice(s)} aria-pressed={source===s}><svg viewBox="0 0 100 48" aria-hidden="true"><Satellite x={50} y={25} color={COLORS[i%6]}/></svg><strong>{s}</strong><small>{mission(s)?.name??'NOAA telemetry source'}</small></button>)}</div>
    {source&&<div className="mission-detail"><div><h3>{m?.name??source}</h3><p>{m?.description??'Mission details not verified for this source.'}</p>{m&&<><p>{m.instruments}</p><p className="fact">{m.fact}</p><a href={m.url} target="_blank" rel="noreferrer">Official mission information ↗</a></>}</div><div><strong>{value(wind,0,'km/s')} · {value(wind,1,'cm⁻³')}</strong><small>Plasma: {utc(wind?.[2])}</small><strong>Bt {value(mag,3,'nT')}</strong><small>Magnetic: {utc(mag?.[2])}</small><small>Missing telemetry does not establish operational status.</small></div></div>}</article>
  </div>;
}

export function ShieldScene({p,bz}:{p:number|null;bz:number|null|undefined}){const nose=shieldNose(p);return <svg className="shield-scene" viewBox="0 0 430 230" role="img" aria-label="Simplified magnetosphere compressed by solar wind">
      <defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#64d8ef"/></marker></defs>
      {Array.from({length:6},(_,i)=><path key={i} d={`M12 ${30+i*32}H107`} stroke="#f4b65b" strokeDasharray="5 6" opacity=".65"/>)}
      {Array.from({length:5},(_,i)=><path key={i} d={`M420 ${25+i*12}Q${nose-40-i*9} ${-6+i*10} ${nose+i*7} 115Q${nose-40-i*9} ${236-i*10} 420 ${205-i*12}`} fill="none" stroke="#56c6ed" opacity={.35+i*.1}/>)}
      <Earth x={244} y={115} r={30}/><path d="M244 77V153" stroke="#d8eaff" strokeDasharray="3 3"/>
      {bz!=null&&bz!==0&&<path d={bz>0?'M107 137V83':'M107 83V137'} stroke="#64d8ef" strokeWidth="3" markerEnd="url(#arrow)"/>}
      <g fontSize="11" fill="#c6deef"><text x="12" y="18">Solar wind →</text><text x="76" y="165">Bz {bz==null?'unknown':bz>0?'north':bz<0?'south':'zero'}</text><text x="210" y="179">Earth</text><text x="315" y="221">Magnetic tail</text></g>
    </svg>;}
