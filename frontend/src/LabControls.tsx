import {limits,type Conditions} from './playground';
const LABELS={speed:'Wind speed (km/s)',density:'Protons (cm⁻³)',bx:'Bx (nT)',by:'By (nT)',bz:'Bz (nT)'};
export function ConditionSlider({field,value,onChange}:{field:keyof Conditions;value:number;onChange:(v:number)=>void}){
  const [min,max]=limits[field];
  return <label className="lab-slider"><span>{LABELS[field]} <output>{value.toFixed(field==='density'?1:0)}</output></span><input type="range" min={min} max={max} step={field==='density'?.5:1} value={value} onChange={e=>onChange(Number(e.target.value))}/></label>;
}
