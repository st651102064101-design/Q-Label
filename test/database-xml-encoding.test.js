'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const api=require('../lib/database-import');
const thai=text=>Uint8Array.from(text,c=>c>='\u0e01'&&c<='\u0e5b'?c.charCodeAt(0)-0x0e01+0xa1:c.charCodeAt(0));
const doc=(name,value='ชาเขียว',quote='"')=>`<?xml version='1.0' encoding=${quote}${name}${quote}?>\n<rows><row><name>${value}</name></row><row><name>x</name></row></rows>`;
const names=async(bytes,encoding='auto')=>(await api.importFile('xml',bytes,{encoding}))[0].rows.map(row=>row.name);
test('XML is read with the encoding that it declares',async()=>{
 for(const name of ['windows-874','TIS-620','tis-620','ISO-8859-11'])for(const quote of ['"',"'"])assert.deepEqual(await names(thai(doc(name,'ชาเขียว',quote))),['ชาเขียว','x'],name);
 assert.deepEqual(await names(Buffer.from(doc('ISO-8859-1','Café'),'latin1')),['Café','x']);assert.deepEqual(await names(Buffer.from(doc('windows-1252','Café'),'latin1')),['Café','x']);
 assert.deepEqual(await names(thai(doc('windows-874')),undefined),['ชาเขียว','x']);
});
test('a byte order mark, a chosen encoding and UTF-8 are used as before',async()=>{
 const le=text=>Buffer.concat([Buffer.from([255,254]),Buffer.from(text,'utf16le')]);
 assert.deepEqual(await names(le(doc('windows-874'))),['ชาเขียว','x']);assert.deepEqual(await names(Buffer.from('\ufeff'+doc('windows-874'))),['ชาเขียว','x']);
 for(const name of ['UTF-8','utf8','UTF-16','utf-16le'])assert.deepEqual(await names(Buffer.from(doc(name))),['ชาเขียว','x'],name+' in a file of single bytes');
 assert.deepEqual(await names(thai(doc('ISO-8859-1')),'windows-874'),['ชาเขียว','x']);assert.deepEqual(await names(Buffer.from(doc('UTF-8').replace(/^.*\n/,''))),['ชาเขียว','x']);
 assert.deepEqual(await names(Buffer.from(doc('UTF-16'),'utf16le')),['ชาเขียว','x'],'UTF-16 without a mark');
});
test('an unknown encoding is named, and bytes that do not fit are told',async()=>{
 await assert.rejects(names(Buffer.from(doc('x-klingon-7'))),/x-klingon-7/);await assert.rejects(names(thai(doc('UTF-8'))),/UTF-8/i);await assert.rejects(names(Uint8Array.from([...Buffer.from(doc('windows-874','@')).map(b=>b===64?0xdb:b)])),/windows-874/);
});
test('character references become characters in texts and attributes',()=>{
 const row=api.xmlTables('<r><i a="&#3594;&#x0E32;&#34;&#39;&#60;"><v>&#3594;&#x0E0A;&#x0e0a; &#38; &#60;b&#62; &#128512;</v></i><i a=""><v/></i></r>')[0].rows[0];
 assert.equal(row['@a'],'ชา"\'<');assert.equal(row.v,'ชชช & <b> \u{1F600}');
});
test('CDATA, comments and an escaped ampersand keep the letters of a reference',()=>{
 const rows=api.xmlTables('<r><!-- &#3594; --><i><v><![CDATA[&#3594; & <x>]]></v></i><i><v>&amp;#3594; &#38;#3594; &#38;lt;</v></i><i><v>&#0; &#xD800; &#x110000;</v></i></r>')[0].rows;
 assert.equal(rows[0].v,'&#3594; & <x>');assert.equal(rows[1].v,'&#3594; &#3594; &lt;');assert.equal(rows[2].v,'  &#x110000;','no such characters: as before');
});
test('DTD and entities stay refused',()=>{
 for(const text of ['<!DOCTYPE r [<!ENTITY a "&#3594;">]><r><i>&a;</i></r>','<!DOCTYPE r><r/>'])assert.throws(()=>api.xmlTables(text),/DTD/);
 assert.equal(api.xmlTables('<r><i><v>&#60;!DOCTYPE</v></i></r>')[0].rows[0]['i.v'],'<!DOCTYPE');
});
test('UTF-8 Thai labelled as legacy XML and alternate Thai encoding names remain readable',async()=>{
 for(const name of ['windows-874','TIS-620','ISO-8859-1','cp874','TIS620','x-windows-874','ANSI','UTF_8']){
   assert.deepEqual(await names(Buffer.from(doc(name))),['ชาเขียว','x'],name);
 }
 for(const name of ['cp874','TIS620','x-windows-874'])assert.deepEqual(await names(thai(doc(name))),['ชาเขียว','x'],name);
});
