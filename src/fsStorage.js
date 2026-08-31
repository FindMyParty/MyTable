// ---------------------------------------------------------------------------
// File System Access API storage backend
//
// Lets the user connect a real folder on disk (picked once via the native
// directory picker) where every world is persisted as its own subfolder:
//
//   <connected folder>/
//     meta.json                        → { activeWorldId, activeTab }
//     worlds/<worldId>/world.json      → world record
//     worlds/<worldId>/entities.json   → { regions, locations, players, … }
//     worlds/<worldId>/images/         → real map/portrait image files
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

export const ENTITY_KEYS = [
  'regions', 'locations', 'players', 'npcs',
  'encounters', 'notes', 'loreSections', 'loreEntries',
];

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

async function writeJson(dirHandle, name, data) {
  const fileHandle = await dirHandle.getFileHandle(name, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(data, null, 2));
  await writable.close();
}

async function readJson(dirHandle, name) {
  const fileHandle = await dirHandle.getFileHandle(name);
  const file = await fileHandle.getFile();
  return JSON.parse(await file.text());
}

// ---------------------------------------------------------------------------
// Image extraction — map/portrait fields hold base64 data URLs in memory
// (the rest of the app renders them directly as <img src>). When persisting
// to a connected folder we pull the bytes out into real image files under
// worlds/<id>/images/ — so a token or map is an actual file you can open,
// replace, or drop a new one in by hand — and leave only a lightweight
// `file:<name>` reference in the JSON. Reading resolves that reference back
// into a data URL so the rest of the app never has to know the difference.
// The localStorage fallback never goes through this — it keeps images
// inline as base64, since it can't write separate files.
// ---------------------------------------------------------------------------
const FILE_REF_PREFIX = 'file:';

// { entity array key → { field holding the image, filename prefix } }
const IMAGE_SPECS = [
  { arrayKey: 'regions', field: 'mapImage', prefix: 'region' },
  { arrayKey: 'locations', field: 'mapImage', prefix: 'location' },
  { arrayKey: 'npcs', field: 'portrait', prefix: 'npc' },
  { arrayKey: 'players', field: 'portrait', prefix: 'player' },
];

function extFromMime(mime) {
  const sub = (mime.split('/')[1] || 'img').split('+')[0];
  return sub === 'jpeg' ? 'jpg' : sub;
}

function dataUrlToBytes(dataUrl) {
  const match = /^data:([^;]+);base64,([\s\S]*)$/.exec(dataUrl);
  if (!match) return null;
  const [, mime, b64] = match;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { mime, bytes };
}

function mimeFromDataUrl(dataUrl) {
  const match = /^data:([^;]+);base64,/.exec(dataUrl);
  return match ? match[1] : '';
}

function extFromName(name) {
  const match = /\.([a-zA-Z0-9]+)$/.exec(name || '');
  return match ? match[1].toLowerCase() : '';
}

function bytesToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// Remembers the last base64 value written for each (world, entity) image
// field, so unrelated saves elsewhere in the same world don't keep
// re-encoding and rewriting multi-MB image files that haven't changed.
const writtenImageCache = new Map();

// Core file write shared by image fields and note attachments — writes
// `value` (a data URL) as `filename` inside `dir`, caching by `cacheKey` so
// unrelated saves don't keep re-encoding/rewriting unchanged binary data.
async function writeDataUrlFile(dir, cacheKey, filename, value) {
  if (!value) return '';
  if (!value.startsWith('data:')) return value; // already a file reference

  const cached = writtenImageCache.get(cacheKey);
  if (cached && cached.value === value) return cached.ref;

  const parsed = dataUrlToBytes(value);
  if (!parsed) return value; // not a data URL we understand — leave untouched

  const fileHandle = await dir.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(parsed.bytes);
  await writable.close();

  const ref = `${FILE_REF_PREFIX}${filename}`;
  writtenImageCache.set(cacheKey, { value, ref });
  return ref;
}

async function writeImageField(imagesDir, cacheKey, filenameBase, value) {
  if (!value || !value.startsWith('data:')) return value || '';
  const filename = `${filenameBase}.${extFromMime(mimeFromDataUrl(value))}`;
  return writeDataUrlFile(imagesDir, cacheKey, filename, value);
}

async function readImageField(imagesDir, cacheKey, ref) {
  if (!ref || !ref.startsWith(FILE_REF_PREFIX)) return ref || '';
  const filename = ref.slice(FILE_REF_PREFIX.length);
  try {
    const fileHandle = await imagesDir.getFileHandle(filename);
    const file = await fileHandle.getFile();
    const dataUrl = await bytesToDataUrl(file);
    writtenImageCache.set(cacheKey, { value: dataUrl, ref });
    return dataUrl;
  } catch {
    return ''; // referenced image file missing (e.g. deleted by hand)
  }
}

