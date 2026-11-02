'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('startup requests settings and project list concurrently before either resolves',async()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=src.indexOf('function beginStartupRequests('),end=src.indexOf('\nfunction rememberRecentTemplate(',start);assert.ok(start>=0&&end>start,'startup requests must have a shared coordinator');
 const calls=[],pending={};const context={startupRequest:(label,action)=>{calls.push(label);return action();},window:{zebra:{getSettings:()=>new Promise(r=>pending.settings=r),listTemplates:()=>new Promise(r=>pending.templates=r)}}};vm.runInNewContext(src.slice(start,end),context);const requests=context.beginStartupRequests();await Promise.resolve();assert.deepEqual(calls,['settings','label list']);pending.settings({printer:'Zebra'});pending.templates([{file:'label.json'}]);assert.equal((await requests.settings).printer,'Zebra');assert.equal((await requests.templates)[0].file,'label.json');
});

test('independent delayed startup reads overlap instead of adding their delays',async()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8'),start=src.indexOf('function beginStartupRequests('),end=src.indexOf('\nfunction rememberRecentTemplate(',start),wait=()=>new Promise(r=>setTimeout(()=>r({}),180));
 const context={startupRequest:(_label,action)=>action(),window:{zebra:{getSettings:wait,listTemplates:wait}}};vm.runInNewContext(src.slice(start,end),context);
 const before=Date.now(),requests=context.beginStartupRequests();await Promise.all([requests.settings,requests.templates]);const elapsed=Date.now()-before;assert.ok(elapsed<320,`reads should overlap; elapsed ${elapsed} ms`);
});
