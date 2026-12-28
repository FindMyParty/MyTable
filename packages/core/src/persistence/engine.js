import { ENTITY_KEYS } from '../schema.js';

// ---------------------------------------------------------------------------
// Persistence engine shared by both apps.
//
// The zustand store is immutable: an entity that changed is a new object. So
// "what needs saving" is found by comparing references with the last saved
// ones, and only that is handed to the adapter — editing one NPC never
// rewrites the other worlds.
//
// Adapter contract:
//   load()              → { state, loadedWorldIds? }  omit loadedWorldIds when
//                          every world comes fully loaded
//   loadWorld(id)       → { [entityKey]: entity[] }    only for lazy adapters
//   refresh()           → { worlds, removedWorldIds, upserts, deletes } changed
//                          elsewhere since last seen; optional
//   save(changes, state) persists the changes below; must throw on failure
//
// changes:
//   worlds[]            created or edited world records
//   deletedWorldIds[]
//   upserts[]           { type, entity }
//   deletes[]           { type, id, worldId }  (not listed for deleted worlds)
//   dirtyWorldIds[]     every existing world touched by any of the above
//   settings            { activeWorldId, activeTab } | null
// ---------------------------------------------------------------------------

const byId = (list) => new Map((list || []).map((item) => [item.id, item]));

function takeSnapshot(state) {
  return {
    worlds: byId(state.worlds),
    entities: Object.fromEntries(ENTITY_KEYS.map((k) => [k, byId(state[k])])),
    activeWorldId: state.activeWorldId,
    activeTab: state.activeTab,
  };
}

export function diff(saved, state) {
  const dirty = new Set();
  const worldIds = new Set(state.worlds.map((w) => w.id));

  const worlds = state.worlds.filter((w) => saved.worlds.get(w.id) !== w);
  worlds.forEach((w) => dirty.add(w.id));
  const deletedWorldIds = [...saved.worlds.keys()].filter((id) => !worldIds.has(id));

  const upserts = [];
  const deletes = [];
  for (const type of ENTITY_KEYS) {
    const before = saved.entities[type];
    const seen = new Set();
    for (const entity of state[type]) {
      seen.add(entity.id);
      if (before.get(entity.id) === entity) continue;
      if (!worldIds.has(entity.worldId)) continue; // its world is gone
      upserts.push({ type, entity });
      dirty.add(entity.worldId);
    }
    for (const [id, entity] of before) {
      if (seen.has(id) || !worldIds.has(entity.worldId)) continue;
      deletes.push({ type, id, worldId: entity.worldId });
      dirty.add(entity.worldId);
    }
  }

  const settings = saved.activeWorldId !== state.activeWorldId || saved.activeTab !== state.activeTab
    ? { activeWorldId: state.activeWorldId, activeTab: state.activeTab }
    : null;

  return { worlds, deletedWorldIds, upserts, deletes, dirtyWorldIds: [...dirty], settings };
}

export const isEmpty = (c) =>
  !c.worlds.length && !c.deletedWorldIds.length && !c.upserts.length && !c.deletes.length && !c.settings;

const pickValid = (state) => ({
  worlds: state.worlds || [],
  ...Object.fromEntries(ENTITY_KEYS.map((k) => [k, state[k] || []])),
  activeWorldId: state.worlds?.some((w) => w.id === state.activeWorldId)
    ? state.activeWorldId
    : (state.worlds?.[0]?.id ?? null),
  activeTab: state.activeTab || 'map',
});

