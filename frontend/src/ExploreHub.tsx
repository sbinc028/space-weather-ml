import {useState,type ComponentProps} from 'react';
import {LiveObservatory} from './Explore';
import Playground from './Playground';
import Academy from './SpaceAcademy';
import {readProgress,saveProgress,unlock,type BadgeId} from './academy';
const storage=()=>window.localStorage;
const sections=[['live','☀️ Live Observatory'],['play','🧪 Science Playground'],['academy','🎓 Space Academy']] as const;
export default function ExploreHub(props:ComponentProps<typeof LiveObservatory>&{dark:boolean}){
  const [section,setSection]=useState<typeof sections[number][0]>('live');
  const [badges,setBadges]=useState(()=>readProgress(storage)),[storageFailed,setStorageFailed]=useState(false);
  function earn(id:BadgeId){const next=unlock(badges,id);if(next!==badges){setBadges(next);setStorageFailed(!saveProgress(storage,next));}}
  function reset(){setBadges([]);setStorageFailed(!saveProgress(storage,[]));}
  return <div className="explore-hub"><nav className="lab-nav" aria-label="Explore sections">{sections.map(([key,label])=><button key={key} aria-pressed={section===key} className={section===key?'selected':''} onClick={()=>setSection(key)}>{label}</button>)}</nav>
    {section==='live'?<LiveObservatory {...props}/>:section==='play'?<Playground rows={props.data.rows} sources={props.all} now={props.now} dark={props.dark} earn={earn}/>:<Academy badges={badges} earn={earn} reset={reset} storageFailed={storageFailed}/>}
  </div>;
}
