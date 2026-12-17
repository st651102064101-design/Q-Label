'use strict';
// The CLI print server (node cli.js serve / watch) must not let a web page or a crafted job run commands or print.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { startServer, printJob } = require('../lib/server');
const { checkWindowsUsbTarget, checkUnixUsbDevice, sendUSBWindows } = require('../lib/print');

const TEMPLATES_DIR = path.join(__dirname, '..', 'templates');

function listen(options = {}) {
  return new Promise((resolve, reject) => {
    const server = startServer({ port: 0, host: '127.0.0.1', templatesDir: TEMPLATES_DIR, ...options });
    server.once('listening', () => resolve(server));
    server.once('error', reject);
  });
}

function request(server, { method = 'GET', path: target = '/health', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: server.address().port, path: target, method, headers, agent: false }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

const close = (server) => new Promise((resolve) => server.close(resolve));

test('a USB port or share name that could start another command is refused before cmd.exe runs', async () => {
  for (const bad of ['NUL&echo,x', 'LPT1|calc', 'USB001>out.txt', '%COMSPEC%', 'USB001!x!', 'a"b', '/y', '-x', 'USB001,LPT2', 'x;y', 'a=b', '*', 'USB001\nx', '', ' '.repeat(3)]) {
    assert.throws(() => checkWindowsUsbTarget(bad), /Invalid USB port/, JSON.stringify(bad));
  }
  for (const good of ['USB001', 'LPT1', 'LPT1:', 'COM3', '\\\\PC\\ZDesigner ZD410', '\\\\localhost\\Zebra (ZPL)', '\\\\PC\\เครื่องพิมพ์']) {
    assert.equal(checkWindowsUsbTarget(good), good);
  }
  if (process.platform === 'win32') await assert.rejects(sendUSBWindows('NUL&echo,INJECTED', Buffer.from('^XA^XZ')), /Invalid USB port/);
  assert.equal(checkUnixUsbDevice('/dev/usb/lp0'), '/dev/usb/lp0');
  for (const bad of ['/etc/passwd', '/dev/../etc/passwd', 'lp0', '/dev/usb/lp0;rm']) assert.throws(() => checkUnixUsbDevice(bad), /Invalid USB device/, bad);
});

test('a web page cannot print through the local print server, even with a plain-text request that skips CORS', async () => {
  const server = await listen();
  try {
    const evil = { Origin: 'https://evil.example' };
    const job = JSON.stringify({ template: 'product-51x25', usb: 'NUL&echo,INJECTED' });
    const post = await request(server, { method: 'POST', path: '/print', headers: { ...evil, 'Content-Type': 'text/plain' }, body: job });
    assert.equal(post.status, 403);
    assert.match(post.body, /Origin not allowed/);
    assert.equal(post.headers['access-control-allow-origin'], undefined, 'no CORS header for an unknown page');
    assert.equal((await request(server, { method: 'OPTIONS', path: '/print', headers: evil })).status, 403, 'preflight fails');
    assert.equal((await request(server, { path: '/templates', headers: evil })).status, 403, 'a page cannot list templates');
    const rebound = await request(server, { path: '/templates', headers: { Host: 'evil.example:9110' } });
    assert.equal(rebound.status, 403, 'DNS rebinding: a foreign Host name is refused');
    const local = await request(server);
    assert.equal(local.status, 200, 'a local program without Origin still works');
    assert.equal(local.headers['access-control-allow-origin'], undefined);
    const crafted = await request(server, { method: 'POST', path: '/print', headers: { 'Content-Type': 'application/json' }, body: job });
    assert.equal(crafted.status, 400, 'a local job with a crafted USB port fails before cmd.exe');
    assert.match(crafted.body, /Invalid USB port|solo su Windows/);
  } finally {
    await close(server);
  }
});

test('origins listed with --allow-origin get CORS for themselves only', async () => {
  const server = await listen({ allowOrigins: ['https://App.example/'] });
  try {
    const allowed = await request(server, { headers: { Origin: 'https://app.example' } });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers['access-control-allow-origin'], 'https://app.example');
    assert.equal((await request(server, { method: 'OPTIONS', path: '/print', headers: { Origin: 'https://app.example' } })).status, 200);
    assert.equal((await request(server, { headers: { Origin: 'https://other.example' } })).status, 403);
  } finally {
    await close(server);
  }
});

test('a token is checked, and a server reachable from other computers needs one', async () => {
  assert.throws(() => startServer({ port: 0, host: '0.0.0.0', templatesDir: TEMPLATES_DIR }), /without a token/);
  const server = await listen({ token: 's3cret' });
  try {
    assert.equal((await request(server)).status, 401);
    assert.equal((await request(server, { headers: { 'X-Api-Key': 'wrong!' } })).status, 401);
    assert.equal((await request(server, { headers: { Authorization: 'Bearer s3cret' } })).status, 200);
    assert.equal((await request(server, { headers: { 'X-Api-Key': 's3cret' } })).status, 200);
    // The desktop app has a token box but no origin list: a web page that sends the token may call it.
    const page = { Origin: 'https://intranet.example' };
    const preflight = await request(server, { method: 'OPTIONS', path: '/print', headers: page });
    assert.equal(preflight.status, 200, 'the browser preflight carries no token');
    assert.equal(preflight.headers['access-control-allow-origin'], 'https://intranet.example');
    assert.match(preflight.headers['access-control-allow-headers'], /Authorization/);
    const noToken = await request(server, { method: 'POST', path: '/print', headers: { ...page, 'Content-Type': 'text/plain' }, body: '{"template":"product-51x25","usb":"NUL&echo,x"}' });
    assert.equal(noToken.status, 401, 'a page without the token cannot print');
    const withToken = await request(server, { headers: { ...page, Authorization: 'Bearer s3cret' } });
    assert.equal(withToken.status, 200);
    assert.equal(withToken.headers['access-control-allow-origin'], 'https://intranet.example');
  } finally {
    await close(server);
  }
});

test('one job cannot ask for an unlimited number of labels', async () => {
  const template = () => ({ width_mm: 50, height_mm: 30, elements: [] });
  await assert.rejects(printJob(template, { template: 'x', copies: 1e9 }), /Too many copies/);
  await assert.rejects(printJob(template, { template: 'x', multiField: 'sku', multiItems: [{ value: 'A', qty: 1e9 }] }), /Too many labels/);
});
