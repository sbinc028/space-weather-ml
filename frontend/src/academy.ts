export const BADGES=[
  {id:'race',icon:'🏁',name:'Solar Wind Racer',hint:'Finish a Sun–Earth race.'},
  {id:'shield',icon:'🛡️',name:'Shield Engineer',hint:'Change wind pressure in the shield lab.'},
  {id:'aurora',icon:'🌈',name:'Aurora Artist',hint:'Explore a different auroral emission.'},
  {id:'magnet',icon:'🧲',name:'Magnetic Explorer',hint:'Change the magnetic vector.'},
  {id:'scale',icon:'🪐',name:'Space Navigator',hint:'Explore an astronomical object.'},
  {id:'quiz',icon:'🎓',name:'Space Weather Scientist',hint:'Complete a quiz with at least three correct answers.'},
  {id:'discover',icon:'✨',name:'Curious Astronaut',hint:'Discover a space fact.'}
] as const;
export type BadgeId=typeof BADGES[number]['id'];
export const KEY='swml-academy-v1';
type StorageLike=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export function readProgress(storage:()=>StorageLike):BadgeId[]{
  try{const p:unknown=JSON.parse(storage().getItem(KEY)??'[]');return Array.isArray(p)?BADGES.filter(b=>p.includes(b.id)).map(b=>b.id):[];}catch{return [];}
}
export function saveProgress(storage:()=>StorageLike,ids:BadgeId[]){try{storage().setItem(KEY,JSON.stringify(ids));return true;}catch{return false;}}
export function unlock(ids:BadgeId[],id:BadgeId){return ids.includes(id)?ids:[...ids,id];}
export type Question={prompt:string;options:string[];answer:number;why:string};
const q=(prompt:string,options:string[],answer:number,why:string):Question=>({prompt,options,answer,why});
export const QUESTIONS=[
q('What is the Sun?',['A planet','A star','A moon'],1,'The Sun is our nearest star.'),
q('What is solar wind made of?',['Charged particles','Air like on Earth','Water drops'],0,'Solar wind is a flow of plasma, including electrons and protons.'),
q('How long does sunlight take to reach Earth?',['About 8 minutes','About 4 days','About 1 second'],0,'Light takes about 8.3 minutes to cross one astronomical unit.'),
q('Which travels faster?',['Solar wind','Light','Both equal'],1,'Light travels far faster than solar-wind particles.'),
q('What happens to pressure if wind speed doubles at fixed density?',['It halves','It doubles','It quadruples'],2,'Proton dynamic pressure is proportional to speed squared.'),
q('What does Earth’s magnetic field help do?',['Deflect charged particles','Stop all sunlight','Create gravity'],0,'The magnetosphere helps redirect charged particles.'),
q('What is a magnetotail?',['A comet tail','The stretched night-side magnetic region','A moon orbit'],1,'Solar wind stretches the magnetosphere away from the Sun.'),
q('Which gas often emits green auroral light?',['Oxygen','Helium','Carbon dioxide'],0,'Excited atomic oxygen can release green light.'),
q('Where is red oxygen aurora commonly produced?',['Above 200 km','In ocean water','At ground level'],0,'Red oxygen emissions are common high in the upper atmosphere.'),
q('Which species can contribute blue auroral light?',['Nitrogen','Liquid water','Salt'],0,'Nitrogen molecules and ions can emit blue light.'),
q('What causes auroral light?',['Excited gases releasing energy','Sunlight reflected off snow','Clouds catching fire'],0,'Energetic particles excite atmospheric gases, which then emit light.'),
q('Where is Sun–Earth L1?',['On Earth','Toward the Sun from Earth','Behind the Moon forever'],1,'L1 is about 1.5 million km sunward of Earth.'),
q('Why watch solar wind near L1?',['To sample particles before they reach Earth','To land on a planet','To measure rain'],0,'Upstream measurements help monitor approaching solar wind.'),
q('What does negative GSM Bz mean?',['Southward magnetic component','No magnetic field','Faster light'],0,'Bz describes the north–south part of the vector.'),
q('What units describe magnetic field here?',['Kilograms','Nanotesla','Degrees Celsius'],1,'The interplanetary magnetic field is measured in nanotesla.'),
q('Is an unusual reading proof of a geomagnetic storm?',['Yes','No','Only at night'],1,'Multiple conditions and observations are needed to identify a storm.'),
q('How many Earth diameters span the Sun?',['About 2','About 110','About 10,000'],1,'The Sun is roughly 1.4 million km wide.'),
q('Does a sandbox experiment change NOAA measurements?',['Yes','No','Only when paused'],1,'Experiments are local illustrations, separate from observations.')
];
export function chooseQuestions(random=Math.random,count=4){
  const pool=[...QUESTIONS];for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}return pool.slice(0,Math.max(3,Math.min(5,count)));
}
export function score(questions:Question[],answers:number[]){return questions.reduce((n,q,i)=>n+Number(q.answer===answers[i]),0);}
export const FACTS=['The Sun is about 4.5 billion years old.','The Moon is about 30 Earth diameters away.','Sunlight reaches Earth in about eight minutes.','Solar wind is plasma, not ordinary air.','The Sun is roughly 110 Earth diameters wide.','L1 is about four Moon distances toward the Sun.','Green aurora often comes from atomic oxygen.'];
