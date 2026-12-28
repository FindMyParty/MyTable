// ---------------------------------------------------------------------------
// File System Access API storage backend
//
// Lets the user connect a real folder on disk (picked once via the native
// directory picker). What gets written there is defined by core's
// persistence/worldFolder.js.
//
// A `FileSystemDirectoryHandle` isn't JSON-serializable but IS structured-
// cloneable, so the chosen handle is stashed in IndexedDB and reused on every
// later load — the user only ever picks the folder once. Re-granting access
// after a browser restart (when the browser forgets the permission) requires
// a real user click (`requestPermission` needs a user gesture), which is why
// the connect/reconnect functions here are meant to be called directly from
// a click handler, never from an effect on mount.
//
// Only Chromium browsers implement this API — callers must feature-detect
// with `isFsSupported()` and fall back to another storage (e.g. localStorage)
// when it's false.
// ---------------------------------------------------------------------------

const DB_NAME = 'mytable-fs';
const STORE_NAME = 'handles';
const HANDLE_KEY = 'dataDir';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveHandle(handle) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadHandle() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function clearHandle() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function isFsSupported() {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function getPermissionState(handle) {
  if (!handle) return 'prompt';
  return handle.queryPermission({ mode: 'readwrite' });
}

export async function requestPermission(handle) {
  return handle.requestPermission({ mode: 'readwrite' });
}

// Driver for core's persistence/worldFolder.js over a directory handle.
export function createFsaDriver(root) {
  const split = (path) => {
    const parts = path.split('/').filter(Boolean);
    return [parts.slice(0, -1), parts[parts.length - 1]];
  };
  const nullIfMissing = (e) => {
    if (e.name === 'NotFoundError') return null;
    throw e;
  };
  const openDir = async (parts, create = false) => {
    let dir = root;
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create });
    return dir;
  };
  const openFile = async (path) => {
    const [parts, name] = split(path);
    return (await (await openDir(parts)).getFileHandle(name)).getFile();
  };

  return {
    readText: (path) => openFile(path).then((f) => f.text()).catch(nullIfMissing),
    readBytes: (path) => openFile(path)
      .then(async (f) => new Uint8Array(await f.arrayBuffer()))
      .catch(nullIfMissing),
    // createWritable() writes to a temporary file and swaps it in on close().
    write: async (path, data) => {
      const [parts, name] = split(path);
      const handle = await (await openDir(parts, true)).getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    },
    list: async (path) => {
      const dir = await openDir(path.split('/').filter(Boolean)).catch(nullIfMissing);
      const out = [];
      if (dir) for await (const [name, handle] of dir.entries()) out.push({ name, isDirectory: handle.kind === 'directory' });
      return out;
    },
    remove: async (path) => {
      const [parts, name] = split(path);
      const dir = await openDir(parts).catch(nullIfMissing);
      await dir?.removeEntry(name, { recursive: true }).catch(nullIfMissing);
    },
  };
}
