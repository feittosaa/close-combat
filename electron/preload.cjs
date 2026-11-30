const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('closeCombat', { quit: () => ipcRenderer.send('quit') });

contextBridge.exposeInMainWorld('downloader', {
  onProgress: callback => ipcRenderer.on('download-progress', (_event, progress) => callback(progress)),
  onError: callback => ipcRenderer.on('download-error', (_event, message) => callback(message)),
  retry: () => ipcRenderer.send('download-retry'),
});
