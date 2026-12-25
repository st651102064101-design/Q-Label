'use strict';
const path=require('node:path'),childProcess=require('node:child_process');
// Whether Windows writes the hour with a leading zero (08:30) or without one (8:30). Excel shows its built-in time formats in the same way.
// The answer is kept for a minute. Anything that goes wrong means no leading zero.
function createTimeSetting({platform=process.platform,execFile=childProcess.execFile,now=Date.now}={}){
  let answer,until=0;
  const ask=()=>new Promise(resolve=>{try{execFile(path.win32.join(process.env.SystemRoot||'C:\\Windows','System32','reg.exe'),['query','HKCU\\Control Panel\\International','/v','iTLZero'],{windowsHide:true,timeout:5000,encoding:'utf8'},(error,text)=>resolve(!error&&/iTLZero\s+REG_SZ\s+1\s*$/m.test(text)));}catch{resolve(false);}});
  return function timeLeadingZero(){if(platform!=='win32')return Promise.resolve(false);if(!answer||now()>=until){until=now()+60000;answer=ask();}return answer;};
}
module.exports={createTimeSetting};
