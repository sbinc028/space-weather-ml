import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pressure,pressureRows,vector,magneticRows,selectedIndex,parseAurora,auroraValue,auroraExpired} from './observatory';
import type {Row} from './data';
const time='2026-12-23T12:00:00Z';
const w:Row=['wind','ACE',time,1,true,0,[400,5,10000]];
const m:Row=['mag','ACE',time,1,true,0,[1,-2,3,4]];
test('pressure units and missing values',()=>{
  assert.ok(Math.abs(pressure(400,5)!-1.338097538952)<1e-10);
  assert.equal(pressure(null,5),null);assert.equal(pressure(400,-1),null);assert.equal(pressure(Infinity,5),null);
  const rows=pressureRows([w,m]);assert.equal(rows.length,1);assert.equal(rows[0][6][0],pressure(400,5));assert.equal(w[6][0],400);
});
test('magnetic complete vector, spacecraft and slider',()=>{
  assert.deepEqual(vector(m),[1,-2,3]);assert.equal(vector(w),null);assert.equal(vector([...m.slice(0,6),[1,null,3,4]] as Row),null);
  assert.deepEqual(magneticRows([w,m,['mag','IMAP',time,1,true,0,[2,3,4,5]]],'ACE'),[m]);assert.equal(selectedIndex(7,0),6);assert.equal(selectedIndex(7,3),3);assert.equal(selectedIndex(0,3),0);
});
test('aurora schema, coordinate order, stale time',()=>{
  const grid=Array(65160).fill(0);grid[359*181+90]=42;
  const raw={schema:1,observation_time:time,forecast_time:'2026-12-23T12:45:00Z',retrieved_at:time,grid};
  const a=parseAurora(raw);assert.equal(auroraValue(a,-1,0),42);assert.equal(auroraExpired(a,Date.parse('2026-12-23T12:46:00Z')),true);
  assert.throws(()=>parseAurora({...raw,grid:[1]}));assert.throws(()=>parseAurora({...raw,forecast_time:'2026-12-23T11:00:00Z'}));
  grid[3]=101;assert.throws(()=>parseAurora(raw));
});
