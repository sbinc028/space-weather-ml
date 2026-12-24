import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseML,flag,type Point} from './mlData';
const warm={schema:1,status:'warming_up',generated_at:'2026-01-01T00:00:00Z',features:Array.from({length:7},()=>['x','unit']),sources:[]};
test('ML warmup and error payloads',()=>{assert.equal(parseML(warm).status,'warming_up');assert.equal(parseML({...warm,status:'error'}).status,'error');});
test('ML rejects unknown schema, timestamps, malformed model',()=>{assert.throws(()=>parseML({...warm,schema:2}));assert.throws(()=>parseML({...warm,generated_at:'bad'}));assert.throws(()=>parseML({...warm,sources:[{source:'ACE',status:'ready',available:1,quality:{}}]}));});
test('ML model flag filters',()=>{const p={flags:[false,true]} as Point;assert.equal(flag(p,'both'),true);assert.equal(flag(p,'forest'),true);assert.equal(flag(p,'stat'),false);});