// Replaces every image field in `world`/`entities` with a `file:` reference,
// writing the actual bytes into `imagesDir`. Returns copies — the in-memory
// zustand state (always base64) is left untouched.
async function extractWorldImages(imagesDir, world, entities) {
  const expectedFiles = new Set();

  const worldCopy = { ...world };
  if (world.mapImage) {
    const ref = await writeImageField(imagesDir, `${world.id}:world`, 'world', world.mapImage);
    worldCopy.mapImage = ref;
    if (ref.startsWith(FILE_REF_PREFIX)) expectedFiles.add(ref.slice(FILE_REF_PREFIX.length));
  }

  const entitiesCopy = { ...entities };
  for (const { arrayKey, field, prefix } of IMAGE_SPECS) {
    entitiesCopy[arrayKey] = await Promise.all((entities[arrayKey] || []).map(async (item) => {
      if (!item[field]) return item;
      const ref = await writeImageField(imagesDir, `${world.id}:${prefix}:${item.id}`, `${prefix}-${item.id}`, item[field]);
      if (ref.startsWith(FILE_REF_PREFIX)) expectedFiles.add(ref.slice(FILE_REF_PREFIX.length));
      return { ...item, [field]: ref };
    }));
  }

  return { worldCopy, entitiesCopy, expectedFiles };
}

// Removes image files nobody references anymore (entity deleted, image
// replaced with a different format, …) so the folder doesn't accumulate
// orphans every time something is deleted.
async function pruneOrphanedImages(imagesDir, expectedFiles) {
  for await (const [name, handle] of imagesDir.entries()) {
    if (handle.kind === 'file' && !expectedFiles.has(name)) {
      try { await imagesDir.removeEntry(name); } catch { /* ignore */ }
    }
  }
}

// Resolves every `file:` image reference in `world`/`entities` back into a
// base64 data URL, in place — mirrors extractWorldImages in reverse.
async function resolveWorldImages(imagesDir, world, entities) {
  if (world.mapImage) {
    world.mapImage = await readImageField(imagesDir, `${world.id}:world`, world.mapImage);
  }
  for (const { arrayKey, field, prefix } of IMAGE_SPECS) {
    entities[arrayKey] = await Promise.all((entities[arrayKey] || []).map(async (item) => {
      if (!item[field]) return item;
      return { ...item, [field]: await readImageField(imagesDir, `${world.id}:${prefix}:${item.id}`, item[field]) };
    }));
  }
}

// ---------------------------------------------------------------------------
// Note attachments — each note can hold a list of arbitrary files (images or
// otherwise), held as base64 data URLs in memory just like portraits/maps.
// Persisted the same way: extracted into worlds/<id>/attachments/ as real
// files with a `file:<name>` reference left in the JSON.
// ---------------------------------------------------------------------------
async function extractNoteAttachments(attachmentsDir, notes, worldId) {
  const expectedFiles = new Set();
  const notesCopy = await Promise.all((notes || []).map(async (note) => {
    if (!note.attachments?.length) return note;
    const attachments = await Promise.all(note.attachments.map(async (att) => {
      if (!att.dataUrl) return att;
      if (!att.dataUrl.startsWith('data:')) {
        if (att.dataUrl.startsWith(FILE_REF_PREFIX)) expectedFiles.add(att.dataUrl.slice(FILE_REF_PREFIX.length));
        return att;
      }
      const cacheKey = `${worldId}:note-att:${note.id}:${att.id}`;
      const ext = extFromName(att.name) || extFromMime(mimeFromDataUrl(att.dataUrl));
      const filename = `${note.id}-${att.id}${ext ? `.${ext}` : ''}`;
      const ref = await writeDataUrlFile(attachmentsDir, cacheKey, filename, att.dataUrl);
      if (ref.startsWith(FILE_REF_PREFIX)) expectedFiles.add(ref.slice(FILE_REF_PREFIX.length));
      return { ...att, dataUrl: ref };
    }));
    return { ...note, attachments };
  }));
  return { notesCopy, expectedFiles };
}

async function resolveNoteAttachments(attachmentsDir, notes, worldId) {
  for (const note of (notes || [])) {
    if (!note.attachments?.length) continue;
    note.attachments = await Promise.all(note.attachments.map(async (att) => {
      if (!att.dataUrl) return att;
      const cacheKey = `${worldId}:note-att:${note.id}:${att.id}`;
      return { ...att, dataUrl: await readImageField(attachmentsDir, cacheKey, att.dataUrl) };
    }));
  }
}

