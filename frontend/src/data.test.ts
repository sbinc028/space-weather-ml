import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDataset,windowRows,latest,freshness,sources,series,MEASUREMENTS,type Dataset} from './data';
const end='2026-12-23T12:00:00Z';
const fixture:Dataset={schema:1,as_of:end,published_at:end,last_success:end,latest_run:null,rows:[
  ['wind','ACE','2026-12-16T11:00:00Z',30,true,0,[300,1,2]],
  ['wind','ACE','2026-12-23T10:00:00Z',1,true,0,[400,2,3]],
  ['mag','IMAP','2026-12-23T11:39:00Z',1,true,0,[1,2,-3,4]],
  ['wind','ACE','2026-12-23T11:55:00Z',1,true,0,[410,null,4]],
]};
test('parse and source selection',()=>{assert.deepEqual(sources(parseDataset(fixture)),['ACE','IMAP']);assert.equal(windowRows(fixture,'1h',['ACE']).length,1);assert.equal(windowRows(fixture,'7d',['ACE']).length,2);assert.equal(windowRows(fixture,'30d',['ACE']).length,3);assert.equal(windowRows(fixture,'24h',[]).length,0);});
test('missing, current, stale, unavailable, future',()=>{const row=latest(fixture.rows,'wind','ACE');assert.equal(freshness(row,0,Date.parse(end)),'Current');assert.equal(freshness(row,1,Date.parse(end)),'Missing');assert.equal(freshness(row,0,Date.parse(end)+3600000),'Stale');assert.equal(freshness(undefined,0,Date.parse(end)),'Unavailable');assert.equal(freshness(row,0,Date.parse(end)-3600000),'Future');});
test('gaps and independent timestamps',()=>{const s=series(windowRows(fixture,'24h',['ACE','IMAP']),MEASUREMENTS[0],'ACE');assert.deepEqual(s.y,[400,null,410]);assert.equal(s.x.at(-1),'2026-12-23T11:55:00Z');assert.equal(series(fixture.rows,MEASUREMENTS[5],'IMAP').x[0],'2026-12-23T11:39:00Z');});
test('reject schema, invalid timestamp, NaN, duplicate',()=>{assert.throws(()=>parseDataset({...fixture,schema:2}));assert.throws(()=>parseDataset({...fixture,as_of:'2026-12-23T12:00:00'}));const copy=structuredClone(fixture);copy.rows[0][6][0]=NaN;assert.throws(()=>parseDataset(copy));assert.throws(()=>parseDataset({...fixture,rows:[...fixture.rows,fixture.rows.at(-1)]}));});
test('empty data allowed',()=>assert.deepEqual(parseDataset({...fixture,rows:[]}).rows,[]));
