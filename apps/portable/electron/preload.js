import { contextBridge, ipcRenderer } from 'electron';

const call = (op) => (...args) => ipcRenderer.invoke('mytable:files', op, ...args);

// Minimal surface exposed to the renderer: file access confined to the data
// folder, and a hook to save before the window closes.
contextBridge.exposeInMainWorld('mytable', {
  isElectron: true,
  files: {
    readText: call('readText'),
    readBytes: call('readBytes'),
    write: call('write'),
    list: call('list'),
    remove: call('remove'),
  },
  // `save` resolves to true when everything is safely on disk.
  onBeforeClose: (save) => {
    ipcRenderer.on('mytable:before-close', async () => {
      let ok = false;
      try { ok = await save(); } catch { /* reported as not saved */ }
      ipcRenderer.send('mytable:ready-to-close', ok);
    });
  },
});
