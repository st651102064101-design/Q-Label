'use strict';
// Replays committed frames of a SQLite write-ahead log (-wal) onto the main database bytes,
// so rows that have not been checkpointed yet are still read. Spec: sqlite.org/fileformat2.html#walformat
const WAL_MAGIC_LE=0x377f0682,WAL_MAGIC_BE=0x377f0683;
function checksum(view,start,end,bigEndian,s0,s1){
  for(let i=start;i<end;i+=8){
    s0=(s0+view.getUint32(i,!bigEndian)+s1)>>>0;
    s1=(s1+view.getUint32(i+4,!bigEndian)+s0)>>>0;
  }
  return [s0,s1];
}
function applyWal(db,wal){
  if(!wal||wal.length<32)return {bytes:db,frames:0};
  const w=new DataView(wal.buffer,wal.byteOffset,wal.byteLength);
  const magic=w.getUint32(0),bigEndian=magic===WAL_MAGIC_BE;
  if(magic!==WAL_MAGIC_LE&&magic!==WAL_MAGIC_BE)return {bytes:db,frames:0};
  const pageSize=w.getUint32(8),salt1=w.getUint32(16),salt2=w.getUint32(20);
  if(pageSize<512||pageSize>65536||(pageSize&(pageSize-1)))return {bytes:db,frames:0};
  let [c0,c1]=checksum(w,0,24,bigEndian,0,0);
  if(c0!==w.getUint32(24)||c1!==w.getUint32(28))return {bytes:db,frames:0};
  const frameSize=24+pageSize,committed=new Map();let pending=new Map(),dbPages=0,frames=0,offset=32;
  while(offset+frameSize<=wal.length){
    if(w.getUint32(offset+8)!==salt1||w.getUint32(offset+12)!==salt2)break;
    [c0,c1]=checksum(w,offset,offset+8,bigEndian,c0,c1);
    [c0,c1]=checksum(w,offset+24,offset+frameSize,bigEndian,c0,c1);
    if(c0!==w.getUint32(offset+16)||c1!==w.getUint32(offset+20))break;
    const pageNo=w.getUint32(offset),commitSize=w.getUint32(offset+4);
    pending.set(pageNo,offset+24);
    if(commitSize){for(const [n,at] of pending)committed.set(n,at);pending=new Map();dbPages=commitSize;frames=committed.size;}
    offset+=frameSize;
  }
  if(!committed.size)return {bytes:db,frames:0};
  const out=new Uint8Array(Math.max(dbPages*pageSize,0));
  out.set(db.subarray(0,Math.min(db.length,out.length)));
  for(const [n,at] of committed){const start=(n-1)*pageSize;if(start+pageSize<=out.length)out.set(wal.subarray(at,at+pageSize),start);}
  if(out.length>=20){out[18]=1;out[19]=1;} // read it as a plain rollback-journal database
  return {bytes:out,frames};
}
module.exports={applyWal};
