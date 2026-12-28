import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { createFileDriver } from './files.js';
import { resolvePaths } from './paths.js';

const paths = resolvePaths({
  env: process.env,
  appData: app.getPath('appData'),
  documents: app.getPath('documents'),
  execPath: process.execPath,
});
// Programs started from here (the browser, for a web link) must not inherit
// this: an installed MyTable started from one would take it for its own.
for (const name of Object.keys(process.env)) if (name.startsWith('PORTABLE_EXECUTABLE_')) delete process.env[name];

if (paths.portable) requireWritable(paths.profile);
app.setPath('userData', paths.profile);
if (paths.session) app.setPath('sessionData', paths.session);

// Saving elsewhere would leave the user looking for their worlds later, so a
// read-only place is reported instead.
function requireWritable(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, '.probe');
    fs.writeFileSync(probe, '');
    fs.rmSync(probe);
  } catch {
    dialog.showErrorBox('MyTable Portable', `Esta versão guarda os mundos ao lado do próprio arquivo, mas não é possível gravar em:\n\n${path.dirname(path.dirname(dir))}\n\nMova o MyTable para outra pasta ou para um pen drive sem proteção contra gravação.`);
    app.exit(1);
    process.exit(1);
  }
}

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

// No picker, no permission grant, created on first write. Same on-disk layout
// as the browser build's connected folder (see CLAUDE.md).
const baseDir = paths.data;
logToFile('baseDir =', baseDir);
const files = createFileDriver(baseDir);

const CLOSE_TIMEOUT_MS = 10000;

function createWindow() {
  const preloadPath = path.join(__dirname, 'preload.cjs');
  logToFile('preload path =', preloadPath, 'exists =', fs.existsSync(preloadPath));

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    // Packaged, the window takes the icon of the .exe.
    ...(!app.isPackaged && { icon: path.join(__dirname, '../build/icon.ico') }),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  saveBeforeClosing(win);

  // Never open app-controlled content in a second window; web links go to the
  // user's browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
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
  // development (see `npm run dev:portable`); otherwise load the built app.
  const devServerUrl = process.env.MYTABLE_DEV_SERVER_URL;
  if (devServerUrl) {
    win.loadURL(devServerUrl);
  } else {
    win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  }
}

// The renderer saves a moment after each edit; closing right away would drop
// the last ones. Hold the window until it confirms everything is on disk.
function saveBeforeClosing(win) {
  let state = 'open'; // → 'saving' → 'done'

  win.on('close', (event) => {
    if (state === 'done' || win.webContents.isCrashed()) return;
    event.preventDefault();
    if (state === 'saving') return;
    state = 'saving';

    const finish = (saved) => {
      clearTimeout(timer);
      ipcMain.removeListener('mytable:ready-to-close', onReply);
      if (win.isDestroyed()) return;
      if (!saved) {
        logToFile('close: pending changes could not be saved');
        const choice = dialog.showMessageBoxSync(win, {
          type: 'warning',
          title: 'MyTable Portable',
          message: 'Não foi possível salvar as últimas alterações.',
          detail: `Verifique se há espaço em disco e se a pasta de dados está acessível:\n${baseDir}`,
          buttons: ['Voltar ao MyTable', 'Fechar sem salvar'],
          defaultId: 0,
          cancelId: 0,
        });
        if (choice === 0) { state = 'open'; return; }
      }
      state = 'done';
      win.close();
    };
    const onReply = (reply, ok) => { if (reply.sender === win.webContents) finish(ok); };
    const timer = setTimeout(() => finish(false), CLOSE_TIMEOUT_MS);
    ipcMain.on('mytable:ready-to-close', onReply);
    win.webContents.send('mytable:before-close');
  });
}

const FILE_OPS = new Set(['readText', 'readBytes', 'write', 'list', 'remove']);
ipcMain.handle('mytable:files', async (_event, op, ...args) => {
  if (!FILE_OPS.has(op)) throw new Error(`Operação desconhecida: ${op}`);
  try {
    return await files[op](...args);
  } catch (err) {
    logToFile(op, args[0], 'FAILED', err);
    throw err;
  }
});

// Two instances on the same data folder would overwrite each other's changes —
// focus the first one instead.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
