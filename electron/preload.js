const { contextBridge, ipcRenderer } = require('electron');

// Minimal surface exposed to the renderer: a marker so the app knows it's
// running as a desktop build, plus the storage IPC calls used by
// src/electronStorage.js. Everything else (nodeIntegration) stays off.
contextBridge.exposeInMainWorld('mytable', {
  isElectron: true,
  storage: {
    readAll: () => ipcRenderer.invoke('mytable:storage:readAll'),
    writeAll: (state) => ipcRenderer.invoke('mytable:storage:writeAll', state),
    deleteWorld: (worldId) => ipcRenderer.invoke('mytable:storage:deleteWorld', worldId),
  },
});
