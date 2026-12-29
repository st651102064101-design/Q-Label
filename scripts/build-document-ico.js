'use strict';

// The .qlabel file icon is the design that the user chose (v0.1458). Its pictures are never drawn again:
// this script only copies the approved icon to the two names that older Windows registrations may still use.
const fs = require('node:fs');
const path = require('node:path');
const { DOCUMENT_ICON_FILE } = require('../lib/application-brand');

const build = path.join(__dirname, '..', 'build');
for (const name of ['qlabel-project.ico', 'qlabel-document.ico']) {
  fs.copyFileSync(path.join(build, DOCUMENT_ICON_FILE), path.join(build, name));
  console.log(`Copied ${DOCUMENT_ICON_FILE} to ${name}`);
}
