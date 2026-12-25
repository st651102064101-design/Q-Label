'use strict';
// One general sentence used to hide every cause: a wrong password, a file that is gone, a table that is too long.
const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {DatabaseProviderError,DatabaseFileError,providerErrorMessage,isDatabaseProviderErrorCode}=require('../lib/database/provider-error');
const {createProviderSessions}=require('../lib/database/provider-sessions');
const codes=['LOGIN_FAILED','DATABASE_NOT_FOUND','SERVER_UNREACHABLE','CONNECTION_TIMEOUT','CERTIFICATE_NOT_TRUSTED','PERMISSION_DENIED','DRIVER_NOT_FOUND','FILE_NOT_FOUND','FILE_IN_USE','FILE_PASSWORD','FILE_FORMAT','DUPLICATE_COLUMNS'];
function session(open){const owner=new EventEmitter();owner.isDestroyed=()=>false;return createProviderSessions({registry:{detect:async()=>({available:true,capabilities:[]}),open}}).inspect(owner,{sessionId:'one',generation:1,typeId:'text',config:{}});}

test('each cause has its own sentence that says what to do',()=>{
 const texts=codes.map(providerErrorMessage),general=providerErrorMessage('PROVIDER_ERROR');
 for(const [i,text] of texts.entries()){assert.ok(isDatabaseProviderErrorCode(codes[i]),codes[i]);assert.notEqual(text,general,codes[i]);assert.ok(text.length>25&&text.length<220,codes[i]);}
 assert.equal(new Set(texts).size,codes.length);
});
test('a cause found while connecting reaches the window with its code',async()=>{
 const result=await session(async()=>{throw new DatabaseProviderError('LOGIN_FAILED');});
 assert.equal(result.ok,false);assert.deepEqual(result.error,{code:'LOGIN_FAILED',message:providerErrorMessage('LOGIN_FAILED')});
});
test('a problem that our own file reader describes is shown as it is, in one short line',async()=>{
 const shown=await session(async()=>{throw new DatabaseFileError('Worksheet Notes has invalid or duplicate column names.');});
 assert.deepEqual(shown.error,{code:'FILE_UNREADABLE',message:'Worksheet Notes has invalid or duplicate column names.'});
 const long=await session(async()=>{throw new DatabaseFileError('Line one\r\nline two '+'x'.repeat(2000));});
 assert.ok(long.error.message.length<=400);assert.ok(!/[\r\n]/.test(long.error.message));assert.match(long.error.message,/^Line one line two x+…$/);
 assert.equal((await session(async()=>{throw new DatabaseFileError('');})).error.message,providerErrorMessage('PROVIDER_ERROR'));
});
test('any other error stays hidden, because a driver may put a password in it',async()=>{
 for(const error of [Error('Password=private;Token=secret'),Object.assign(Error('Password=private'),{code:'LOGIN_FAILED'}),Object.assign(Error('Password=private'),{code:'FILE_UNREADABLE'})]){
  const result=await session(async()=>{throw error;});assert.equal(result.error.code,'PROVIDER_ERROR');assert.doesNotMatch(JSON.stringify(result),/private|secret/);
 }
});
