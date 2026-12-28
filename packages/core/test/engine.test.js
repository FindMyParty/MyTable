import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
import { createPersistence } from '../src/persistence/engine.js';
import { emptyEntities } from '../src/schema.js';

const world = (id) => ({ id, name: id });
const npc = (id, worldId = 'w1', extra = {}) => ({ id, worldId, name: id, ...extra });
const base = () => ({
  ...emptyEntities(), worlds: [world('w1'), world('w2')], npcs: [npc('n1'), npc('n2', 'w2')],
  activeWorldId: 'w1', activeTab: 'map',
});

function setup({ load, ...rest } = {}) {
  const store = create(() => ({ ...emptyEntities(), worlds: [], activeWorldId: null, activeTab: 'map' }));
  const saves = [];
  const statuses = [];
  const adapter = {
    load: load || (async () => ({ state: base() })),
    save: vi.fn(async (changes) => { saves.push(changes); }),
    ...rest,
  };
  const engine = createPersistence({ store, adapter, delay: 10, onStatus: (s) => statuses.push(s) });
  const rename = (id, name) => store.setState((s) => ({ npcs: s.npcs.map((n) => (n.id === id ? { ...n, name } : n)) }));
  return { store, adapter, engine, saves, statuses, rename };
}

describe('persistence engine', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('saves nothing right after loading', async () => {
    const { engine, adapter } = setup();
    await engine.start();
    await vi.advanceTimersByTimeAsync(100);
    expect(adapter.save).not.toHaveBeenCalled();
    expect(engine.hasPendingChanges()).toBe(false);
  });

  it('groups quick edits into one save that touches only the edited world', async () => {
    const { engine, saves, rename } = setup();
    await engine.start();
    'Brom'.split('').forEach((_, i, a) => rename('n1', a.slice(0, i + 1).join('')));
    await vi.advanceTimersByTimeAsync(50);
    expect(saves).toHaveLength(1);
    expect(saves[0].upserts).toEqual([{ type: 'npcs', entity: npc('n1', 'w1', { name: 'Brom' }) }]);
    expect(saves[0].dirtyWorldIds).toEqual(['w1']);
    expect(saves[0].worlds).toEqual([]);
  });

  it('never overlaps saves and picks up edits made during one', async () => {
    let active = 0; let max = 0;
    const { engine, rename, adapter } = setup({
      save: vi.fn(async () => { active++; max = Math.max(max, active); await new Promise((r) => setTimeout(r, 100)); active--; }),
    });
    await engine.start();
    rename('n1', 'a');
    await vi.advanceTimersByTimeAsync(50);
    rename('n1', 'b');
    await vi.advanceTimersByTimeAsync(500);
    expect(max).toBe(1);
    expect(adapter.save).toHaveBeenCalledTimes(2);
    expect(adapter.save.mock.calls[1][0].upserts[0].entity.name).toBe('b');
  });

  it('keeps the changes and retries after a failure', async () => {
    let fail = true;
    const { engine, rename, statuses, adapter } = setup({ save: vi.fn(async () => { if (fail) throw new Error('disk full'); }) });
    await engine.start();
    rename('n1', 'x');
    await vi.advanceTimersByTimeAsync(50);
    expect(statuses.at(-1)).toMatchObject({ status: 'error' });
    expect(engine.hasPendingChanges()).toBe(true);
    fail = false;
    await vi.advanceTimersByTimeAsync(3000);
    expect(adapter.save.mock.calls.at(-1)[0].upserts[0].entity.name).toBe('x');
    expect(engine.hasPendingChanges()).toBe(false);
    expect(statuses.at(-1).status).toBe('saved');
  });

  it('flush reports failure so the window is not closed over unsaved data', async () => {
    const { engine, rename } = setup({ save: async () => { throw new Error('nope'); } });
    await engine.start();
    rename('n1', 'x');
    expect(await engine.flush()).toBe(false);
  });

  it('reports a deleted world once, without listing its entities', async () => {
    const { engine, store, saves } = setup();
    await engine.start();
    store.setState((s) => ({ worlds: s.worlds.filter((w) => w.id !== 'w2'), npcs: s.npcs.filter((n) => n.worldId !== 'w2') }));
    await engine.flush();
    expect(saves[0]).toMatchObject({ deletedWorldIds: ['w2'], deletes: [], upserts: [], dirtyWorldIds: [] });
    expect(engine.hasPendingChanges()).toBe(false);
  });

  it('merges remote changes but keeps unsaved local edits', async () => {
    const { engine, store, rename, saves } = setup();
    await engine.start();
    rename('n1', 'local');
    engine.applyRemote({ upserts: [
      { type: 'npcs', entity: npc('n1', 'w1', { name: 'remote' }) },
      { type: 'npcs', entity: npc('n3') },
    ] });
    expect(store.getState().npcs.map((n) => n.name)).toEqual(['local', 'n2', 'n3']);
    await engine.flush();
    expect(saves[0].upserts.map((u) => u.entity.id)).toEqual(['n1']);
  });

  it('loads worlds on demand and never mistakes an unloaded one for deleted', async () => {
    const loadWorld = vi.fn(async (id) => ({ npcs: [npc(`${id}-npc`, id)] }));
    const { engine, store, saves } = setup({
      load: async () => ({ state: { ...base(), npcs: [] }, loadedWorldIds: [] }),
      loadWorld,
    });
    await engine.start();
    expect(loadWorld.mock.calls).toEqual([['w1']]);
    expect(engine.isWorldLoaded('w2')).toBe(false);
    store.setState({ activeWorldId: 'w2' });
    await vi.advanceTimersByTimeAsync(50);
    expect(loadWorld).toHaveBeenCalledTimes(2);
    expect(store.getState().npcs.map((n) => n.id)).toEqual(['w1-npc', 'w2-npc']);
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({ upserts: [], deletes: [], settings: { activeWorldId: 'w2' } });
  });
});
