// Dependency-free server for the local-only video editor.
const http = require('http');
const fs = require('fs');
const path = require('path');
const assets = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/editor': ['index.html', 'text/html; charset=utf-8'],
  '/editor/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/editor/analysis.js': ['analysis.js', 'text/javascript; charset=utf-8'],
  '/editor/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/editor/style.css': ['style.css', 'text/css; charset=utf-8']
};
http.createServer((req, res) => {
  const asset = assets[new URL(req.url, 'http://localhost').pathname];
  if (!asset) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, 'public/editor', asset[0]), (err, data) => {
    if (err) { res.writeHead(500); return res.end('Server error'); }
    res.writeHead(200, { 'Content-Type': asset[1], 'X-Content-Type-Options': 'nosniff' }); res.end(data);
  });
}).listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Video editor is ready'));
