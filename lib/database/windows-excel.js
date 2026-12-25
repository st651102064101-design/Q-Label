'use strict';
// ACE infers a single type and a text width from the first few rows. The
// resulting DBNull and 255-character strings are indistinguishable from valid
// values. Use the workbook, but keep the driver's schema, order and types.
const fs = require('node:fs');
const {parentPort, workerData} = require('node:worker_threads');
const XLSX = require('xlsx');
const {DatabaseProviderError} = require('./provider-error');
const sizeOf = value => Buffer.byteLength(JSON.stringify(value));
const incomplete = () => { throw new DatabaseProviderError('INCOMPLETE_SNAPSHOT'); };
const unquote = name => name.replace(/^'(.*)'$/s, '$1').replaceAll("''", "'");
const driverName = name => name.replace(/\./g,'#').replace(/[!\x60]/g,'_');

function selectedRange(book, name) {
  const table = unquote(name);
  if (table.endsWith('$')) {
    const matches = book.SheetNames.filter(s => driverName(s) === table.slice(0,-1));
    if (matches.length !== 1) incomplete();
    const sheet = book.Sheets[matches[0]];
    if (!sheet?.['!ref']) incomplete();
    return {sheet, range:XLSX.utils.decode_range(sheet['!ref'])};
  }
  // Static named ranges use their own origin. In particular, never substitute
  // a whole sheet for an expression, a filter, or a provider-specific object.
  const names = (book.Workbook?.Names || []).filter(n => n.Name === table);
  if (names.length !== 1) return;
  const ref = /^(.*)!(\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+)$/i.exec(names[0].Ref);
  if (!ref) return;
  const sheet = book.Sheets[unquote(ref[1])];
  if (!sheet) return;
  return {sheet, range:XLSX.utils.decode_range(ref[2].replaceAll('$',''))};
}

function originalValue(cell, current) {
  if (cell?.v == null || cell.t === 'e') return current;
  if (cell.t === 's' || cell.t === 'str') return String(cell.v);
  // Keep existing invariant-culture numbers, dates and booleans.
  if (current !== '') return current;
  if (cell.t === 'b') return cell.v ? 'True' : 'False';
  if (cell.t === 'n') {
    if (!cell.z || cell.z === 'General') return String(cell.v);
    return XLSX.utils.format_cell(cell);
  }
  return current;
}

function restoreCells(book, name, table, budget) {
  const {rows, columns, hasMore} = table;
  if (!rows.length) return 0;
  const selected = selectedRange(book, name);
  if (!selected) return budget==null ? 0 : sizeOf(rows);
  const {sheet, range:{s,e}} = selected;
  if (e.c - s.c + 1 !== columns.length) incomplete();
  // With HDR=NO the driver generates F1...Fn and includes the first row.
  const letters = columns.map((_,i) => XLSX.utils.encode_col(s.c+i));
  const generated = columns.every((col,i) => col === 'F' + (i+1));
  const height = e.r - s.r + 1;
  // A header can also literally say F1, F2. During a limited preview,
  // compare it with the first returned record before choosing an offset.
  const noHeader = generated && (hasMore
    ? !columns.every((col,i) => sheet[letters[i] + (s.r+1)]?.v === col && rows[0][col] !== col)
    : rows.length === height);
  const first = s.r + (noHeader ? 0 : 1);
  const last = first + rows.length - 1;
  if (hasMore ? last >= e.r : last !== e.r) incomplete();
  let bytes = 0;
  for (const [offset,row] of rows.entries()) {
    for (const [i,column] of columns.entries()) {
      const cell = sheet[letters[i] + (first + offset + 1)];
      row[column] = originalValue(cell, row[column]);
    }
    if (budget==null) continue;
    bytes += sizeOf(row) + 1;
    if (bytes > budget) throw new DatabaseProviderError('SNAPSHOT_BYTE_LIMIT');
  }
  return bytes;
}

