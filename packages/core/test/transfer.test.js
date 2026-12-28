import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import {
  configure, inlineAssets, useStore, entitiesOfWorld, emptyEntities, importFromZip, importFromDriver, ENTITY_KEYS,
} from '../src/index.js';
import { packWorlds } from '../src/transfer/index.js';

const FIXTURES = path.resolve(__dirname, 'fixtures');
const W1 = '1700000000000-aaaaaaa';
let fixture;

const pick = (s) => Object.fromEntries(['worlds', ...ENTITY_KEYS].map((k) => [k, s[k]]));
const reset = (state = {}) => useStore.setState({ ...emptyEntities(), worlds: [], activeWorldId: null, ...state });
const zipOf = (files) => {
  const zip = new JSZip();
  for (const [name, data] of Object.entries(files)) zip.file(name, typeof data === 'string' ? data : JSON.stringify(data));
  return zip.generateAsync({ type: 'uint8array' });
};
const packFixture = async (opts = { single: true }) => {
  const worlds = opts.single ? fixture.worlds.slice(0, 1) : fixture.worlds;
  const blob = await packWorlds(worlds.map((world) => ({ world, entities: entitiesOfWorld(fixture, world.id) })), { codec: inlineAssets.codec, ...opts });
  return new Uint8Array(await blob.arrayBuffer());
};

// Same content with ids replaced by their order of appearance.
function withoutIds(state) {
  const seen = new Map();
  return JSON.parse(JSON.stringify(pick(state)), (key, v) => {
    if (typeof v === 'string' && /^id$|Id$/.test(key)) { if (!seen.has(v)) seen.set(v, `#${seen.size}`); return seen.get(v); }
    if (/Ids$/.test(key) && Array.isArray(v)) return v.map((x) => { if (!seen.has(x)) seen.set(x, `#${seen.size}`); return seen.get(x); });
    return v;
  });
}

beforeEach(async () => {
  fixture = JSON.parse(await fs.readFile(path.join(FIXTURES, 'state.json'), 'utf-8'));
  configure({ adapter: { load: async () => ({ state: {} }), save: async () => {} }, assets: inlineAssets });
  reset();
});

const onlyW1 = () => ({ ...fixture, worlds: fixture.worlds.slice(0, 1) });

describe('import / export', () => {
  it('round-trips a world with maps, portraits, attachments and links', async () => {
    await importFromZip(await packFixture());
    expect(withoutIds(useStore.getState())).toEqual(withoutIds(onlyW1()));
  });

  it('reads the .zip exported by 0.5.0', async () => {
    await importFromZip(await fs.readFile(path.join(FIXTURES, 'v1-export.zip')));
    expect(withoutIds(useStore.getState())).toEqual(withoutIds(onlyW1()));
  });

  it('completes records the screens could not display', async () => {
    await importFromZip(await zipOf({
      'world.json': { id: 'w', name: 'Parcial' },
      'entities.json': { players: [{ id: 'p', name: 'Sem ficha', traits: 'texto' }], encounters: [{ id: 'e', name: 'E', combatants: [{ id: 'c', name: 'C' }] }] },
    }));
    const { players, encounters } = useStore.getState();
    expect(players[0]).toMatchObject({ hp: { current: 0, max: 0 }, traits: {} });
    expect(encounters[0].combatants[0].hp.max).toBe(0);
  });

  it('writes the Portable folder layout', async () => {
    const zip = await JSZip.loadAsync(await packFixture());
    const folder = path.join(FIXTURES, 'v0.5.0-folder/worlds', W1);
    for (const name of ['world.json', 'entities.json', 'images/world.png']) {
      expect(await zip.file(name).async('uint8array')).toEqual(new Uint8Array(await fs.readFile(path.join(folder, name))));
    }
  });

  it('restores a full backup, also when re-zipped inside a folder', async () => {
    const backup = await packFixture({ single: false });
    expect(await importFromZip(backup)).toBe(2);
    const src = await JSZip.loadAsync(backup);
    const nested = new JSZip();
    for (const f of Object.values(src.files)) if (!f.dir) nested.file(`backup/${f.name}`, await f.async('uint8array'));
    expect(await importFromZip(await nested.generateAsync({ type: 'uint8array' }))).toBe(2);
    expect(useStore.getState().worlds.map((w) => w.name)).toEqual(['Aldória', 'Vazio', 'Aldória (importado)', 'Vazio (importado)']);
  });

  it('importing the same world twice yields two independent copies', async () => {
    const zip = await packFixture();
    for (let i = 0; i < 3; i++) await importFromZip(zip);
    const s = useStore.getState();
    expect(s.worlds.map((w) => w.name)).toEqual(['Aldória', 'Aldória (importado)', 'Aldória (importado 2)']);
    expect(new Set(s.npcs.map((n) => n.id)).size).toBe(3);
    s.updateNPC(s.npcs[0].id, { name: 'Outro' });
    expect(useStore.getState().npcs.map((n) => n.name)).toEqual(['Outro', 'Brom', 'Brom']);
  });

  it.each([
    ['not a zip', async () => new Uint8Array([1, 2, 3]), /ZIP inválido/],
    ['no world inside', () => zipOf({ 'a.txt': 'x' }), /não contém um mundo/],
    ['broken JSON', () => zipOf({ 'world.json': '{', 'entities.json': {} }), /não foi possível ler/],
    ['wrong shape', () => zipOf({ 'world.json': { id: 1 }, 'entities.json': {} }), /corrompidos/],
    ['newer format', () => zipOf({ 'manifest.json': { version: 99 }, 'world.json': {}, 'entities.json': {} }), /versão mais nova/],
  ])('rejects %s without changing anything', async (_name, make, message) => {
    await expect(importFromZip(await make())).rejects.toThrow(message);
    expect(useStore.getState().worlds).toEqual([]);
  });

  it('drops malformed records and references to files it does not contain', async () => {
    await importFromZip(await zipOf({
      'world.json': { id: 'w', name: 'X', mapImage: 'https://example.com/track.png' },
      'entities.json': {
        npcs: [null, 'x', { name: 'no id' }, { id: 'n', worldId: 'other', name: 'ok', portrait: 'asset:someone-elses.png' }, { id: 'm', name: 'm', portrait: 'file:../../secret.png' }],
        notes: { not: 'a list' }, unknown: [{ id: 'z' }],
      },
    }));
    const s = useStore.getState();
    expect(s.worlds[0].mapImage).toBe('');
    expect(s.npcs.map((n) => [n.name, n.portrait, n.worldId === s.worlds[0].id])).toEqual([['ok', '', true], ['m', '', true]]);
    expect(s.notes).toEqual([]);
    expect(s.unknown).toBeUndefined();
  });

  it('checks file limits before importing', async () => {
    configure({
      adapter: { load: async () => ({ state: {} }), save: async () => {} },
      assets: { ...inlineAssets, limits: { maxFileBytes: 10 } },
    });
    await expect(importFromZip(await packFixture())).rejects.toThrow(/Nada foi importado.*limite/);
    expect(useStore.getState().worlds).toEqual([]);
  });
});
