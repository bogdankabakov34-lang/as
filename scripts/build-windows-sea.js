// Builds a dependency-free single-file Windows launcher from matching Node.js binaries.
// See public/editor/README.md for prerequisites and build commands.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const output = process.argv[2];
if (!output) throw new Error('Pass the directory for generated SEA files');
fs.mkdirSync(output, {recursive:true});
const assets = {};
for (const [url, name, type] of [['/', 'index.html', 'text/html; charset=utf-8'], ['/editor/analysis.js','analysis.js','text/javascript; charset=utf-8'], ['/editor/app.js','app.js','text/javascript; charset=utf-8'], ['/editor/style.css','style.css','text/css; charset=utf-8']]) {
  assets[url] = { type, data: fs.readFileSync(path.join(root,'public/editor',name)).toString('base64') };
}
const launcher = `
'use strict';
const http = require('node:http');
const { spawn } = require('node:child_process');
const assets = ${JSON.stringify(assets)};
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
  const asset = Object.prototype.hasOwnProperty.call(assets, pathname) && assets[pathname];
  if (!asset) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, {'Content-Type':asset.type, 'X-Content-Type-Options':'nosniff'});
  res.end(Buffer.from(asset.data,'base64'));
});
server.on('error', err => { console.error('Could not start REZKA:', err.message); process.exitCode = 1; });
server.listen(39271, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  console.log('REZKA is running at ' + url + '\\nKeep this window open. Press Ctrl+C to stop.');
  const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {detached:true, stdio:'ignore', windowsHide:true});
  child.on('error', () => console.log('Open the address above in your browser.'));
  child.unref();
});
`;
fs.writeFileSync(path.join(output,'launcher.cjs'), launcher);
fs.writeFileSync(path.join(output,'sea-config.json'), JSON.stringify({main:path.join(output,'launcher.cjs'), output:path.join(output,'sea-prep.blob'), disableExperimentalSEAWarning:true, useSnapshot:false, useCodeCache:false}, null, 2));
