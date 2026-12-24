import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseOnline} from './onlineData';
import {simulate} from './learningLab';
const envelope={schema:1,status:'warming_up',generated_at:'2026-01-01T00:00:00Z',version:'0.4.0-o1',config:{window:288,threshold:.99,grace:1800},features:Array.from({length:7},(_,i)=>['x'+i,'unit']),sources:[]};
test('online warming up and error envelopes',()=>{assert.equal(parseOnline(envelope).status,'warming_up');assert.equal(parseOnline({...envelope,status:'error'}).status,'error');});
test('online rejects malformed schema and source',()=>{assert.throws(()=>parseOnline({...envelope,schema:2}));assert.throws(()=>parseOnline({...envelope,sources:[{source:'ACE'}]}));});
test('learning lab is causal and deterministic',()=>{const p=simulate('Sudden shift',.08,160);assert.deepEqual(p.slice(0,40),simulate('Sudden shift',.08,40));assert.ok(p[55].adaptiveFlag);assert.ok(p.at(-1)!.fixedFlag);assert.equal(p.at(-1)!.adaptiveFlag,false);assert.equal(p[55].adaptive,p[54].adaptive+.08*(p[54].x-p[54].adaptive));});
test('lab fast adaptation and isolated spike',()=>{assert.ok(simulate('Sudden shift',.3,160).filter(p=>p.adaptiveFlag).length<simulate('Sudden shift',.01,160).filter(p=>p.adaptiveFlag).length);assert.equal(simulate('Isolated spike',.08,160).filter(p=>p.fixedFlag).length,1);assert.equal(simulate('Stable',.08,160).filter(p=>p.adaptiveFlag).length,0);});
