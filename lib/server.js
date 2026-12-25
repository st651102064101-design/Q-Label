'use strict';

// Integrazioni: print server HTTP e watch-folder.
// Permettono ad altri programmi di stampare tramite Q LABEL (via HTTP o depositando un file JSON).
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { buildLabel } = require('./render');
const { sendNetwork, sendWindowsPrinterByName, sendUSBWindows, sendUSBUnix } = require('./print');

let VERSION = '0.0.0';
try { VERSION = require('../package.json').version; } catch (_) {}

function loadTemplate(dir, file) {
  const base = path.basename(String(file || ''));
  const name = /\.(json|qlabel)$/i.test(base) ? base : base + '.json';
  return require('./database/record-storage').unpackProject(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')));
}

// Connessione: accetta { connection:{...} } oppure scorciatoie printer/ip/usb nel job.
function resolveConnection(job) {
  if (job.connection) return job.connection;
  if (job.printer) return { type: 'printer', printer: job.printer };
  if (job.ip) return { type: 'ip', ip: job.ip, port: job.port };
  if (job.usb) return { type: 'usb', usb: job.usb };
  return null;
}
function sendToConnection(zpl, c) {
  if (!c) return Promise.reject(new Error('No connection specified (printer/ip/usb).'));
  if (c.type === 'ip' || c.ip) return sendNetwork(c.ip, Number(c.port) || 9100, zpl);
  if (c.type === 'printer' || c.printer) return sendWindowsPrinterByName(c.printer, zpl);
  if (c.type === 'usb' || c.usb) return process.platform === 'win32' ? sendUSBWindows(c.usb, zpl) : sendUSBUnix(c.usb, zpl);
  return Promise.reject(new Error('Invalid connection.'));
}

// Crea la funzione che carica un template: usa un resolver personalizzato (GUI, con template utente)
// oppure legge dalla cartella indicata.
function makeLoader(opts) {
  if (opts && typeof opts.resolveTemplate === 'function') return opts.resolveTemplate;
  return (file) => loadTemplate(opts.templatesDir, file);
}

// Esegue un job di stampa. job = { template|file, data, rows, copies, connection|printer|ip|usb, darkness, speed, enabledIndices, multiField, multiItems }
// loadTpl(file) -> oggetto template.
// One request cannot ask for more labels than this, so a typo or a hostile job cannot exhaust memory.
const MAX_LABELS_PER_JOB = 100000;

// Converts a label of the old format that has a field in a barcode from "Choose a barcode", for this job only (print server and command line).
// Such a label prints nothing for a field that the job leaves out: a value saved with the design would be old data that nobody sent.
function adoptForJob(template) {
  if (!require('../gui/source-model').adoptSources(template)) return false;
  template.values = {};
  for (const source of [...Object.values(template.data_sources || {}), ...Object.values(template.sourceDefinitions).map((definition) => definition.config?.source)]) if (source?.type === 'entry') delete source.value;
  return true;
}

async function printJob(loadTpl, job, options = {}) {
  if (!job || (!job.template && !job.file)) throw new Error('Missing "template".');
  if ((Number(job.copies) || 1) > MAX_LABELS_PER_JOB) throw new Error(`Too many copies (max ${MAX_LABELS_PER_JOB}).`);
  const template = loadTpl(job.template || job.file);
  // A label that is only converted here for its barcode keeps the rules of the job schema: rows overrides multiItems, an empty list of rows counts as none.
  if(adoptForJob(template))job={...job,...(Array.isArray(job.rows)&&job.rows.length?{multiField:undefined,multiItems:undefined}:{rows:undefined})};
  if(template.dataSourceSchemaVersion===1){
    const connection=resolveConnection(job),settings=typeof options.settings==='function'?options.settings():options.settings||{};
    const prepared=await require('./source-host-job').execute({...job,file:job.file||job.template,template,connection},{...options,settings,send:options.send||((bytes,c)=>sendToConnection(bytes,c))});
    return{ok:true,count:prepared.count};
  }
  const mult = Number(job.copies) || 1;
  const base = job.data || {};
  let dataList = [];
  const add = (item) => {
    if (dataList.length >= MAX_LABELS_PER_JOB) throw new Error(`Too many labels in one job (max ${MAX_LABELS_PER_JOB}).`);
    dataList.push(item);
  };
  if (Array.isArray(job.rows) && job.rows.length) {
    for (const row of job.rows) for (let i = 0; i < mult; i++) add({ ...base, ...row });
  } else if (job.multiField && Array.isArray(job.multiItems) && job.multiItems.length) {
    for (const it of job.multiItems) { const q = (Number(it.qty) || 0) * mult; for (let i = 0; i < q; i++) add({ ...base, [job.multiField]: it.value }); }
  } else {
    for (let i = 0; i < mult; i++) add({ ...base });
  }
  if (!dataList.length) throw new Error('Nothing to print.');
  const opts = {};
  if (Array.isArray(job.enabledIndices)) opts.enabledIndices = job.enabledIndices;
  if (job.darkness != null && job.darkness !== '') opts.darkness = job.darkness;
  if (job.speed != null && job.speed !== '') opts.speed = job.speed;
  const zpl = buildLabel(template, dataList, opts);
  await sendToConnection(zpl, resolveConnection(job));
  return { ok: true, count: dataList.length };
}

// ---------------- HTTP print server ----------------
const isLoopbackName = (name) => {
  const value = String(name || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return value === 'localhost' || value === '::1' || /^127(?:\.\d{1,3}){3}$/.test(value);
};
// Host header without its port: "127.0.0.1:9110", "[::1]:9110", "localhost".
const hostHeaderName = (value) => {
  const text = String(value || '').trim();
  const bracket = /^\[([^\]]+)\]/.exec(text);
  return bracket ? bracket[1] : text.replace(/:\d+$/, '');
};
const sameSecret = (given, expected) => {
  const a = Buffer.from(String(given || '')), b = Buffer.from(String(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

function startServer(opts = {}) {
  const { port = 9110, host = '127.0.0.1', token, defaults } = opts;
  // Web pages may call the server from the origins the operator listed (--allow-origin), or from any page that
  // sends the token: a hostile page does not know the token, so it still gets 401 below.
  const allowOrigins = new Set((opts.allowOrigins || []).map((origin) => String(origin).trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean));
  // Other computers can reach a server that is not on 127.0.0.1, so it must not print without a token.
  if (!isLoopbackName(host) && !token) throw new Error(`Refusing to listen on ${host} without a token. Add --token, or use --host 127.0.0.1.`);
  const loadTpl = makeLoader(opts);
  const listNames = opts.listTemplateNames || (() => {
    try { return fs.readdirSync(opts.templatesDir).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', '')); }
    catch (_) { return []; }
  });
  const srv = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    const allowedOrigin = !!origin && (allowOrigins.has(String(origin).toLowerCase()) || !!token);
    const send = (code, obj) => {
      const headers = { 'Content-Type': 'application/json; charset=utf-8' };
      if (allowedOrigin) {
        Object.assign(headers, {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Api-Key',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          Vary: 'Origin',
        });
      }
      res.writeHead(code, headers);
      res.end(JSON.stringify(obj));
    };
    // Any web page the user opens can send requests to 127.0.0.1, even without CORS. Browsers add Origin to them,
    // so a request from an origin that was not allowed is refused before it can print.
    if (origin && !allowedOrigin) return send(403, { ok: false, error: 'Origin not allowed. Web pages need the print server token (or the CLI option --allow-origin).' });
    // DNS rebinding: a web site whose name resolves to 127.0.0.1 still sends its own name as Host.
    if (isLoopbackName(host) && req.headers.host && !isLoopbackName(hostHeaderName(req.headers.host))) return send(403, { ok: false, error: 'Host not allowed' });
    // A web page that got this far is allowed; its preflight carries no token, so it is answered before the token check.
    if (req.method === 'OPTIONS') return send(200, { ok: true });
    if (token) {
      const auth = String(req.headers['authorization'] || '');
      const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
      if (!sameSecret(bearer, token) && !sameSecret(req.headers['x-api-key'], token)) return send(401, { ok: false, error: 'Unauthorized' });
    }
    const url = req.url.split('?')[0];
    if (req.method === 'GET' && url === '/health') return send(200, { ok: true, name: 'Q LABEL', version: VERSION });
    if (req.method === 'GET' && url === '/templates') {
      try { return send(200, { ok: true, templates: await listNames() }); }
      catch (e) { return send(500, { ok: false, error: e.message }); }
    }
    if (req.method === 'POST' && url === '/print') {
      let body = '';
      req.on('data', (d) => { body += d; if (body.length > 4e6) req.destroy(); });
      req.on('end', async () => {
        try {
          const job = Object.assign({}, defaults, JSON.parse(body || '{}'));
          const r = await printJob(loadTpl, job, opts);
          send(200, r);
        } catch (e) { send(400, { ok: false, error: e.message }); }
      });
      return;
    }
    send(404, { ok: false, error: 'Not found' });
  });
  srv.listen(port, host);
  return srv;
}

// ---------------- Watch folder ----------------
function startWatch(opts = {}) {
  const { dir, defaults, log = console.log } = opts;
  const loadTpl = makeLoader(opts);
  fs.mkdirSync(dir, { recursive: true });
  const printedDir = path.join(dir, 'printed');
  const errorsDir = path.join(dir, 'errors');
  fs.mkdirSync(printedDir, { recursive: true });
  fs.mkdirSync(errorsDir, { recursive: true });
  const seen = new Set();

  async function processFile(f) {
    if (!f.endsWith('.json')) return;
    const full = path.join(dir, f);
    if (seen.has(full)) return;
    seen.add(full);
    setTimeout(() => seen.delete(full), 5000);
    try {
      const job = Object.assign({}, defaults, JSON.parse(fs.readFileSync(full, 'utf8')));
      const r = await printJob(loadTpl, job, opts);
      fs.renameSync(full, path.join(printedDir, Date.now() + '_' + f));
      log(`[watch] stampato ${f}: ${r.count} etichette`);
    } catch (e) {
      try {
        fs.renameSync(full, path.join(errorsDir, Date.now() + '_' + f));
        fs.writeFileSync(path.join(errorsDir, Date.now() + '_' + f + '.error.txt'), String(e.message));
      } catch (_) {}
      log(`[watch] ERRORE su ${f}: ${e.message}`);
    }
  }

  // File già presenti all'avvio
  try { fs.readdirSync(dir).forEach((f) => { if (fs.statSync(path.join(dir, f)).isFile()) processFile(f); }); } catch (_) {}
  // Nuovi file
  const watcher = fs.watch(dir, (evt, f) => { if (f) setTimeout(() => { try { if (fs.existsSync(path.join(dir, f))) processFile(f); } catch (_) {} }, 300); });
  return watcher;
}

module.exports = { printJob, adoptForJob, startServer, startWatch };
