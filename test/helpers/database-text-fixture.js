'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto');
function createTextFixture(){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-text-files-')),owner=randomUUID();
 const files={thai:path.join(directory,'Products-Thai.csv'),utf8:path.join(directory,'Products-UTF8.csv'),fixed:path.join(directory,'Products-Fixed.txt'),broken:path.join(directory,'Broken.csv'),correctness:path.join(directory,'Products-Correctness.csv'),unicode:path.join(directory,'Products-Unicode.csv')};
 fs.writeFileSync(path.join(directory,'owner.json'),JSON.stringify({owner}));
 function writeThai(changed=false){fs.writeFileSync(files.thai,Buffer.concat([Buffer.from('code,name,note\r\n'+(changed?'0003':'0001')+',"'),Buffer.from([0xaa,0xd2]),Buffer.from('",\r\n0002,"Tea, milk","line one\r\nline two"')]));}
 writeThai();fs.writeFileSync(files.utf8,'code;name;note\n0001;ชา;\n0002;Coffee;B');fs.writeFileSync(files.fixed,'0001Tea \n0002Milk');fs.writeFileSync(files.broken,'code,code\n0001,Tea');
 function writeCorrectness(changed=false){fs.writeFileSync(files.correctness,'\r\ncode;name;note\r\n"";"";""\r\n'+(changed?'0002':'0001')+';ชา;"line one\r\nline two"\r\n;;\r\n');}
 writeCorrectness();
 function writeUnicode(changed=false){const bytes=Buffer.from('code;name\r\n'+(changed?'0003':'0001')+';ชา\r\n0002;กาแฟ','utf16le');if(changed)for(let i=0;i<bytes.length;i+=2){const first=bytes[i];bytes[i]=bytes[i+1];bytes[i+1]=first;}fs.writeFileSync(files.unicode,Buffer.concat([Buffer.from(changed?[254,255]:[255,254]),bytes]));}
 writeUnicode();
 return {directory,files,writeThai,writeCorrectness,writeUnicode,dispose(){const resolved=path.resolve(directory);if(!resolved.startsWith(path.resolve(os.tmpdir())+path.sep+'qlabel-text-files-')||JSON.parse(fs.readFileSync(path.join(resolved,'owner.json'))).owner!==owner)throw Error('Fixture ownership changed');fs.rmSync(resolved,{recursive:true,force:true});}};
}
module.exports={createTextFixture};
