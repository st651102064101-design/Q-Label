'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {loadVerifiedNativePackage}=require('../lib/btw-native-package');
const {restoreLegacyLibraryArtwork}=require('../lib/btw-preview');
const SourceModel=require('../gui/source-model');
const resolver=require('../gui/source-resolver');

function savedA4A(){
 const source=fs.readFileSync(path.join(__dirname,'fixtures/native-a4a/A4A Label.btw'));
 const pkg=loadVerifiedNativePackage(source);
 const document={
  name:'A4A Label',
  elements:structuredClone(pkg.elements),
  sourceDefinitions:structuredClone(pkg.sourceDefinitions),
  dataSourceSchemaVersion:pkg.dataSourceSchemaVersion,
  sourceDocumentId:pkg.sourceDocumentId,
  values:structuredClone(pkg.values||{}),
  field_meta:structuredClone(pkg.field_meta||{}),
  width_mm:pkg.width_mm,
  height_mm:pkg.height_mm,
  page:structuredClone(pkg.page),
  bartender_library_template:{
   name:'A4A Label',
   path:'C:/Library/A4A Label.btw',
   artwork_imported:false,
   objects_decomposed:true,
   native_source_sha256:pkg.source.sha256
  }
 };
 return document;
}

test('saved native library document reopens as separate objects and keeps a shared source edit',()=>{
 const document=savedA4A();
 const cageId=document.elements[0].dataSourceRefs[1];
 const barcodeId=document.elements[2].id;
 document.sourceDefinitions[cageId].config.value='EDITED-CAGE';
 SourceModel.validate(document);
 SourceModel.syncCaches(document);
 const saved=JSON.parse(JSON.stringify(document));
 const reopened=restoreLegacyLibraryArtwork(saved,()=>{throw Error('verified native objects must not be replaced by preview artwork');});
 assert.equal(reopened.elements.length,4);
 assert.deepEqual(reopened.elements.map(element=>element.native_object.name),['Text 1','Text 2','Barcode 1','Text 3']);
 assert.equal(reopened.elements[2].barcode_spec.bcid,'datamatrix');
 assert.equal(reopened.elements[2].source_format,'btw-native-object');
 assert.equal(reopened.bartender_library_template.objects_decomposed,true);
 assert.equal(reopened.sourceDefinitions[cageId].config.value,'EDITED-CAGE');
 const evaluated=resolver.evaluateDocument(reopened);
 assert.equal(evaluated.objects[reopened.elements[0].id].text,'MFR EDITED-CAGE');
 assert.match(evaluated.objects[barcodeId].text,/MFREDITED-CAGE/);
});

test('reopening a decomposed library label encodes its Data Matrix from the shared source value',async()=>{
 const src=fs.readFileSync(require.resolve('../gui/renderer'),'utf8');
 const start=src.indexOf('async function encodeLibraryDecomposedBarcodes');
 const end=src.indexOf('\nfunction syncWindowDocumentTitle',start);
 const document=savedA4A();
 const cageId=document.elements[0].dataSourceRefs[1];
 document.sourceDefinitions[cageId].config.value='EDITED-CAGE';
 const calls=[];
 const context={document,window:{SourceResolver:resolver,zebra:{barcodeEncode:async spec=>{calls.push(spec);return {ok:true,bitmap_width:8,bitmap_height:8,bitmap_hex:'ABCD'};}}}};
 await vm.runInNewContext(`${src.slice(start,end)}\nencodeLibraryDecomposedBarcodes(document)`,context);
 assert.equal(calls.length,1);
 assert.equal(calls[0].bcid,'datamatrix');
 assert.match(calls[0].text,/MFREDITED-CAGE/);
 assert.equal(document.elements[2].barcode_bars.bitmap_hex,'ABCD');
 assert.equal(document.elements[2].barcode_spec.bcid,'datamatrix');
 assert.equal(String(document.elements[2].barcode_spec.text||'').includes('EDITED-CAGE'),false);
 assert.equal(document.elements.filter(element=>element.type==='image').length,1);
 const encoded=await require('../lib/barcode-catalog').encode(calls[0]);
 assert.ok(encoded.bitmap_hex);
});