export function createPersistence({ store, adapter, delay = 300, maxRetryDelay = 30000, onStatus = () => {} }) {
  let saved = takeSnapshot(store.getState());
  let loadedWorlds = null;       // null → adapter always loads everything
  let loadingWorlds = new Map(); // worldId → promise
  let running = null;
  let timer = null;
  let failures = 0;
  let unsubscribe = null;
  let stopped = false;

  const pending = () => diff(saved, store.getState());
  const hasPendingChanges = () => !!running || !isEmpty(pending());

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(() => { flush(); }, ms);
  }

  async function run() {
    while (!stopped) {
      const state = store.getState();
      const changes = diff(saved, state);
      if (isEmpty(changes)) break;
      onStatus({ status: 'saving', error: null });
      try {
        await adapter.save(changes, state);
      } catch (error) {
        console.error('[MyTable] Save failed:', error);
        failures += 1;
        onStatus({ status: 'error', error });
        if (!stopped) schedule(Math.min(1000 * 2 ** failures, maxRetryDelay));
        return false;
      }
      failures = 0;
      // Applied piecemeal rather than re-snapshotting `state`: applyRemote may
      // have updated `saved` while the save was in flight.
      changes.worlds.forEach((w) => saved.worlds.set(w.id, w));
      for (const id of changes.deletedWorldIds) {
        saved.worlds.delete(id);
        loadedWorlds?.delete(id);
        for (const type of ENTITY_KEYS) {
          for (const [eid, e] of saved.entities[type]) if (e.worldId === id) saved.entities[type].delete(eid);
        }
      }
      changes.upserts.forEach(({ type, entity }) => saved.entities[type].set(entity.id, entity));
      changes.deletes.forEach(({ type, id }) => saved.entities[type].delete(id));
      if (changes.settings) Object.assign(saved, changes.settings);
    }
    onStatus({ status: 'saved', error: null });
    return true;
  }

  // Saves everything pending now. Resolves to false when it could not be saved.
  // Never runs two saves at once: a call during a save waits for it.
  function flush() {
    clearTimeout(timer);
    if (running) return running.then(() => flush());
    if (isEmpty(pending())) return Promise.resolve(true);
    running = run().finally(() => { running = null; });
    return running;
  }

  // Pulls what changed elsewhere (another tab or device). Shares the lock with
  // saving: an answer fetched before a save must not be applied after it.
  async function sync() {
    if (!adapter.refresh || stopped || !(await flush())) return;
    if (running) return;
    running = adapter.refresh()
      .then((remote) => { if (!stopped) applyRemote(remote); return true; })
      .catch((e) => { console.warn('[MyTable] Refresh failed:', e); return false; })
      .finally(() => { running = null; });
    await running;
    if (!isEmpty(pending())) schedule(delay);
  }

  // Merges data that came from the backend. Anything with unsaved local edits
  // is kept as is — the local version wins and will be saved over it.
  function applyRemote({ worlds = [], removedWorldIds = [], upserts = [], deletes = [] }) {
    const state = store.getState();
    const patch = {};

    const merge = (list, savedMap, incoming, removedIds) => {
      const next = new Map(list.map((item) => [item.id, item]));
      for (const item of incoming) {
        const local = next.get(item.id);
        const base = savedMap.get(item.id);
        if (local !== base) continue; // edited, created or deleted locally
        next.set(item.id, item);
        savedMap.set(item.id, item);
      }
      for (const id of removedIds) {
        if (next.get(id) !== savedMap.get(id)) continue;
        next.delete(id);
        savedMap.delete(id);
      }
      return [...next.values()];
    };

    if (worlds.length || removedWorldIds.length) {
      patch.worlds = merge(state.worlds, saved.worlds, worlds, removedWorldIds);
    }
    for (const type of ENTITY_KEYS) {
      const incoming = upserts.filter((u) => u.type === type).map((u) => u.entity);
      const removed = deletes.filter((d) => d.type === type).map((d) => d.id);
      for (const e of saved.entities[type].values()) if (removedWorldIds.includes(e.worldId)) removed.push(e.id);
      if (incoming.length || removed.length) {
        patch[type] = merge(state[type], saved.entities[type], incoming, removed);
      }
    }
    if (patch.worlds && !patch.worlds.some((w) => w.id === state.activeWorldId)) {
      patch.activeWorldId = patch.worlds[0]?.id ?? null;
    }
    store.setState(patch);
  }

  // Fetches a world's entities on first use (lazy adapters only).
  function ensureWorldLoaded(id) {
    if (!id || !loadedWorlds || loadedWorlds.has(id)) return Promise.resolve();
    if (!saved.worlds.has(id)) { loadedWorlds.add(id); return Promise.resolve(); } // created here
    if (loadingWorlds.has(id)) return loadingWorlds.get(id);
    onStatus({ loadingWorldId: id });
    const promise = adapter.loadWorld(id)
      .then((entities) => {
        loadedWorlds.add(id);
        applyRemote({
          upserts: ENTITY_KEYS.flatMap((type) => (entities[type] || []).map((entity) => ({ type, entity }))),
        });
        onStatus({ loadingWorldId: null });
      })
      .catch((error) => {
        console.error('[MyTable] World load failed:', error);
        onStatus({ status: 'error', error });
        throw error;
      })
      .finally(() => loadingWorlds.delete(id));
    loadingWorlds.set(id, promise);
    return promise;
  }

  // (Re)loads everything from the adapter, replacing what is in memory.
  async function load() {
    onStatus({ status: 'loading', error: null, loadingWorldId: null });
    const { state, loadedWorldIds } = await adapter.load();
    if (stopped) return; // replaced by another backend while reading
    const next = pickValid(state);
    loadedWorlds = loadedWorldIds ? new Set(loadedWorldIds) : null;
    saved = takeSnapshot(next);
    store.setState(next);
    onStatus({ status: 'saved' });
    await ensureWorldLoaded(next.activeWorldId);
  }

  async function start() {
    await load();
    if (stopped) return;
    unsubscribe = store.subscribe((state, prev) => {
      if (state.activeWorldId !== prev.activeWorldId) ensureWorldLoaded(state.activeWorldId).catch(() => {});
      // While retrying, wait for the back-off instead of hammering the backend.
      if (failures === 0 && !isEmpty(pending())) schedule(delay);
    });
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
    unsubscribe?.();
  }

  return {
    start, stop, load, flush, sync, applyRemote, ensureWorldLoaded, hasPendingChanges,
    isWorldLoaded: (id) => !loadedWorlds || loadedWorlds.has(id),
    // Hands every record in memory to the adapter, e.g. to seed a new backend.
    saveAll: () => {
      saved = takeSnapshot({ worlds: [], ...Object.fromEntries(ENTITY_KEYS.map((k) => [k, []])) });
      return flush();
    },
  };
}
