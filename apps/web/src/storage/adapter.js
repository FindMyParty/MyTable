import { ENTITY_KEYS, emptyEntities } from '@mytable/core';
import { supabase, unwrap } from '../supabase.js';

// ---------------------------------------------------------------------------
// Persistence adapter for MyTable WEB (contract in core's engine.js). Opens
// with just the list of worlds and fetches each world's records on first use.
//
// `stamps` holds the server's updated_at of everything loaded. Coming back to
// the tab compares them with the server's, by equality, and downloads only
// what another device changed.
// ---------------------------------------------------------------------------
const PAGE = 1000;       // the API never returns more rows than this at once
const SAVE_CHUNK = 400;
const ID_CHUNK = 100;    // ids travel in the URL

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

async function selectAll(table, columns, filter = (q) => q) {
  const page = (from, options) => filter(supabase.from(table).select(columns, options)).order('id').range(from, from + PAGE - 1);
  const first = await page(0, { count: 'exact' });
  const rows = unwrap(first);
  const rest = [];
  for (let from = PAGE; from < (first.count ?? 0); from += PAGE) rest.push(page(from).then(unwrap));
  return rows.concat(...await Promise.all(rest));
}

export function createCloudAdapter({ api, onMissingWorlds }) {
  const worldStamps = new Map();
  const stamps = new Map(); // loaded worldId → Map(entityId → { type, at })

  const rowsOf = async (worldId) => {
    const rows = await selectAll('entities', 'id, type, data, updated_at', (q) => q.eq('world_id', worldId));
    stamps.set(worldId, new Map(rows.map((r) => [r.id, { type: r.type, at: r.updated_at }])));
    return rows;
  };

  return {
    async load() {
      const [worlds, settings] = await Promise.all([
        selectAll('worlds', 'id, data, created_at, updated_at'),
        supabase.from('user_settings').select('active_world_id, active_tab').maybeSingle().then(unwrap),
      ]);
      worldStamps.clear();
      stamps.clear();
      worlds.sort((a, b) => a.created_at.localeCompare(b.created_at));
      worlds.forEach((w) => worldStamps.set(w.id, w.updated_at));
      return {
        state: {
          ...emptyEntities(),
          worlds: worlds.map((w) => w.data),
          activeWorldId: settings?.active_world_id ?? null,
          activeTab: settings?.active_tab ?? 'map',
        },
        loadedWorldIds: [],
      };
    },

    async loadWorld(worldId) {
      const entities = emptyEntities();
      for (const row of await rowsOf(worldId)) if (entities[row.type]) entities[row.type].push(row.data);
      return entities;
    },

    async save({ worlds, deletedWorldIds, upserts, deletes, settings }) {
      // Normally a single call. Only a big import needs more, and repeating a
      // chunk after a failure is harmless.
      const parts = chunks(upserts, SAVE_CHUNK);
      const calls = [{ worlds, deletedWorldIds, deletes, settings, upserts: parts[0] || [] }, ...parts.slice(1).map((u) => ({ upserts: u }))];
      const missing = new Set();
      for (const part of calls) {
        const out = unwrap(await supabase.rpc('save_changes', { p: part }));
        out.missingWorldIds.forEach((id) => missing.add(id));
        (part.worlds || []).forEach((w) => {
          worldStamps.set(w.id, out.savedAt);
          if (!stamps.has(w.id)) stamps.set(w.id, new Map());
        });
        part.upserts.forEach(({ type, entity }) => stamps.get(entity.worldId)?.set(entity.id, { type, at: out.savedAt }));
      }
      deletes.forEach(({ id, worldId }) => stamps.get(worldId)?.delete(id));
      for (const id of deletedWorldIds) {
        worldStamps.delete(id);
        stamps.delete(id);
        // Best effort: whatever is left behind is caught by the next sweep.
        api({ op: 'remove', worldId: id }).catch((e) => console.warn('[MyTable] World files not removed yet:', e));
      }
      if (missing.size) onMissingWorlds();
    },

    async refresh() {
      const patch = { worlds: [], removedWorldIds: [], upserts: [], deletes: [] };

      const heads = await selectAll('worlds', 'id, updated_at');
      const alive = new Set(heads.map((w) => w.id));
      patch.removedWorldIds = [...worldStamps.keys()].filter((id) => !alive.has(id));
      patch.removedWorldIds.forEach((id) => { worldStamps.delete(id); stamps.delete(id); });

      const changedWorlds = heads.filter((w) => worldStamps.get(w.id) !== w.updated_at).map((w) => w.id);
      for (const ids of chunks(changedWorlds, ID_CHUNK)) {
        for (const row of unwrap(await supabase.from('worlds').select('id, data, updated_at').in('id', ids))) {
          patch.worlds.push(row.data);
          worldStamps.set(row.id, row.updated_at);
        }
      }

      for (const [worldId, known] of stamps) {
        const rows = await selectAll('entities', 'id, updated_at', (q) => q.eq('world_id', worldId));
        const present = new Set(rows.map((r) => r.id));
        for (const [id, { type }] of known) {
          if (present.has(id)) continue;
          patch.deletes.push({ type, id, worldId });
          known.delete(id);
        }
        const changed = rows.filter((r) => known.get(r.id)?.at !== r.updated_at).map((r) => r.id);
        for (const ids of chunks(changed, ID_CHUNK)) {
          const fresh = unwrap(await supabase.from('entities').select('id, type, data, updated_at').eq('world_id', worldId).in('id', ids));
          for (const row of fresh) {
            if (!ENTITY_KEYS.includes(row.type)) continue;
            patch.upserts.push({ type: row.type, entity: row.data });
            known.set(row.id, { type: row.type, at: row.updated_at });
          }
        }
      }
      return patch;
    },
  };
}
