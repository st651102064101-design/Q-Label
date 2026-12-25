'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const initSqlJs=require('sql.js');
const {readSqlite}=require('../lib/database/sqlite-reader');
const {applyWal}=require('../lib/database/sqlite-wal');
const {createProviderRegistry}=require('../lib/database/provider-registry');
const api=require('../lib/database-import');
let SQL;
async function engine(){if(!SQL)SQL=await initSqlJs({wasmBinary:fs.readFileSync(path.join(path.dirname(require.resolve('sql.js')),'sql-wasm.wasm'))});return SQL;}
async function database(sql){const E=await engine(),db=new E.Database();db.run(sql);const bytes=new Uint8Array(db.export());db.close();return bytes;}
// Independent implementation of the WAL checksum from the SQLite file format spec.
function walChecksum(bytes,start,end,s0,s1){const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);for(let i=start;i<end;i+=8){s0=(s0+v.getUint32(i,true)+s1)>>>0;s1=(s1+v.getUint32(i+4,true)+s0)>>>0;}return [s0,s1];}
function buildWal(base,next,{salt1=0x11111111,salt2=0x22222222,corruptLast=false}={}){
  const pageSize=(base[16]<<8|base[17])||65536,pages=next.length/pageSize,frames=[];
  for(let n=1;n<=pages;n++){const a=base.subarray((n-1)*pageSize,n*pageSize),b=next.subarray((n-1)*pageSize,n*pageSize);if(a.length!==pageSize||Buffer.compare(Buffer.from(a),Buffer.from(b)))frames.push(n);}
  const out=Buffer.alloc(32+frames.length*(24+pageSize)),view=new DataView(out.buffer,out.byteOffset,out.byteLength);
  view.setUint32(0,0x377f0682);view.setUint32(4,3007000);view.setUint32(8,pageSize);view.setUint32(12,0);view.setUint32(16,salt1);view.setUint32(20,salt2);
  let [c0,c1]=walChecksum(out,0,24,0,0);view.setUint32(24,c0);view.setUint32(28,c1);
  frames.forEach((n,index)=>{
    const at=32+index*(24+pageSize);
    view.setUint32(at,n);view.setUint32(at+4,index===frames.length-1?pages:0);view.setUint32(at+8,salt1);view.setUint32(at+12,salt2);
    Buffer.from(next.subarray((n-1)*pageSize,n*pageSize)).copy(out,at+24);
    [c0,c1]=walChecksum(out,at,at+8,c0,c1);[c0,c1]=walChecksum(out,at+24,at+24+pageSize,c0,c1);
    view.setUint32(at+16,corruptLast&&index===frames.length-1?c0^1:c0);view.setUint32(at+20,c1);
  });
  return new Uint8Array(out);
}
const baseSql="CREATE TABLE Products(sku TEXT,name TEXT);INSERT INTO Products VALUES('0001','Tea');";
const nextSql=baseSql+"INSERT INTO Products VALUES('0002','Coffee');";
test('WAL frames that are not checkpointed yet are replayed onto the main file',async()=>{
  const base=await database(baseSql),next=await database(nextSql),wal=buildWal(base,next);
  assert.deepEqual((await readSqlite(base))[0].rows.map(r=>r.sku),['0001']);
  assert.deepEqual((await readSqlite(base,wal))[0].rows.map(r=>r.sku),['0001','0002']);
});
test('an invalid WAL checksum is ignored instead of corrupting the read',async()=>{
  const base=await database(baseSql),next=await database(nextSql),wal=buildWal(base,next,{corruptLast:true});
  assert.equal(applyWal(base,wal).frames,0);
  assert.deepEqual((await readSqlite(base,wal))[0].rows.map(r=>r.sku),['0001']);
});
test('the provider registry opens, previews and refreshes a SQLite file together with its -wal file',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qlabel-sqlite-')),file=path.join(dir,'data.sqlite');
  try{
    const base=await database(baseSql),next=await database(nextSql);
    fs.writeFileSync(file,base);fs.writeFileSync(file+'-wal',buildWal(base,next));
    const resource=await createProviderRegistry().open('sqlite',{filePath:file},{metadataOnly:true});
    const schema=await resource.schema();assert.equal(schema[0].name,'Products');
    const refreshed=await resource.refresh({selection:{name:'Products'}});
    assert.ok(JSON.stringify(refreshed).includes('0002'),'refresh includes the uncheckpointed row');
    await resource.dispose();
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('a larger SQLite file (about 18 MB) is read including rows after 10,000',async()=>{
  const E=await engine(),db=new E.Database();db.run('CREATE TABLE Big(id INTEGER,payload TEXT)');
  const pad='x'.repeat(2000);db.run('BEGIN');const stmt=db.prepare('INSERT INTO Big VALUES(?,?)');for(let i=0;i<9000;i++)stmt.run([i,pad+i]);stmt.free();db.run('COMMIT');
  const bytes=new Uint8Array(db.export());db.close();
  const tables=await api.importFile('sqlite',bytes);assert.equal(tables[0].rows.length,9000);
  db.close?.();
  const E2=await engine(),over=new E2.Database();over.run('CREATE TABLE T(id INTEGER)');over.run('BEGIN');const s2=over.prepare('INSERT INTO T VALUES(?)');for(let i=0;i<10001;i++)s2.run([i]);s2.free();over.run('COMMIT');
  const [big]=await api.importFile('sqlite',new Uint8Array(over.export()));assert.equal(big.rows.length,10001);assert.equal(String(big.rows.at(-1).id),'10000');
});
