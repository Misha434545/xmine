const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xmine', {
  desktop: true,
  minimize: () => ipcRenderer.invoke('window-minimize'),
  maximize: () => ipcRenderer.invoke('window-maximize'),
  close: () => ipcRenderer.invoke('window-close'),
  isMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  pickZip: () => ipcRenderer.invoke('pick-zip'),
  pickSkin: () => ipcRenderer.invoke('pick-skin'),
  onWindowState: cb => ipcRenderer.on('window-state', (_, state) => cb(state))
});
