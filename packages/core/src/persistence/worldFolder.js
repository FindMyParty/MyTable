import {
  ENTITY_KEYS, IMAGE_SPECS, FILE_REF_PREFIX,
  emptyEntities, entitiesOfWorld, extFromMime, extFromName, mimeFromName,
} from '../schema.js';
import { bytesToDataUrl, dataUrlToBytes } from '../assets/dataUrl.js';

// ---------------------------------------------------------------------------
// The on-disk world layout, in one place:
//
//   meta.json                        → { activeWorldId, activeTab }
//   worlds/<worldId>/world.json      → world record
//   worlds/<worldId>/entities.json   → { regions, locations, players, … }
//   worlds/<worldId>/images/         → maps and portraits as real files
//   worlds/<worldId>/attachments/    → note attachments as real files
//
// Binary fields hold `file:<name>` in the JSON and are swapped for whatever
// the app keeps in memory by a codec. Used by the Electron data folder, the
// browser's connected folder and the exported .zip — each only supplies a
// driver (all paths relative, '/'-separated):
//   readText(path), readBytes(path)  → null when the file does not exist
//   write(path, string | Uint8Array)
//   list(path)                       → [{ name, isDirectory }], [] if missing
//   remove(path)                       recursive, ok if missing
// ---------------------------------------------------------------------------

// Codec for apps that keep files in memory as base64 data URLs.
export const dataUrlCodec = {
  isStored: (value) => value.startsWith('data:'),
  mimeOf: (value) => /^data:([^;,]*)/.exec(value)?.[1] || 'application/octet-stream',
  toBytes: async (value) => dataUrlToBytes(value)?.bytes ?? null,
  fromBytes: async (bytes, mime) => bytesToDataUrl(bytes, mime),
};

const json = (data) => JSON.stringify(data, null, 2);

async function readJson(driver, path) {
  const text = await driver.readText(path);
  if (text == null) throw new Error(`Arquivo não encontrado: ${path}`);
  return JSON.parse(text);
}

// Applies `fn(value, { sub, base, ext, mime, kind })` to every binary field,
// returning copies. The single description of where a world's files live.
export async function mapFiles(world, entities, fn) {
  const mapImage = (item, field, base) => (
    item[field] ? fn(item[field], { sub: 'images', base, kind: field === 'portrait' ? 'portrait' : 'map' }) : item[field]
  );

  const worldCopy = { ...world };
  if (world.mapImage) worldCopy.mapImage = await mapImage(world, 'mapImage', 'world');

  const copy = { ...entities };
  for (const { arrayKey, field, prefix } of IMAGE_SPECS) {
    copy[arrayKey] = await Promise.all((entities[arrayKey] || []).map(async (item) => (
      item[field] ? { ...item, [field]: await mapImage(item, field, `${prefix}-${item.id}`) } : item
    )));
  }
  copy.notes = await Promise.all((entities.notes || []).map(async (note) => {
    if (!note.attachments?.length) return note;
    const attachments = await Promise.all(note.attachments.map(async (att) => (att.dataUrl
      ? {
        ...att,
        dataUrl: await fn(att.dataUrl, {
          sub: 'attachments', base: `${note.id}-${att.id}`, ext: extFromName(att.name), mime: att.mime, kind: 'attachment',
        }),
      }
      : att)));
    return { ...note, attachments };
  }));
  return { world: worldCopy, entities: copy };
}

// `written` (Map path → value) remembers what each file already holds, so an
// unrelated save doesn't rewrite multi-MB images.
export async function writeWorld(driver, dir, world, entities, { codec = dataUrlCodec, written = new Map() } = {}) {
  const expected = { images: new Set(), attachments: new Set() };
  const prefix = dir ? `${dir}/` : '';

  const out = await mapFiles(world, entities, async (value, { sub, base, ext }) => {
    if (value.startsWith(FILE_REF_PREFIX)) {
      expected[sub].add(value.slice(FILE_REF_PREFIX.length));
      return value;
    }
    if (!codec.isStored(value)) return value;
    const extension = ext || extFromMime(codec.mimeOf(value));
    const name = extension ? `${base}.${extension}` : base;
    const path = `${prefix}${sub}/${name}`;
    if (written.get(path) !== value) {
      const bytes = await codec.toBytes(value);
      if (!bytes) return value;
      await driver.write(path, bytes);
      written.set(path, value);
    }
    expected[sub].add(name);
    return FILE_REF_PREFIX + name;
  });

  await driver.write(`${prefix}world.json`, json(out.world));
  await driver.write(`${prefix}entities.json`, json(out.entities));

  // Last, once nothing on disk points at them anymore.
  for (const sub of ['images', 'attachments']) {
    for (const { name, isDirectory } of await driver.list(`${prefix}${sub}`)) {
      if (isDirectory || expected[sub].has(name)) continue;
      const path = `${prefix}${sub}/${name}`;
      await driver.remove(path);
      written.delete(path);
    }
  }
}

export async function readWorld(driver, dir, { codec = dataUrlCodec, written = new Map() } = {}) {
  const prefix = dir ? `${dir}/` : '';
  const rawWorld = await readJson(driver, `${prefix}world.json`);
  const rawEntities = await readJson(driver, `${prefix}entities.json`);

  return mapFiles(rawWorld, { ...emptyEntities(), ...rawEntities }, async (value, { sub, mime, kind }) => {
    if (typeof value !== 'string' || !value.startsWith(FILE_REF_PREFIX)) return value;
    const name = value.slice(FILE_REF_PREFIX.length);
    const path = `${prefix}${sub}/${name}`;
    // null → deleted by hand. Any other failure must propagate: treating an
    // unreadable file as "no image" would erase it on the next save.
    const bytes = await driver.readBytes(path);
    if (!bytes) return '';
    const stored = await codec.fromBytes(bytes, mime || mimeFromName(name), kind);
    written.set(path, stored);
    return stored;
  });
}

// Persistence adapter (see engine.js) for a data folder reachable by `driver`.
export function createFolderAdapter(driver) {
  const written = new Map();

  return {
    async load() {
      written.clear();
      let meta = {};
      try {
        meta = JSON.parse((await driver.readText('meta.json')) || '{}');
      } catch (e) {
        console.error('[MyTable] meta.json is unreadable, using defaults:', e);
      }

      const state = { worlds: [], ...emptyEntities(), activeWorldId: meta.activeWorldId ?? null, activeTab: meta.activeTab || 'map' };
      for (const { name, isDirectory } of await driver.list('worlds')) {
        if (!isDirectory) continue;
        try {
          const { world, entities } = await readWorld(driver, `worlds/${name}`, { written });
          state.worlds.push(world);
          for (const key of ENTITY_KEYS) state[key] = state[key].concat(entities[key]);
        } catch (e) {
          // Left out of memory but untouched on disk.
          console.error(`[MyTable] Failed to read world folder "${name}":`, e);
        }
      }
      return { state };
    },

    async save(changes, state) {
      for (const id of changes.dirtyWorldIds) {
        const world = state.worlds.find((w) => w.id === id);
        await writeWorld(driver, `worlds/${id}`, world, entitiesOfWorld(state, id), { written });
      }
      for (const id of changes.deletedWorldIds) {
        await driver.remove(`worlds/${id}`);
        for (const path of [...written.keys()]) if (path.startsWith(`worlds/${id}/`)) written.delete(path);
      }
      if (changes.settings) await driver.write('meta.json', json(changes.settings));
    },
  };
}
