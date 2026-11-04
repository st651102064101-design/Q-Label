'use strict';

const fs = require('node:fs');
const path = require('node:path');
const pngToIco = require('png-to-ico');

const root = path.join(__dirname, '..', 'build');
const sizes = [16, 32, 48, 256];
const out = path.join(root, 'qlabel-file-v1490.ico');

pngToIco(sizes.map((size) => path.join(root, `doc-${size}.png`)))
  .then((buffer) => {
    fs.writeFileSync(out, buffer);
    fs.copyFileSync(out, path.join(root, 'qlabel-project.ico'));
    fs.copyFileSync(out, path.join(root, 'qlabel-document.ico'));
    console.log(`Wrote ${out} (${buffer.length} bytes, images=${sizes.length})`);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
