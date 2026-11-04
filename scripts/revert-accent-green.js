'use strict';

const fs = require('node:fs');
const path = require('node:path');

const reps = [
  ['#4F46E5', '#16A34A'],
  ['#4f46e5', '#16a34a'],
  ['#4338CA', '#15803D'],
  ['#4338ca', '#15803d'],
  ['#3730A3', '#166534'],
  ['#3730a3', '#166534'],
  ['#6366F1', '#22C55E'],
  ['#6366f1', '#22c55e'],
  ['#EEF2FF', '#E8F8EC'],
  ['#eef2ff', '#e8f8ec'],
  ['#312E81', '#14532D'],
  ['#312e81', '#14532d'],
  ['rgba(79,70,229', 'rgba(22,163,74'],
  ['#4f46e533', '#16a34a33'],
  ['id="indigoMark"', 'id="greenMark"'],
  ['url(#indigoMark)', 'url(#greenMark)'],
];

function walk(dir, acc = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory() && ent.name !== 'node_modules') walk(p, acc);
    else if (/\.(js|css|html|svg)$/.test(ent.name)) acc.push(p);
  }
  return acc;
}

const root = path.join(__dirname, '..');
let count = 0;
for (const sub of ['gui', 'build', 'test']) {
  const base = path.join(root, sub);
  if (!fs.existsSync(base)) continue;
  for (const file of walk(base)) {
    let text = fs.readFileSync(file, 'utf8');
    const original = text;
    for (const [from, to] of reps) text = text.split(from).join(to);
    if (text !== original) {
      fs.writeFileSync(file, text);
      count += 1;
    }
  }
}
console.log(`Updated ${count} files`);
