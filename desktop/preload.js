'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('rezkaDesktop', {
  getPathForFile: file => webUtils.getPathForFile(file),
  analyzeAudio: async path => { const response = await ipcRenderer.invoke('audio:analyze', path); if (response.error) throw new Error(response.error); return response.result; },
  onAnalysisProgress: callback => ipcRenderer.on('audio:progress', (_event, seconds) => callback(seconds))
});
