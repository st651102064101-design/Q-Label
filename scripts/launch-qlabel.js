'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process');
const {APP_NAME}=require('../lib/application-brand');
async function prepareRuntime({distDir,sourceRoot,patch=require('../lib/windows-exe-branding').patchWindowsExecutableBranding}={}){
 const source=path.join(distDir,'electron.exe'),exe=path.join(distDir,'Q-Label.exe'),stamp=path.join(distDir,'.q-label-runtime');
 const stat=await fs.stat(source),icon=await fs.stat(path.join(sourceRoot,'build/icon.ico'));
 const key=JSON.stringify([APP_NAME,stat.size,stat.mtimeMs,icon.mtimeMs]);
 try{if(await fs.readFile(stamp,'utf8')===key){await fs.access(exe);return exe;}}catch(_){}
 await fs.copyFile(source,exe);
 const result=await patch(exe,{sourceRoot,productName:APP_NAME,iconPath:path.join(sourceRoot,'build/icon.ico')});
 if(!result.ok)throw Error('Could not prepare Q-Label.exe: '+(result.error||result.reason||'branding failed'));
 await fs.writeFile(stamp,key);return exe;
}
async function main(){const sourceRoot=path.resolve(__dirname,'..');
 const executable=process.platform==='win32'?await prepareRuntime({sourceRoot,distDir:path.join(sourceRoot,'node_modules/electron/dist')}):require('electron');
 if(process.argv.includes('--prepare-only')){console.log(executable);return;}
 const env={...process.env,QLABEL_SPLASH:'1'};delete env.ELECTRON_RUN_AS_NODE;
 const child=spawn(executable,[sourceRoot,...process.argv.slice(2)],{cwd:sourceRoot,stdio:'inherit',env,windowsHide:true});
 child.on('error',e=>{console.error(e.message);process.exitCode=1;});child.on('exit',code=>{process.exitCode=code??1;});
}
module.exports={prepareRuntime};if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
