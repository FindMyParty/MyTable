// ---------------------------------------------------------------------------
// Node-side persistence backend for the Electron build.
//
// Mirrors the on-disk layout that ../src/fsStorage.js writes via the browser
// File System Access API (meta.json, worlds/<id>/{world,entities}.json,
// worlds/<id>/images/, worlds/<id>/attachments/) but using Node's fs/promises
// instead — so the same "copy the folder to back it up" story from
// CLAUDE.md holds for the desktop build too. Runs entirely in the main
// process; the renderer only ever talks to it through the IPC handlers
// wired up in main.js.
// ---------------------------------------------------------------------------

const fs = require('fs/promises');
const path = require('path');

const ENTITY_KEYS = [
  'regions', 'locations', 'players', 'npcs',
  'encounters', 'notes', 'loreSections', 'loreEntries',
];

const IMAGE_SPECS = [
  { arrayKey: 'regions', field: 'mapImage', prefix: 'region' },
  { arrayKey: 'locations', field: 'mapImage', prefix: 'location' },
  { arrayKey: 'npcs', field: 'portrait', prefix: 'npc' },
  { arrayKey: 'players', field: 'portrait', prefix: 'player' },
];

const FILE_REF_PREFIX = 'file:';

function extFromMime(mime) {
  const sub = (mime.split('/')[1] || 'img').split('+')[0];
  return sub === 'jpeg' ? 'jpg' : sub;
}

function extFromName(name) {
  const match = /\.([a-zA-Z0-9]+)$/.exec(name || '');
  return match ? match[1].toLowerCase() : '';
}

function mimeFromDataUrl(dataUrl) {
  const match = /^data:([^;]+);base64,/.exec(dataUrl);
  return match ? match[1] : '';
}