// Reads one world's {world.json, entities.json}, resolving its images/
// subfolder (if any) back into base64 data URLs for in-memory use.
async function readWorldFolder(folderHandle) {
  const world = await readJson(folderHandle, 'world.json');
  const entities = await readJson(folderHandle, 'entities.json');

  let imagesDir = null;
  try {
    imagesDir = await folderHandle.getDirectoryHandle('images');
  } catch {
    // No images/ subfolder — nothing to resolve.
  }
  if (imagesDir) {
    await resolveWorldImages(imagesDir, world, entities);
  }

  let attachmentsDir = null;
  try {
    attachmentsDir = await folderHandle.getDirectoryHandle('attachments');
  } catch {
    // No attachments/ subfolder — nothing to resolve.
  }
  if (attachmentsDir) {
    await resolveNoteAttachments(attachmentsDir, entities.notes, world.id);
  }

  return { world, entities };
}

// Reassembles the same `{ state, version }` shape zustand's persist middleware
// expects, by reading every world subfolder in the connected directory.
export async function readAllFromFs(dirHandle) {
  let meta = { activeWorldId: null, activeTab: 'map' };
  try {
    meta = await readJson(dirHandle, 'meta.json');
  } catch {
    // No meta.json yet (freshly connected empty folder) — use defaults.
  }

  const worlds = [];
  const allEntities = Object.fromEntries(ENTITY_KEYS.map((k) => [k, []]));

  let worldsDir;
  try {
    worldsDir = await dirHandle.getDirectoryHandle('worlds');
  } catch {
    return { state: { worlds, activeWorldId: meta.activeWorldId, activeTab: meta.activeTab, ...allEntities }, version: 1 };
  }

  for await (const [name, handle] of worldsDir.entries()) {
    if (handle.kind !== 'directory') continue;
    try {
      const { world, entities } = await readWorldFolder(handle);
      worlds.push(world);
      for (const key of ENTITY_KEYS) {
        if (Array.isArray(entities[key])) {
          allEntities[key] = [...allEntities[key], ...entities[key]];
        }
      }
    } catch (e) {
      console.error(`[MyTable] Failed to read world folder "${name}":`, e);
    }
  }

  return {
    state: { worlds, activeWorldId: meta.activeWorldId, activeTab: meta.activeTab, ...allEntities },
    version: 1,
  };
}

export async function writeAllToFs(dirHandle, state) {
  const { worlds = [], activeWorldId, activeTab } = state;
  await writeJson(dirHandle, 'meta.json', { activeWorldId, activeTab });

  const worldsDir = await dirHandle.getDirectoryHandle('worlds', { create: true });
  for (const world of worlds) {
    const worldDir = await worldsDir.getDirectoryHandle(world.id, { create: true });
    const imagesDir = await worldDir.getDirectoryHandle('images', { create: true });

    const entities = Object.fromEntries(
      ENTITY_KEYS.map((k) => [k, (state[k] || []).filter((e) => e.worldId === world.id)])
    );

    const { worldCopy, entitiesCopy, expectedFiles } = await extractWorldImages(imagesDir, world, entities);

    const attachmentsDir = await worldDir.getDirectoryHandle('attachments', { create: true });
    const { notesCopy, expectedFiles: expectedAttachments } = await extractNoteAttachments(attachmentsDir, entitiesCopy.notes, world.id);
    entitiesCopy.notes = notesCopy;

    await pruneOrphanedImages(imagesDir, expectedFiles);
    await pruneOrphanedImages(attachmentsDir, expectedAttachments);

    await writeJson(worldDir, 'world.json', worldCopy);
    await writeJson(worldDir, 'entities.json', entitiesCopy);
  }
}

export async function deleteWorldFromFs(dirHandle, worldId) {
  try {
    const worldsDir = await dirHandle.getDirectoryHandle('worlds');
    await worldsDir.removeEntry(worldId, { recursive: true });
  } catch (e) {
    console.error('[MyTable] Failed to delete world folder from disk:', e);
  }
}

// Reads a `{world.json, entities.json, images/}` set from an arbitrary
// folder the user picked (e.g. a copy of a `worlds/<id>` folder shared by
// someone else), resolving its images back into base64 for in-memory use.
export async function readWorldFolderFiles(folderHandle) {
  return readWorldFolder(folderHandle);
}
