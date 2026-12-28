import { ENTITY_KEYS, emptyEntities, entitiesOfWorld } from '@mytable/core';

// ---------------------------------------------------------------------------
// Fallback for browsers without a connected data folder. One key per world:
//   mytable-meta       → { worlds[], activeWorldId, activeTab }
//   mytable-world-{id} → { regions[], locations[], … }
// ---------------------------------------------------------------------------
const META = 'mytable-meta';
const WORLD = 'mytable-world-';
const LEGACY = 'mytable-storage'; // single flat key used by early versions

export const isWorldKey = (key) => key === META || !!key?.startsWith(WORLD);

export const localStorageAdapter = {
  async load() {
    const meta = JSON.parse(localStorage.getItem(META) || 'null');
    if (!meta) {
      const legacy = JSON.parse(localStorage.getItem(LEGACY) || 'null');
      return { state: { ...emptyEntities(), worlds: [], ...legacy?.state } };
    }
    const state = { ...emptyEntities(), ...meta };
    for (const { id } of meta.worlds || []) {
      const data = JSON.parse(localStorage.getItem(WORLD + id) || '{}');
      for (const key of ENTITY_KEYS) state[key] = state[key].concat(data[key] || []);
    }
    return { state };
  },

  async save(changes, state) {
    try {
      // The first save after reading the legacy key must carry every world over.
      const migrating = localStorage.getItem(LEGACY) !== null;
      const ids = migrating ? state.worlds.map((w) => w.id) : changes.dirtyWorldIds;
      for (const id of ids) localStorage.setItem(WORLD + id, JSON.stringify(entitiesOfWorld(state, id)));
      localStorage.setItem(META, JSON.stringify({
        worlds: state.worlds, activeWorldId: state.activeWorldId, activeTab: state.activeTab,
      }));
      for (const id of changes.deletedWorldIds) localStorage.removeItem(WORLD + id);
      if (migrating) localStorage.removeItem(LEGACY);
    } catch (e) {
      if (e.name === 'QuotaExceededError') {
        throw new Error('O espaço deste navegador acabou. Conecte uma pasta de dados ou use imagens menores.', { cause: e });
      }
      throw e;
    }
  },
};
