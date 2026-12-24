export const scenarios=['Stable','Isolated spike','Gradual drift','Sudden shift'] as const;
export type Scenario=typeof scenarios[number];
export function simulate(scenario:Scenario,alpha:number,count:number){
 let reference=400;
 return Array.from({length:Math.min(count,160)},(_,i)=>{
  const change=scenario==='Isolated spike'&&i===55?100:scenario==='Gradual drift'?Math.max(0,i-40)*.8:scenario==='Sudden shift'&&i>=55?90:0;
  const x=400+Math.sin(i*1.7)*6+Math.cos(i*.37)*4+change;
  const prior=reference;
  reference+=alpha*(x-reference);
  return {i,x,fixed:400,adaptive:prior,fixedFlag:Math.abs(x-400)>30,adaptiveFlag:Math.abs(x-prior)>30};
 });
}
