import { FILE_REF_PREFIX, emptyEntities, entitiesOfWorld, ENTITY_KEYS, mimeFromName } from '../schema.js';
import { mapFiles, writeWorld } from '../persistence/worldFolder.js';
import { dataUrlToBytes } from '../assets/dataUrl.js';
import { getAssets, getPersistence } from '../services.js';
import { useStore } from '../store.js';
import { createZipDriver } from './zipDriver.js';
import { sanitizeWorld, withFreshIds } from './normalize.js';

// ---------------------------------------------------------------------------
// Moving worlds between MyTable Portable and MyTable WEB.
//
// Format v2 (.zip) — the same layout as the Portable data folder, so an
// extracted export can also be imported "from folder":
//   one world:   manifest.json, world.json, entities.json, images/, attachments/
//   all worlds:  manifest.json, meta.json, worlds/<id>/…
// Format v1 (0.5.0) had only world.json ({ world, … }) and entities.json, with
// files inline as base64. Both are read; v2 is written.
// ---------------------------------------------------------------------------

const FORMAT_VERSION = 2;
const MAX_ENTRIES = 20000;
const MAX_TOTAL_BYTES = 2 * 1024 ** 3;

const loadZipLib = async () => (await import('jszip')).default;

function slug(name) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mundo';
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ── Export ──────────────────────────────────────────────────────────────────

// worlds: [{ world, entities }]. `codec` turns in-memory references into bytes.
export async function packWorlds(worlds, { codec, single, meta }) {
  const JSZip = await loadZipLib();
  const zip = new JSZip();
  const driver = createZipDriver(zip);
  await driver.write('manifest.json', JSON.stringify({
    format: 'mytable', version: FORMAT_VERSION, kind: single ? 'world' : 'backup', exportedAt: new Date().toISOString(),
  }, null, 2));
  if (meta) await driver.write('meta.json', JSON.stringify(meta, null, 2));
  for (const { world, entities } of worlds) {
    await writeWorld(driver, single ? '' : `worlds/${world.id}`, world, entities, { codec });
  }
  return zip.generateAsync({ type: 'blob', compressionOptions: { level: 6 } });
}

export async function exportWorld(worldId) {
  await getPersistence()?.ensureWorldLoaded(worldId);
  const state = useStore.getState();
  const world = state.worlds.find((w) => w.id === worldId);
  if (!world) throw new Error('Mundo não encontrado.');
  const blob = await packWorlds([{ world, entities: entitiesOfWorld(state, worldId) }], { codec: getAssets().codec, single: true });
  download(blob, `mytable-${slug(world.name)}.zip`);
}

export async function exportAllWorlds() {
  for (const { id } of useStore.getState().worlds) await getPersistence()?.ensureWorldLoaded(id);
  const state = useStore.getState();
  const blob = await packWorlds(
    state.worlds.map((world) => ({ world, entities: entitiesOfWorld(state, world.id) })),
    { codec: getAssets().codec, meta: { activeWorldId: state.activeWorldId, activeTab: state.activeTab } },
  );
  download(blob, `mytable-backup-${new Date().toISOString().slice(0, 10)}.zip`);
}

// ── Import ──────────────────────────────────────────────────────────────────

async function readJson(driver, path) {
  try {
    return JSON.parse(await driver.readText(path));
  } catch {
    throw new Error(`Arquivo inválido: não foi possível ler ${path}.`);
  }
}

// Where the worlds are: here, in worlds/*, or one level down (a re-zipped folder).
async function findWorldDirs(driver, base = '', depth = 0) {
  const entries = await driver.list(base);
  const names = new Set(entries.map((e) => e.name));
  if (names.has('world.json') && names.has('entities.json')) return [base];
  const prefix = base ? `${base}/` : '';
  const dirs = entries.filter((e) => e.isDirectory && e.name !== '__MACOSX').map((e) => prefix + e.name);
  if (names.has('worlds')) {
    const found = await Promise.all((await driver.list(`${prefix}worlds`))
      .filter((e) => e.isDirectory).map((e) => findWorldDirs(driver, `${prefix}worlds/${e.name}`, 2)));
    return found.flat();
  }
  if (depth === 0 && dirs.length === 1) return findWorldDirs(driver, dirs[0], 1);
  return [];
}

