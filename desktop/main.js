'use strict';
const { app, BrowserWindow, protocol, session, ipcMain } = require('electron');
const { measureAudio } = require('./audio-levels');
const fs = require('node:fs/promises');
const path = require('node:path');

// A secure, local-only origin allows IndexedDB and media APIs without an HTTP server.
protocol.registerSchemesAsPrivileged([{ scheme: 'rezka', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
const assets = Object.freeze({
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/editor/analysis.js': ['analysis.js', 'text/javascript; charset=utf-8'],
  '/editor/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/editor/style.css': ['style.css', 'text/css; charset=utf-8']
});

async function start() {
  const root = app.isPackaged ? path.join(process.resourcesPath, 'editor') : path.join(__dirname, '..', 'public', 'editor');
  protocol.handle('rezka', async request => {
    const url = new URL(request.url);
    const asset = url.hostname === 'editor' && Object.prototype.hasOwnProperty.call(assets, url.pathname) && assets[url.pathname];
    if (!asset) return new Response('Not found', { status: 404 });
    try {
      const bytes = await fs.readFile(path.join(root, asset[0]));
      return new Response(bytes, { headers: {
        'Content-Type': asset[1],
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'self'; media-src 'self' blob:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'"
      } });
    } catch { return new Response('Unable to load app', { status: 500 }); }
  });
  const ffmpeg = app.isPackaged ? path.join(process.resourcesPath, 'ffmpeg', 'ffmpeg.exe') : path.join(__dirname, 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe');
  ipcMain.handle('audio:analyze', async (event, input) => {
    if (event.senderFrame.url !== 'rezka://editor/') throw new Error('Недопустимый источник запроса.');
    try { return { result: await measureAudio(ffmpeg, input, seconds => { if (!event.sender.isDestroyed()) event.sender.send('audio:progress', seconds); }) }; } catch (error) { return { error: error.message || 'Ошибка анализа звука.' }; }
  });
  const window = new BrowserWindow({
    title: 'REZKA', width: 1500, height: 900, minWidth: 800, minHeight: 600,
    backgroundColor: '#f6f6f4', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => { if (url !== 'rezka://editor/') event.preventDefault(); });
  // Exports are downloaded with Electron's native save dialog rather than a browser tab.
  session.defaultSession.on('will-download', (_event, item) => { item.setSaveDialogOptions({ title: 'Сохранить видео', defaultPath: path.join(app.getPath('videos'), 'rezka-video.webm'), filters: [{ name: 'Видео WebM', extensions: ['webm'] }] }); });
  if (process.env.REZKA_SMOKE === '1') {
    const timeout = setTimeout(() => app.exit(1), 30000);
    window.webContents.once('did-finish-load', async () => {
      try {
        const ready = await window.webContents.executeJavaScript("typeof RezkaAnalysis === 'object' && typeof RezkaAnalysis.beats === 'function' && typeof window.rezkaDesktop?.getPathForFile === 'function' && typeof window.rezkaDesktop?.analyzeAudio === 'function' && !!document.getElementById('autoMode') && !!document.getElementById('musicFile')");
        clearTimeout(timeout); app.exit(ready ? 0 : 1);
      } catch { clearTimeout(timeout); app.exit(1); }
    });
  }
  await window.loadURL('rezka://editor/');
}
app.whenReady().then(start).catch(error => { console.error(error); app.quit(); });
app.on('window-all-closed', () => app.quit());