function dataUrlToBuffer(dataUrl) {
  const match = /^data:([^;]+);base64,([\s\S]*)$/.exec(dataUrl);
  if (!match) return null;
  return { mime: match[1], buffer: Buffer.from(match[2], 'base64') };
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function pathExists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

async function writeJson(dir, name, data) {
  await fs.writeFile(path.join(dir, name), JSON.stringify(data, null, 2), 'utf-8');
}

async function readJson(dir, name) {
  return JSON.parse(await fs.readFile(path.join(dir, name), 'utf-8'));
}

async function writeDataUrlFile(dir, filename, value) {
  if (!value) return '';
  if (!value.startsWith('data:')) return value; // already a file reference
  const parsed = dataUrlToBuffer(value);
  if (!parsed) return value;
  await ensureDir(dir);
  await fs.writeFile(path.join(dir, filename), parsed.buffer);
  return `${FILE_REF_PREFIX}${filename}`;
}

async function writeImageField(imagesDir, filenameBase, value) {
  if (!value || !value.startsWith('data:')) return value || '';
  const filename = `${filenameBase}.${extFromMime(mimeFromDataUrl(value))}`;
  return writeDataUrlFile(imagesDir, filename, value);
}

async function readImageField(imagesDir, ref) {
  if (!ref || !ref.startsWith(FILE_REF_PREFIX)) return ref || '';
  const filename = ref.slice(FILE_REF_PREFIX.length);
  try {
    const buffer = await fs.readFile(path.join(imagesDir, filename));
    const ext = extFromName(filename);
    const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
    return `data:${mime};base64,${buffer.toString('base64')}`;
  } catch {
    return ''; // referenced file missing (e.g. deleted by hand)
  }
}

async function extractWorldImages(imagesDir, world, entities) {
  const expectedFiles = new Set();

  const worldCopy = { ...world };
  if (world.mapImage) {
    const ref = await writeImageField(imagesDir, 'world', world.mapImage);
    worldCopy.mapImage = ref;
    if (ref.startsWith(FILE_REF_PREFIX)) expectedFiles.add(ref.slice(FILE_REF_PREFIX.length));
  }

  const entitiesCopy = { ...entities };
  for (const { arrayKey, field, prefix } of IMAGE_SPECS) {
    entitiesCopy[arrayKey] = await Promise.all((entities[arrayKey] || []).map(async (item) => {
      if (!item[field]) return item;
      const ref = await writeImageField(imagesDir, `${prefix}-${item.id}`, item[field]);
      if (ref.startsWith(FILE_REF_PREFIX)) expectedFiles.add(ref.slice(FILE_REF_PREFIX.length));
      return { ...item, [field]: ref };
    }));
  }

  return { worldCopy, entitiesCopy, expectedFiles };
}

async function pruneOrphanedImages(dir, expectedFiles) {
  let names;
  try { names = await fs.readdir(dir); } catch { return; }
  for (const name of names) {
    if (!expectedFiles.has(name)) {
      try { await fs.unlink(path.join(dir, name)); } catch { /* ignore */ }
    }
  }
}

async function resolveWorldImages(imagesDir, world, entities) {
  if (world.mapImage) {
    world.mapImage = await readImageField(imagesDir, world.mapImage);
  }
  for (const { arrayKey, field } of IMAGE_SPECS) {
    entities[arrayKey] = await Promise.all((entities[arrayKey] || []).map(async (item) => {
      if (!item[field]) return item;
      return { ...item, [field]: await readImageField(imagesDir, item[field]) };
    }));
  }
}

async function extractNoteAttachments(attachmentsDir, notes) {
  const expectedFiles = new Set();
  const notesCopy = await Promise.all((notes || []).map(async (note) => {
    if (!note.attachments?.length) return note;
    const attachments = await Promise.all(note.attachments.map(async (att) => {
      if (!att.dataUrl) return att;
      if (!att.dataUrl.startsWith('data:')) {
        if (att.dataUrl.startsWith(FILE_REF_PREFIX)) expectedFiles.add(att.dataUrl.slice(FILE_REF_PREFIX.length));
        return att;
      }
      const ext = extFromName(att.name) || extFromMime(mimeFromDataUrl(att.dataUrl));
      const filename = `${note.id}-${att.id}${ext ? `.${ext}` : ''}`;
      const ref = await writeDataUrlFile(attachmentsDir, filename, att.dataUrl);
      if (ref.startsWith(FILE_REF_PREFIX)) expectedFiles.add(ref.slice(FILE_REF_PREFIX.length));
      return { ...att, dataUrl: ref };
    }));
    return { ...note, attachments };
  }));
  return { notesCopy, expectedFiles };
}

async function resolveNoteAttachments(attachmentsDir, notes) {
  for (const note of (notes || [])) {
    if (!note.attachments?.length) continue;
    note.attachments = await Promise.all(note.attachments.map(async (att) => {
      if (!att.dataUrl) return att;
      return { ...att, dataUrl: await readImageField(attachmentsDir, att.dataUrl) };
    }));
  }
}

async function readWorldFolder(worldDir) {
  const world = await readJson(worldDir, 'world.json');
  const entities = await readJson(worldDir, 'entities.json');

  const imagesDir = path.join(worldDir, 'images');
  if (await pathExists(imagesDir)) await resolveWorldImages(imagesDir, world, entities);

  const attachmentsDir = path.join(worldDir, 'attachments');
  if (await pathExists(attachmentsDir)) await resolveNoteAttachments(attachmentsDir, entities.notes);

  return { world, entities };
}

// baseDir is the fixed, always-available data folder (Documents\MyTable) —
// no picker, no permission grant, created on first write if missing.
function createStorageBackend(baseDir) {
  return {
    async readAll() {
      let meta = { activeWorldId: null, activeTab: 'map' };
      try {
        meta = await readJson(baseDir, 'meta.json');
      } catch {
        // No meta.json yet (first run) — use defaults.
      }

      const worlds = [];
      const allEntities = Object.fromEntries(ENTITY_KEYS.map((k) => [k, []]));

      const worldsDir = path.join(baseDir, 'worlds');
      if (await pathExists(worldsDir)) {
        const entries = await fs.readdir(worldsDir, { withFileTypes: true });
        for (const dirent of entries) {
          if (!dirent.isDirectory()) continue;
          try {
            const { world, entities } = await readWorldFolder(path.join(worldsDir, dirent.name));
            worlds.push(world);
            for (const key of ENTITY_KEYS) {
              if (Array.isArray(entities[key])) {
                allEntities[key] = [...allEntities[key], ...entities[key]];
              }
            }
          } catch (e) {
            console.error(`[MyTable] Failed to read world folder "${dirent.name}":`, e);
          }
        }
      }

      return {
        state: { worlds, activeWorldId: meta.activeWorldId, activeTab: meta.activeTab, ...allEntities },
        version: 1,
      };
    },

    async writeAll(state) {
      const { worlds = [], activeWorldId, activeTab } = state;
      await ensureDir(baseDir);
      await writeJson(baseDir, 'meta.json', { activeWorldId, activeTab });

      const worldsDir = path.join(baseDir, 'worlds');
      await ensureDir(worldsDir);

      for (const world of worlds) {
        const worldDir = path.join(worldsDir, world.id);
        const imagesDir = path.join(worldDir, 'images');
        const attachmentsDir = path.join(worldDir, 'attachments');
        await ensureDir(imagesDir);
        await ensureDir(attachmentsDir);

        const entities = Object.fromEntries(
          ENTITY_KEYS.map((k) => [k, (state[k] || []).filter((e) => e.worldId === world.id)])
        );

        const { worldCopy, entitiesCopy, expectedFiles } = await extractWorldImages(imagesDir, world, entities);
        const { notesCopy, expectedFiles: expectedAttachments } = await extractNoteAttachments(attachmentsDir, entitiesCopy.notes);
        entitiesCopy.notes = notesCopy;

        await pruneOrphanedImages(imagesDir, expectedFiles);
        await pruneOrphanedImages(attachmentsDir, expectedAttachments);

        await writeJson(worldDir, 'world.json', worldCopy);
        await writeJson(worldDir, 'entities.json', entitiesCopy);
      }
    },

    async deleteWorld(worldId) {
      try {
        await fs.rm(path.join(baseDir, 'worlds', worldId), { recursive: true, force: true });
      } catch (e) {
        console.error('[MyTable] Failed to delete world folder from disk:', e);
      }
    },
  };
}

module.exports = { createStorageBackend };
