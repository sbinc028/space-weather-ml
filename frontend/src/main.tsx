import React,{useEffect,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import Chart from './Chart';
import {MEASUREMENTS,RANGES,age,freshness,latest,parseDataset,sources,utc,windowRows,type Dataset,type Range} from './data';
import {COLORS,PRESSURE,pressureRows,parseAurora,type Aurora} from './observatory';
import ExploreHub from './ExploreHub';
import './style.css';
import {parseML,type MLData} from './mlData';
const MachineLearning=React.lazy(()=>import('./MachineLearning'));
const MagneticVector=React.lazy(()=>import('./MagneticVector'));

function App(){
  const [data,setData]=useState<Dataset|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
  const [range,setRange]=useState<Range>('24h'),[selection,setSelection]=useState<string[]|null>(null),[reset,setReset]=useState(0);
  const [dark,setDark]=useState(()=>window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [now,setNow]=useState(Date.now());
  const [reload,setReload]=useState(0);
  const [tab,setTab]=useState<'explore'|'science'|'ml'>('explore');
  const [overlay,setOverlay]=useState(false),[overlayData,setOverlayData]=useState<MLData|null>(null),[overlayError,setOverlayError]=useState(false);
  useEffect(()=>{
    if(!overlay||tab!=='science')return; const c=new AbortController();
    fetch(import.meta.env.BASE_URL+'ml.json',{signal:c.signal,cache:'no-store'}).then(async r=>{if(!r.ok)throw Error();const b=await r.text();if(b.length>8*1024*1024)throw Error();return parseML(JSON.parse(b));}).then(d=>{if(!c.signal.aborted){setOverlayData(d);setOverlayError(false);}}).catch(()=>{if(!c.signal.aborted){setOverlayData(null);setOverlayError(true);}});
    return()=>c.abort();
  },[overlay,tab,reload,data?.published_at]);
  const [aurora,setAurora]=useState<Aurora|null>(null),[auroraError,setAuroraError]=useState(''),[auroraLoading,setAuroraLoading]=useState(true);
  useEffect(()=>{
    let controller:AbortController|undefined;
    async function load(){controller?.abort();controller=new AbortController();const signal=controller.signal;setAuroraLoading(true);
      try{const res=await fetch(import.meta.env.BASE_URL+'aurora.json',{signal,cache:'no-store'});if(!res.ok)throw Error('Aurora forecast not published');const body=await res.text();if(body.length>2*1024*1024)throw Error('Aurora payload too large');const parsed=parseAurora(JSON.parse(body));if(!signal.aborted){setAurora(parsed);setAuroraError('');}}catch{if(!signal.aborted)setAuroraError('Aurora refresh unavailable');}finally{if(!signal.aborted)setAuroraLoading(false);}
    }
    void load();const timer=setInterval(load,5*60000);return()=>{controller?.abort();clearInterval(timer);};
  },[reload]);
  useEffect(()=>{
    document.documentElement.dataset.theme=dark?'dark':'light';
  },[dark]);
  useEffect(()=>{
    let controller:AbortController|undefined, disposed=false;
    async function load(){
      controller?.abort();controller=new AbortController();const signal=controller.signal;
      setLoading(true);
      try{
        const res=await fetch(import.meta.env.BASE_URL+'data.json',{cache:'no-store',signal});
        if(!res.ok)throw Error('Dataset not published yet');
        const parsed=parseDataset(await res.json());
        if(!disposed&&!signal.aborted){setData(parsed);setError('');}
      }catch(err){if(!disposed&&!signal.aborted)setError(err instanceof Error?err.message:'Unable to load observations');}
      finally{if(!disposed&&!signal.aborted)setLoading(false);}
    }
    void load();const timer=setInterval(load,5*60000);
    return()=>{disposed=true;controller?.abort();clearInterval(timer);};
  },[reload]);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer);},[]);
  const all=useMemo(()=>data?sources(data):[],[data]);
  const selected=useMemo(()=>selection===null?all:all.filter(s=>selection.includes(s)),[selection,all]);
  const rows=useMemo(()=>data?windowRows(data,range,selected):[],[data,range,selected]);
  const pressureHistory=useMemo(()=>pressureRows(rows),[rows]);
  const pressureAll=useMemo(()=>data?pressureRows(data.rows):[],[data]);
  const start=data?new Date(Date.parse(data.as_of)-RANGES[range]*3600000).toISOString():'';
  const older=data?.rows[0]?.[2];
  const publicationStale=data && now-Date.parse(data.published_at)>45*60000;
  return <main>
    <header className="header">
      <div className="brand"><span className="logo" aria-hidden="true">☀</span><div><h1>Space Weather ML</h1><p>Solar wind observatory · NOAA SWPC</p></div></div>
      <div className="header-actions"><a href="https://www.swpc.noaa.gov/products/real-time-solar-wind" target="_blank" rel="noreferrer">NOAA source ↗</a><button className="iconbutton" onClick={()=>setDark(!dark)} aria-label={'Switch to '+(dark?'light':'dark')+' theme'}>{dark?'☀ Light':'◐ Dark'}</button></div>
    </header>
    <nav className="tabs" aria-label="Observatory views"><button aria-pressed={tab==='explore'} className={tab==='explore'?'selected':''} onClick={()=>setTab('explore')}>☀ Explore</button><button aria-pressed={tab==='science'} className={tab==='science'?'selected':''} onClick={()=>setTab('science')}>◆ Science</button><button aria-pressed={tab==='ml'} className={tab==='ml'?'selected':''} onClick={()=>setTab('ml')}>🧠 Machine Learning</button></nav>
    <section className="status-strip" aria-label="Data status">
      <div><span className="eyebrow">Snapshot exported</span><strong className={publicationStale?'warning':''}>{data?age(data.published_at,now):'Unavailable'}</strong><small>{utc(data?.published_at)}</small></div>
      <div><span className="eyebrow">Last successful collection</span><strong className={data?.last_success&&now-Date.parse(data.last_success)>45*60000?'warning':''}>{age(data?.last_success,now)}</strong><small>{utc(data?.last_success)}</small></div>
      <div><span className="eyebrow">Latest observation</span><strong>{age(data?.rows.at(-1)?.[2],now)}</strong><small>{utc(data?.rows.at(-1)?.[2])}</small></div>
      <div className="status-action"><span className="eyebrow">Snapshot status</span><strong className={error||publicationStale?'warning':'good'}>{error?'Refresh failed':!data?'Unavailable':publicationStale?'Delayed': 'Published'}</strong><button onClick={()=>setReload(n=>n+1)} disabled={loading}>{loading?'Loading…':'↻ Refresh'}</button></div>
    </section>
    {error&&<p role="alert" className="notice">{error}. {data?'Showing the last loaded snapshot.':'Run the collection/deployment workflow to publish observations.'}</p>}
    {tab==='explore'?<ExploreHub data={data??{schema:1,as_of:'',published_at:'',last_success:null,latest_run:null,rows:[]}} all={all} now={now} aurora={aurora} auroraError={auroraError} auroraLoading={auroraLoading} dark={dark}/>:tab==='ml'?<React.Suspense fallback={<p className="notice">Loading ML…</p>}><MachineLearning dark={dark} now={now} reload={reload}/></React.Suspense>:!data?<section className="empty" aria-live="polite">{loading?'Loading NOAA observations…':'No published data available.'}</section>:<>
      <section className="toolbar">
        <div><h2>Solar wind measurements</h2><p>Current: latest observed record per spacecraft. Charts end at {utc(data.as_of)}.</p></div>
        <div className="range" aria-label="Time range">{(Object.keys(RANGES) as Range[]).map(r=><button key={r} className={range===r?'selected':''} aria-pressed={range===r} onClick={()=>setRange(r)}>{r}</button>)}</div>
      </section>
      <section className="filters"><span className="eyebrow">Spacecraft</span><button className={selection===null?'selected':''} aria-pressed={selection===null} onClick={()=>setSelection(null)}>All</button>{all.map((source,i)=><label className="source" key={source}><input type="checkbox" checked={selected.includes(source)} onChange={()=>setSelection(selected.includes(source)?selected.filter(s=>s!==source):[...selected,source])}/><span className={'stroke stroke-'+i%6} style={{borderColor:COLORS[i%6]}}/>{source}</label>)}<label className="source"><input type="checkbox" checked={overlay} onChange={e=>setOverlay(e.target.checked)}/> ML anomalies</label><button className="reset" onClick={()=>setReset(n=>n+1)}>Reset charts</button></section>
      <p className="coverage">{older?'Available since '+utc(older):'No observations in snapshot'} · Last 24h: original samples · older: 5 min / 30 min sampled observations. Colors and dashed styles identify spacecraft; gaps are not filled.</p>
      {overlay&&<p className="coverage">{overlayError?"ML overlay unavailable.":!overlayData?"Loading ML overlay…":overlayData.status!=="ready"?"ML not ready.":"Orange markers: original measurements associated with either model flag; not confirmed storms."}</p>}
      {!selected.length&&<p className="notice">Select at least one spacecraft to view observations.</p>}
      <section className="charts">
        {[...MEASUREMENTS,PRESSURE].map(m=><article key={m.label} className="chart-card" style={{'--measurement':m.color} as React.CSSProperties}>
          <div className="chart-heading"><h3>{m.label} <small>{m.unit}</small></h3><span className="measurement-dot"/></div>
          <p className="description">{m.description}</p>
          <div className="current-readings">
            {selected.map(source=>{const row=latest(m===PRESSURE?pressureAll:data.rows,m.feed,source);const state=freshness(row,m.index,now);const value=row?.[6][m.index];return <div className="reading" style={{borderColor:COLORS[all.indexOf(source)%6]}} key={source} title={utc(row?.[2])+' · NOAA active: '+(row?.[4]===null||!row?'unknown':row[4]?'yes':'no')}>
              <span>{source}{row?.[4]===true?' · active':''}</span><strong>{value===null||value===undefined?'—':value.toLocaleString('en-US',{maximumSignificantDigits:5})}</strong><small className={state==='Current'?'good':'warning'}>{state} · {age(row?.[2],now)}</small>
            </div>;})}
            {!selected.length&&<small>No spacecraft selected</small>}
          </div>
          <div className="plot-wrap"><Chart rows={m===PRESSURE?pressureHistory:rows} measurement={m} selected={selected} start={start} end={data.as_of} dark={dark} revision={range+selected.join('|')+reset} allSources={all} anomalies={overlay&&overlayData?.status==="ready"?overlayData.sources:undefined}/>{!(m===PRESSURE?pressureHistory:rows).some(r=>r[0]===m.feed&&r[6][m.index]!==null)&&<div className="plot-empty">No measurements in this range</div>}</div>
        </article>)}
      </section>
      <React.Suspense fallback={<p className="notice">Loading magnetic vector…</p>}><MagneticVector rows={rows} sources={selected} dark={dark}/></React.Suspense>
      <details className="technical"><summary>Pipeline health &amp; data quality</summary><p>Diagnostics at export time. The snapshot timestamp records generation of the published JSON, not the later Pages deployment completion. If a later collection or export fails, the previous snapshot remains online; check GitHub Actions for newer failures.</p>
      <div className="technical-grid"><div><h3>Latest logged run</h3><p>{data.latest_run?.status??'Unavailable'} · {utc(data.latest_run?.started_at)}</p><p>Finished: {utc(data.latest_run?.finished_at)}</p><p>Exported observations: {data.rows.length.toLocaleString()}</p><p>Collection cadence: approximately 15 min (may drift)</p></div>
      {(['wind','mag'] as const).map(feed=><div key={feed}><h3>{feed==='wind'?'Plasma':'Magnetic field'}</h3>{Object.entries(data.latest_run?.counts[feed]??{}).map(([key,value])=><div className="diagnostic" key={key}><span>{key.replaceAll('_',' ')}</span><strong>{value.toLocaleString()}</strong></div>)}{!data.latest_run&&<p>No run diagnostics.</p>}</div>)}</div>
      <p>Current = observation age ≤30 min. Delayed publication = age &gt;45 min. Missing = null in the latest record. Unavailable = no record. NOAA quality codes are shown as supplied; no storm classification is performed.</p></details>
    </>}
    <footer>NOAA Space Weather Prediction Center · UTC throughout · Educational monitoring · NOAA aurora forecast is external · Not an operational warning service.</footer>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
