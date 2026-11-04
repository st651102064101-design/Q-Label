'use strict';

const fs = require('node:fs');
const path = require('node:path');

const transcript = process.argv[2];
const startLine = Number(process.argv[3] || 6663);
const root = path.join(__dirname, '..');

const targets = new Set([
  path.normalize(path.join(root, 'gui', 'renderer.js')),
  path.normalize(path.join(root, 'gui', 'data-edit-tool.js')),
  path.normalize(path.join(root, 'gui', 'preview.js')),
  path.normalize(path.join(root, 'test', 'data-edit-tool.test.js')),
  path.normalize(path.join(root, 'test', 'preview-text-italic.test.js')),
  path.normalize(path.join(root, 'test', 'canvas-text-selection-dismiss.test.js')),
  path.normalize(path.join(root, 'UNIT_TEST_BASIC.md')),
  path.normalize(path.join(root, 'CHANGELOG.md')),
  path.normalize(path.join(root, 'package.json')),
]);

const lines = fs.readFileSync(transcript, 'utf8').split(/\r?\n/);
const patches = [];

for (let lineNo = 0; lineNo < lines.length; lineNo++) {
  if (lineNo + 1 < startLine) continue;
  const line = lines[lineNo];
  if (!line.trim()) continue;
  let obj;
  try {
    obj = JSON.parse(line);
  } catch {
    continue;
  }
  const content = obj?.message?.content;
  if (!Array.isArray(content)) continue;
  for (const part of content) {
    if (part?.type !== 'tool_use' || part?.name !== 'StrReplace') continue;
    const filePath = path.normalize(part.input?.path || '');
    if (!targets.has(filePath)) continue;
    patches.push({ path: filePath, old_string: part.input.old_string, new_string: part.input.new_string });
  }
}

const byFile = new Map();
for (const p of patches) {
  if (!byFile.has(p.path)) byFile.set(p.path, []);
  byFile.get(p.path).push(p);
}

const report = [];
for (const [filePath, filePatches] of byFile) {
  let text = fs.readFileSync(filePath, 'utf8');
  let applied = 0;
  let skipped = 0;
  for (const p of filePatches.reverse()) {
    if (!text.includes(p.new_string)) {
      skipped++;
      continue;
    }
    text = text.replace(p.new_string, p.old_string);
    applied++;
  }
  fs.writeFileSync(filePath, text, 'utf8');
  report.push({ file: path.relative(root, filePath), applied, skipped, total: filePatches.length });
}

console.log(JSON.stringify(report, null, 2));
