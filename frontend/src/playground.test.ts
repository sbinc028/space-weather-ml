import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AU,LIGHT,DEFAULTS,travelSeconds,pressure,fieldInfo,scaleFraction,emission,measured,displayConditions,shieldNose,safeValue} from './playground';
import {chooseQuestions,QUESTIONS,score,readProgress,saveProgress,unlock,KEY,type BadgeId} from './academy';
import type {Row} from './data';
const time='2026-12-23T12:00:00Z',now=Date.parse(time)+60000;
const w:Row=['wind','ACE',time,1,true,0,[400,5,10000]],m:Row=['mag','ACE',time,1,true,0,[1,-2,3,4]];
test('travel time: AU, speed, light, invalid inputs',()=>{
 assert.ok(Math.abs(travelSeconds(AU,LIGHT)!-499.0048)<.001);assert.equal(travelSeconds(AU,400),AU/400);assert.equal(travelSeconds(AU,0),null);assert.equal(travelSeconds(-1,5),null);assert.equal(travelSeconds(Infinity,5),null);
});
test('proton pressure scales quadratically with speed and linearly with density',()=>{
 assert.ok(Math.abs(pressure(400,5)!-1.338097538952)<1e-10);assert.equal(pressure(800,5),4*pressure(400,5)!);assert.equal(pressure(400,10),2*pressure(400,5)!);assert.ok(shieldNose(10)>shieldNose(1));assert.equal(pressure(NaN,1),null);
});
test('vector orientation and degeneracy',()=>{
 assert.deepEqual(fieldInfo([3,4,0]),{magnitude:5,elevation:0,azimuth:Math.atan2(4,3)*180/Math.PI,direction:'Zero Bz'});
 assert.equal(fieldInfo([0,0,-5])?.elevation,-90);assert.equal(fieldInfo([0,0,-5])?.azimuth,null);assert.equal(fieldInfo([0,0,0])?.elevation,null);assert.equal(fieldInfo([1,NaN,3]),null);
});
test('scale: linear and logarithmic, bounds',()=>{
 assert.equal(scaleFraction(100,1000,false),.1);assert.equal(scaleFraction(200,100,false),1);assert.equal(scaleFraction(0,100,true),0);assert.ok(scaleFraction(100,1000,true)!>.1);assert.equal(scaleFraction(-5,100,true),null);
});
test('aurora examples reject invalid species and altitude',()=>{
 assert.equal(emission('green',150)?.typical,true);assert.equal(emission('green',350)?.typical,false);assert.equal(emission('red',300)?.typical,true);assert.equal(emission('violet',95)?.typical,true);assert.equal(emission('blue',150)?.typical,true);assert.equal(emission('x',100),null);assert.equal(emission('red',Infinity),null);
});
test('sandbox isolated from original observations and restore live',()=>{
 const snapshot=JSON.stringify([w,m]);const sandbox={...DEFAULTS,speed:900,bz:-10};
 assert.equal(displayConditions('sandbox',w,m,sandbox).speed,900);
 assert.equal(displayConditions('live',w,m,sandbox).speed,400);assert.equal(displayConditions('live',w,m,sandbox).bz,3);
 assert.equal(JSON.stringify([w,m]),snapshot);
});
test('recent valid measurements only, missing and out-of-range rejected',()=>{
 assert.deepEqual(measured([w,m],'ACE',now),{speed:400,density:5,bx:1,by:-2,bz:3});
 assert.deepEqual(measured([w,m],'ACE',now+3600000),{});assert.deepEqual(measured([w,m],'ACE',now-120000),{});assert.deepEqual(measured([],'ACE',now),{});
 assert.equal(safeValue('density',null),null);assert.equal(safeValue('speed',5000),null);assert.equal(safeValue('bz',Infinity),null);
 assert.deepEqual(measured([['wind','ACE',time,1,true,0,[null,5,null]]],'ACE',now),{density:5});
});
test('quiz selection unique, bounded, and scoring',()=>{
 const q=chooseQuestions(()=>.3);assert.equal(q.length,4);assert.equal(new Set(q).size,4);assert.equal(chooseQuestions(()=>.5,9).length,5);assert.equal(chooseQuestions(()=>.5,1).length,3);assert.equal(score(q,q.map(x=>x.answer)),4);assert.equal(score(q,[]),0);assert.equal(QUESTIONS.length,18);
});
test('achievement deduplication, persistence and reset',()=>{
 const db=new Map<string,string>();const storage=()=>({getItem:(k:string)=>db.get(k)??null,setItem:(k:string,v:string)=>{db.set(k,v);},removeItem:(k:string)=>{db.delete(k);}});
 let p:BadgeId[]=[];p=unlock(p,'race');p=unlock(p,'race');assert.deepEqual(p,['race']);assert.equal(saveProgress(storage,p),true);assert.deepEqual(readProgress(storage),p);db.set(KEY,'["race","unknown","race"]');assert.deepEqual(readProgress(storage),['race']);saveProgress(storage,[]);assert.deepEqual(readProgress(storage),[]);
});
test('blocked storage and corrupt progress never throw',()=>{
 const blocked=()=>{throw Error('blocked');};assert.deepEqual(readProgress(blocked),[]);assert.equal(saveProgress(blocked,['race']),false);assert.deepEqual(readProgress(()=>({getItem:()=>'{',setItem:()=>{},removeItem:()=>{}})),[]);
});
