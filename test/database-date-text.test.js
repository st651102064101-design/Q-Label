'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const ExcelJS = require('exceljs/dist/exceljs.min.js');
const { databaseDateText } = require('../lib/database-date-text');
const { importFile } = require('../lib/database-import');

test('database dates become plain dates, with the time only when there is one', () => {
  assert.equal(databaseDateText(new Date(Date.UTC(2026, 0, 2))), '2026-01-02');
  assert.equal(databaseDateText(new Date(Date.UTC(2026, 11, 31, 13, 5, 9))), '2026-12-31 13:05:09');
  assert.equal(databaseDateText(new Date(Date.UTC(1899, 11, 30, 13, 45, 9))), '1899-12-30 13:45:09'); // Excel wants the day; Access leaves it out by itself
  assert.equal(databaseDateText(new Date('invalid')), ''); assert.equal(databaseDateText('2026-01-02'), '');
});

test('an Excel date cell is imported as a date, not as a JavaScript Date string, whatever the time zone of the PC', async () => {
  const book = new ExcelJS.Workbook(), sheet = book.addWorksheet('S');
  sheet.addRow(['name', 'when', 'calc']); sheet.addRow(['A', new Date(Date.UTC(2026, 0, 2)), { formula: 'A1', result: new Date(Date.UTC(2026, 5, 7, 8, 30)) }]);
  sheet.getCell('C2').numFmt = 'yyyy-mm-dd hh:mm'; // a time that the format hides is not printed: see database-excel-stored.test.js
  const [table] = await importFile('excel', Buffer.from(await book.xlsx.writeBuffer()));
  assert.deepEqual(table.rows[0], { name: 'A', when: '2026-01-02', calc: '2026-06-07 08:30:00' });
});