function restoreWorkbook({excel, data, operation, selection, previewLimit, legacyBatchViews}) {
  const name=selection?.name, lookup=excel.lookup;
  const fd = fs.openSync(excel.file,'r');
  let buffer;
  try {
    const verify = () => {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.size !== excel.size || Math.abs(stat.mtimeMs - excel.modified) >= 2) incomplete();
    };
    verify();
    buffer = fs.readFileSync(fd);
    verify();
  } finally { fs.closeSync(fd); }
  const options = {type:'buffer',cellFormula:false,cellHTML:false,cellNF:true,cellText:false,
    sheetStubs:/\.xlsb$/i.test(excel.file)};
  const dynamic = require('./excel-defined-range');
  if (operation==='schema' || lookup) {
    const info = XLSX.read(buffer,options);
    const extra = dynamic.ranges(info,data.filter(entry=>entry.kind==='view'));
    const catalog = data[0]?.catalog || null;
    const allowed = new Set(data.map(entry=>unquote(entry.name)));
    // Only sheets visible to the open database connection may get batch views.
    const names=info.SheetNames.filter(s=>allowed.has(driverName(s)+'$'));
    if (legacyBatchViews && (operation==='schema' || !extra.some(e=>e.name===name))) {
      for (const batch of dynamic.batches(info,names)) extra.push(batch);
    }
    if (operation==='schema') {
      if (data.length+extra.length>10000) throw new DatabaseProviderError('INVALID_SCHEMA');
      // ACE may list the starting cell of an INDEX expression as a table.
      // Use the defined name once, with the computed extent.
      for (const {name} of extra) {
        const partial=data.findIndex(item=>item.name===name);
        const view={name,schema:null,catalog,kind:'view'};
        if (partial<0) data.push(view);
        else data[partial]=view;
      }
      return data;
    }
    const found = extra.find(entry=>entry.name===name);
    if (!found || selection.kind!=='view' || (selection.catalog||null)!==catalog || selection.schema) {
      throw new DatabaseProviderError('INVALID_TABLE_SELECTION');
    }
    const result = dynamic.materialize(info,found.spec,operation,previewLimit);
    return result;
  }
  const tables = Array.isArray(data) ? data : [data];
  const sheets = tables.map(t => unquote(name || t.name));
  // Simple worksheet selections do not require parsing any unrelated tabs.
  if (!Array.isArray(data) && sheets.every(s => s.endsWith('$') && !/[#_]/.test(s))) options.sheets = sheets.map(s=>s.slice(0,-1));
  let book;
  if (data.hasMore && options.sheets) {
    const count = data.rows.length + 2; // header, preview and one extra record
    book = XLSX.read(buffer, {...options,sheetRows:count});
    const ref = book.Sheets[options.sheets[0]]?.['!ref'];
    // A sheet starting below A1 needs enough rows to include its offset.
    if (!ref || XLSX.utils.decode_range(ref).s.r !== 0) book = null;
  }
  book ||= XLSX.read(buffer,options);
  for (const table of tables) restoreCells(book,name || table.name,table);
  if (Array.isArray(data)) {
    for (const entry of dynamic.ranges(book,[])) {
      const existing=data.findIndex(item=>item.name===entry.name);
      if (existing<0 && data.length>=64) throw new DatabaseProviderError('SNAPSHOT_TABLE_LIMIT');
      const {columns,rows}=dynamic.materialize(book,entry.spec,'read');
      const table={name:entry.name,columns,rows};
      if (existing<0) data.push(table);
      else data[existing]=table;
    }
  }
  return data;
}

if (parentPort && workerData?.kind === 'windows-excel') {
  try { parentPort.postMessage({data:restoreWorkbook(workerData)}); }
  catch (error) {
    // File paths, credentials and parser diagnostics never cross the bridge.
    parentPort.postMessage({error:error instanceof DatabaseProviderError ? error.code : 'FILE_FORMAT'});
  }
}
module.exports = {restoreCells};
