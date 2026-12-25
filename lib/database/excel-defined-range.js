'use strict';
// ACE omits formula-based workbook names from GetSchema. Recognize a small
// grammar of rectangular references only. Never run a formula, follow a link,
// or guess a sheet for a name that cannot be resolved.
const X = require('xlsx');
const {DatabaseProviderError} = require('./provider-error');
const fail = code => { throw new DatabaseProviderError(code); };
const column = name => X.utils.decode_col(name.toUpperCase());
const inGrid = ({r,c}) => r >= 0 && r < 1048576 && c >= 0 && c < 16384;
const sheetToken = "('(?:[^']|'')+'|[^!\\s,():\\[\\]']+)";
const reference = new RegExp('^' + sheetToken + '!\\$?([A-Z]{1,3})\\$?([1-9]\\d{0,6})$', 'i');
const span = new RegExp('^(?:' + sheetToken + '!)?\\$?([A-Z]{1,3})(?:\\$?([1-9]\\d{0,6}))?:\\$?([A-Z]{1,3})(?:\\$?([1-9]\\d{0,6}))?$', 'i');
const sheetName = text => text.replace(/^'(.*)'$/s,'$1').replaceAll("''","'");
function interval(text, name) {
  const range = span.exec(text.trim());
  if (!range || (range[1] && sheetName(range[1]).toLowerCase() !== name.toLowerCase())) return;
  const start = {r:Number(range[3] || 1)-1, c:column(range[2])};
  const end = {r:Number(range[5] || 1048576)-1, c:column(range[4])};
  if (!inGrid(start) || !inGrid(end) || start.c !== end.c || start.r > end.r) return;
  return {c:start.c,first:start.r,last:end.r};
}
function height(text,name) {
  if (/^\d{1,7}$/.test(text)) return {fixed:Number(text)};
  const m = /^(COUNT|COUNTA)\s*\((.*)\)\s*(?:([+-])\s*(\d{1,7}))?$/i.exec(text);
  if (!m) return;
  const from = interval(m[2],name);
  if (!from) return;
  return {...from, numeric:m[1].toUpperCase()==='COUNT', add:(m[3]==='-'?-1:1)*Number(m[4]||0)};
}
function parseRange(book,ref) {
  if (typeof ref !== 'string' || ref.length > 2048 || /[\[\]]/.test(ref)) return;
  const expression = ref.trim().replace(/^=/,'');
  const offset = /^OFFSET\((.+?),\s*(-?\d{1,7}),\s*(-?\d{1,7}),\s*(.+),\s*(\d{1,5})\s*\)$/i.exec(expression);
  const index = !offset && /^(.+?):INDEX\((.+?),\s*(.+)\)$/i.exec(expression);
  if (!offset && !index) return;
  const cell = reference.exec((offset || index)[1].trim());
  if (!cell) return;
  const name = book.SheetNames.find(n=>n.toLowerCase() === sheetName(cell[1]).toLowerCase());
  if (!name) return;
  const count = height((offset ? offset[4] : index[3]).trim(),name);
  if (!count) return;
  const s = {r:Number(cell[3])-1,c:column(cell[2])};
  let last, end;
  if (offset) {
    s.r += Number(offset[2]); s.c += Number(offset[3]);
    last = s.c + Number(offset[5]) - 1;
  } else {
    end = interval(index[2], name);
    if (!end) return;
    last = end.c;
  }
  if (!inGrid(s) || last < s.c || last >= 16384) return;
  return {name,s,last,end,count};
}
function ranges(book,existing) {
  const used = new Set(existing.map(item => item.name.toLowerCase()));
  const list = [];
  for (const named of book.Workbook?.Names || []) {
    if (!named.Name || named.Sheet != null || named.Hidden || /^_xlnm\./i.test(named.Name)) continue;
    const key = named.Name.toLowerCase();
    if (used.has(key)) continue;
    const spec = parseRange(book,named.Ref);
    if (!spec) continue;
    used.add(key);
    list.push({name:named.Name,spec});
  }
  return list;
}
function bounds(book,spec) {
  const {name,s,last,end,count} = spec;
  const sheet = book.Sheets[name];
  if (!sheet || !sheet['!ref']) fail('INCOMPLETE_SNAPSHOT');
  let n = count.fixed;
  if (n == null) {
    const col = X.utils.encode_col(count.c);
    const stop = Math.min(X.utils.decode_range(sheet['!ref']).e.r,count.last);
    n = count.add;
    for(let i=count.first;i<=stop;i++){
      const cell = sheet[col+(i+1)];
      if (cell?.v != null && (!count.numeric || cell.t==='n')) n++;
    }
  }
  const e = {r:(end ? end.first : s.r)+n-1,c:last};
  if (n<1 || e.r<s.r || !inGrid(e) || (end && e.r>end.last)) fail('INCOMPLETE_SNAPSHOT');
  return {sheet,range:{s,e}};
}
const text = cell => {
  if (cell?.v == null) return '';
  if (cell.t==='b') return cell.v?'True':'False';
  return cell.t==='n' || cell.t==='e' ? X.utils.format_cell(cell) : String(cell.v);
};
// Only for refreshing labels that explicitly linked an old partial view.
// Keep their saved names and row boundaries stable.
function batches(book,names,budget=30*1024*1024) {
  const result=[];
  for(const name of names){
    const sheet=book.Sheets[name];
    if(!sheet?.['!ref']) continue;
    const {s,e}=X.utils.decode_range(sheet['!ref']);
    if(!inGrid(s)||!inGrid(e)||e.r<=s.r||e.c<s.c) continue;
    const letters=Array.from({length:e.c-s.c+1},(_,i)=>X.utils.encode_col(i+s.c));
    const columns=letters.map(col=>text(sheet[col+(s.r+1)]).trim());
    if(columns.some(c=>!c||c.includes('\0'))||new Set(columns).size!==columns.length) continue;
    const fixed=Buffer.byteLength(JSON.stringify(columns));
    const pages=[];
    let start=s.r+1, bytes=fixed;
    function add(last) {
      pages.push({name:name+'$ (rows '+(start-s.r)+'-'+(last-s.r)+')',
        spec:{name,s,last:e.c,count:{fixed:last-s.r+1},skip:start-s.r-1}});
      start=last+1;
      bytes=fixed;
    }
    for(let r=s.r+1;r<=e.r;r++){
      if(r-start>=10000) add(r-1);
      const row=Object.fromEntries(columns.map((key,j)=>[key,text(sheet[letters[j]+(r+1)])]));
      const size=Buffer.byteLength(JSON.stringify(row))+1;
      if(r>start && bytes+size>budget) add(r-1);
      bytes+=size;
    }
    if(pages.length) {
      add(e.r);
      for(const page of pages) result.push(page);
    }
  }
  return result;
}
function materialize(book,spec,operation,limit,budget) {
  const {sheet,range:{s,e}} = bounds(book,spec);
  const letters = Array.from({length:e.c-s.c+1},(_,i)=>X.utils.encode_col(i+s.c));
  const columns = letters.map(col=>text(sheet[col+(s.r+1)]).trim());
  if (columns.some(c=>!c || c.includes('\0')) || new Set(columns).size!==columns.length) fail('DUPLICATE_COLUMNS');
  if (operation==='describe') return {columns};
  const first=s.r+(spec.skip||0);
  const total=e.r-first, preview=operation==='preview';
  const count=preview?Math.min(total,limit):total;
  const rows=[];
  let bytes=Buffer.byteLength(JSON.stringify(columns));
  for(let i=0;i<count;i++){
    const row=Object.fromEntries(columns.map((name,j)=>[name,text(sheet[letters[j]+(first+i+2)])]));
    if (budget!=null) bytes+=Buffer.byteLength(JSON.stringify(row))+1;
    if (bytes>budget) fail('SNAPSHOT_BYTE_LIMIT');
    rows.push(row);
  }
  return {columns,rows,complete:count===total,hasMore:count<total};
}
module.exports={ranges,bounds,materialize,batches};
