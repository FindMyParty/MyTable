const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { createStorageBackend } = require('./storage');

// GUI apps on Windows have no console attached, so uncaught errors are
// otherwise invisible to the user — mirror them to a plain text file next
// to the app's user data so they can be inspected without DevTools.
const logFile = path.join(app.getPath('userData'), 'debug.log');
function logToFile(...args) {
  const line = `[${new Date().toISOString()}] ${args.map((a) => (a instanceof Error ? a.stack : String(a))).join(' ')}\n`;
  try { fs.appendFileSync(logFile, line); } catch { /* best effort */ }
}
process.on('uncaughtException', (err) => logToFile('uncaughtException', err));
process.on('unhandledRejection', (err) => logToFile('unhandledRejection', err));

// Fixed data folder — no picker, no permission grant, created on first
// write. Same on-disk layout as the browser build's connected folder, so
// "copy the folder" still works as a backup story (see CLAUDE.md).
const baseDir = path.join(app.getPath('documents'), 'MyTable');
logToFile('baseDir =', baseDir);
const storage = createStorageBackend(baseDir);

function createWindow() {
  const preloadPath = path.join(__dirname, 'preload.js');
  logToFile('preload path =', preloadPath, 'exists =', fs.existsSync(preloadPath));

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.webContents.on('preload-error', (_event, preloadPathArg, error) => {
    logToFile('PRELOAD ERROR', preloadPathArg, error);
  });
  win.webContents.on('did-fail-load', (_event, code, description) => {
    logToFile('did-fail-load', code, description);
  });
  win.webContents.on('did-finish-load', () => {
    logToFile('did-finish-load');
  });
  win.webContents.on('console-message', (_event, level, message) => {
    logToFile('renderer console', level, message);
  });

  // Set MYTABLE_DEV_SERVER_URL to point at the Vite dev server for local
  // development (see `npm run electron:dev`); otherwise load the built app.
  const devServerUrl = process.env.MYTABLE_DEV_SERVER_URL;
  if (devServerUrl) {
    win.loadURL(devServerUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

ipcMain.handle('mytable:storage:readAll', async () => {
  try {
    const result = await storage.readAll();
    logToFile('readAll ok, worlds =', result.state.worlds.length);
    return result;
  } catch (err) {
    logToFile('readAll FAILED', err);
    throw err;
  }
});
ipcMain.handle('mytable:storage:writeAll', async (_event, state) => {
  try {
    await storage.writeAll(state);
    logToFile('writeAll ok, worlds =', (state.worlds || []).length);
  } catch (err) {
    logToFile('writeAll FAILED', err);
    throw err;
  }
});
ipcMain.handle('mytable:storage:deleteWorld', async (_event, worldId) => {
  try {
    await storage.deleteWorld(worldId);
    logToFile('deleteWorld ok', worldId);
  } catch (err) {
    logToFile('deleteWorld FAILED', err);
    throw err;
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
