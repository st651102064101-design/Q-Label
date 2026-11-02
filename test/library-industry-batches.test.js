'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const batches=require('../gui/library-industry-batches');

test('industry batches classify measured library files without admitting preview cards',()=>{
 assert.equal(batches.measured['A4A Label.btw'].admitted,'4c4afa8060191968c5d34f06865a029c4f53c25164e14b094e368040be18b783');
 assert.deepEqual(batches.blockers({btw_file_name:'Accessory Box.btw'}),['barcode','text']);
 assert.deepEqual(batches.blockers({btw_file_name:'AIAG_B-3.btw'}),['barcode','text','multi-column']);
 assert.deepEqual(batches.blockers({btw_file_name:'Minimum_Data_EDI.btw'}),['barcode','text','multi-column']);
 assert.deepEqual(batches.blockers({btw_file_name:'No Smoking 4 x 4 - Version 1.btw'}),['other']);
 assert.deepEqual(batches.blockers({btw_file_name:'A4A Label.btw'}),[]);
 const localId='local:c:\\programdata\\seagull\\printstation\\wwwroot\\templates\\military\\mil-std-130\\a4a label.btw';
 const items=[
  {id:'cloud:A4A Label',btw_file_name:'A4A Label.btw',industry:'Defense'},
  {id:localId,relative_path:'C:\\ProgramData\\Seagull\\PrintStation\\wwwroot\\Templates\\Military\\MIL-STD-130\\A4A Label.btw',industry:'Defense'},
  {id:'cloud:Accessory Box',btw_file_name:'Accessory Box.btw',industry:'Retail'},
  {id:'cloud:Unknown',name:'Unknown',industry:'Retail'}
 ];
 const defense=batches.summarize(items.filter(item=>item.industry==='Defense'),item=>item.id===localId?'editable':'preview-only');
 assert.equal(defense.editable,1);
 assert.equal(defense.preview,1);
 assert.equal(defense.admittedName,1);
 assert.equal(defense.barcode,0);
 const retail=batches.summarize(items.filter(item=>item.industry==='Retail'));
 assert.equal(retail.editable,0);
 assert.equal(retail.barcode,1);
 assert.equal(retail.text,1);
 assert.equal(retail.unmeasured,1);
 assert.match(batches.sentence(['Retail'],retail),/Retail batch: 0 editable, 2 preview-only/);
 assert.match(batches.sentence(['Defense'],defense),/stays preview-only until its own file hash matches/);
});