// Reads the worlds without storing anything. Files stay as pending entries
// so the caller can check them against its limits first.
async function readWorlds(driver) {
  const manifest = await driver.readText('manifest.json').then((t) => (t ? JSON.parse(t) : null)).catch(() => null);
  if (manifest?.version > FORMAT_VERSION) {
    throw new Error('Este arquivo foi criado por uma versão mais nova do MyTable. Atualize o aplicativo para importá-lo.');
  }
  const dirs = await findWorldDirs(driver);
  if (!dirs.length) {
    throw new Error('Arquivo ou pasta inválida: não contém um mundo do MyTable (world.json e entities.json).');
  }

  const out = [];
  for (const dir of dirs) {
    const prefix = dir ? `${dir}/` : '';
    const rawWorld = await readJson(driver, `${prefix}world.json`);
    const clean = sanitizeWorld(
      rawWorld?.world ?? rawWorld, // v1 wrapped it
      { ...emptyEntities(), ...await readJson(driver, `${prefix}entities.json`) },
    );
    const files = [];
    const withTokens = await mapFiles(clean.world, clean.entities, async (value, { sub, mime, kind }) => {
      let bytes = null;
      let type = mime;
      let label = '';
      if (value.startsWith('data:')) {
        const parsed = dataUrlToBytes(value);
        bytes = parsed?.bytes;
        type = mime || parsed?.mime;
      } else if (value.startsWith(FILE_REF_PREFIX)) {
        label = value.slice(FILE_REF_PREFIX.length);
        if (label.includes('/') || label.includes('\\')) return '';
        bytes = await driver.readBytes(`${prefix}${sub}/${label}`);
        type = mime || mimeFromName(label);
      }
      if (!bytes) return ''; // missing file, or a reference we don't own
      files.push({ blob: new Blob([bytes], { type: type || 'application/octet-stream' }), kind, label });
      return String(files.length - 1);
    });
    out.push({ ...withTokens, files });
  }
  return out;
}

function assertWithinLimits(worlds, { maxFileBytes, compressible }) {
  if (!maxFileBytes) return;
  const tooBig = worlds.flatMap((w) => w.files)
    .filter((f) => f.blob.size > maxFileBytes && !compressible?.(f.blob, f.kind));
  if (!tooBig.length) return;
  const limit = Math.round(maxFileBytes / 1024 ** 2);
  const names = tooBig.slice(0, 5).map((f) => `${f.label || 'arquivo'} (${(f.blob.size / 1024 ** 2).toFixed(1)} MB)`).join(', ');
  throw new Error(`Nada foi importado: há arquivos acima do limite de ${limit} MB: ${names}${tooBig.length > 5 ? '…' : ''}`);
}

// Everything is read, checked and stored before the store changes, so a bad
// file never leaves half a world behind.
export async function importFromDriver(driver) {
  const assets = getAssets();
  const worlds = await readWorlds(driver);
  assertWithinLimits(worlds, assets.limits || {});

  const ready = [];
  for (const { world, entities, files } of worlds) {
    const fresh = withFreshIds(world, entities);
    const refs = [];
    for (const { blob, kind } of files) refs.push(await assets.put(blob, kind, { worldId: fresh.world.id }));
    ready.push(await mapFiles(fresh.world, fresh.entities, async (token) => refs[Number(token)] ?? ''));
  }

  useStore.setState((state) => {
    const names = new Set(state.worlds.map((w) => w.name));
    const added = ready.map(({ world }) => {
      let { name } = world;
      if (names.has(name)) name = `${name} (importado)`;
      for (let n = 2; names.has(name); n++) name = `${world.name} (importado ${n})`;
      names.add(name);
      return { ...world, name };
    });
    return {
      worlds: [...state.worlds, ...added],
      ...Object.fromEntries(ENTITY_KEYS.map((k) => [k, state[k].concat(...ready.map((r) => r.entities[k]))])),
      activeWorldId: added[0].id,
    };
  });
  return ready.length;
}

export async function importFromZip(file) {
  const JSZip = await loadZipLib();
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error('Arquivo ZIP inválido ou corrompido.');
  }
  const entries = Object.values(zip.files);
  const total = entries.reduce((sum, e) => sum + (e._data?.uncompressedSize || 0), 0);
  if (entries.length > MAX_ENTRIES || total > MAX_TOTAL_BYTES) {
    throw new Error('Arquivo grande demais para importar.');
  }
  return importFromDriver(createZipDriver(zip));
}
