import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ENTITY_KEYS } from './schema.js';
import {
  isFsSupported, loadHandle, saveHandle, getPermissionState, requestPermission as requestFsPermission,
  readAllFromFs, writeAllToFs, deleteWorldFromFs, readWorldFolderFiles,
} from './fsStorage';
import { isElectron, readAllFromElectron, writeAllToElectron, deleteWorldFromElectron } from './electronStorage';

const generateId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

// ---------------------------------------------------------------------------
// Custom storage engine — partitions world data into separate localStorage keys
//
//   mytable-meta           → { worlds[], activeWorldId, activeTab }
//   mytable-world-{id}     → { regions[], locations[], players[], … }
//
// On first load from old flat 'mytable-storage', data migrates automatically:
// Zustand reads the old string, then our setItem rewrites it partitioned and
// removes the old key.
//
// IMPORTANT: zustand's `persist` middleware `storage` option works with
// already-(de)serialized VALUES, not JSON strings — the same contract
// `createJSONStorage` implements around localStorage. getItem must return
// the parsed `{ state, version }` object (or null); setItem receives that
// object directly and is responsible for turning it into whatever the
// underlying medium needs (here, JSON strings for localStorage).
// ---------------------------------------------------------------------------
const worldStorage = {
  getItem: (_name) => {
    try {
      const metaStr = localStorage.getItem('mytable-meta');
      if (metaStr) {
        const meta = JSON.parse(metaStr);
        const { worlds = [], activeWorldId, activeTab } = meta;

        const allEntities = Object.fromEntries(ENTITY_KEYS.map(k => [k, []]));
        for (const world of worlds) {
          const wStr = localStorage.getItem(`mytable-world-${world.id}`);
          if (wStr) {
            const wData = JSON.parse(wStr);
            for (const key of ENTITY_KEYS) {
              if (Array.isArray(wData[key])) {
                allEntities[key] = [...allEntities[key], ...wData[key]];
              }
            }
          }
        }

        return {
          state: { worlds, activeWorldId, activeTab, ...allEntities },
          version: 1,
        };
      }

      // Migration path: load old flat storage (setItem will write new format)
      const oldStr = localStorage.getItem('mytable-storage');
      if (oldStr) return JSON.parse(oldStr);

      return null;
    } catch (e) {
      console.error('[MyTable] Storage read error:', e);
      return null;
    }
  },

  setItem: (_name, value) => {
    try {
      const { state } = value;
      const { worlds = [], activeWorldId, activeTab } = state;

      // Save meta
      localStorage.setItem('mytable-meta', JSON.stringify({ worlds, activeWorldId, activeTab }));

      // Save each world's entities in its own key
      for (const world of worlds) {
        const wid = world.id;
        const wData = Object.fromEntries(
          ENTITY_KEYS.map(k => [k, (state[k] || []).filter(e => e.worldId === wid)])
        );
        localStorage.setItem(`mytable-world-${wid}`, JSON.stringify(wData));
      }

      // Remove old flat storage after migration
      if (localStorage.getItem('mytable-storage')) {
        localStorage.removeItem('mytable-storage');
      }
    } catch (e) {
      console.error('[MyTable] Storage write error:', e);
    }
  },

  removeItem: (_name) => {
    localStorage.removeItem('mytable-meta');
    Object.keys(localStorage)
      .filter(k => k.startsWith('mytable-world-'))
      .forEach(k => localStorage.removeItem(k));
  },
};

// Resolves to the connected data-folder handle only when it's actually usable
// right now (feature supported, a folder was connected before, and we still
// hold readwrite permission) — otherwise null, meaning "use localStorage".
async function getActiveFsHandle() {
  if (!isFsSupported()) return null;
  const handle = await loadHandle();
  if (!handle) return null;
  const perm = await getPermissionState(handle);
  return perm === 'granted' ? handle : null;
}

// ---------------------------------------------------------------------------
// Storage dispatcher passed to `persist`. Inside the packaged Electron build,
// persistence always goes through the fixed-folder Node backend (no picker,
// no permission dance) — see electronStorage.js. Otherwise (browser dev
// server, or the build opened directly in a browser) it prefers the
// connected data folder (File System Access API) and falls back to the
// localStorage-based `worldStorage` above whenever no folder is connected,
// permission was lost, or the browser doesn't support the API at all.
// ---------------------------------------------------------------------------
const dispatchStorage = {
  getItem: async (name) => {
    if (isElectron()) {
      try {
        return await readAllFromElectron();
      } catch (e) {
        console.error('[MyTable] Failed to read Electron data folder, falling back to localStorage:', e);
      }
      return worldStorage.getItem(name);
    }

    const handle = await getActiveFsHandle();
    if (handle) {
      try {
        return await readAllFromFs(handle);
      } catch (e) {
        console.error('[MyTable] Failed to read data folder, falling back to localStorage:', e);
      }
    }
    return worldStorage.getItem(name);
  },
  setItem: async (name, value) => {
    if (isElectron()) {
      try {
        await writeAllToElectron(value.state);
        return;
      } catch (e) {
        console.error('[MyTable] Failed to write Electron data folder, falling back to localStorage:', e);
      }
      worldStorage.setItem(name, value);
      return;
    }

    const handle = await getActiveFsHandle();
    if (handle) {
      try {
        await writeAllToFs(handle, value.state);
        return;
      } catch (e) {
        console.error('[MyTable] Failed to write data folder, falling back to localStorage:', e);
      }
    }
    worldStorage.setItem(name, value);
  },
  removeItem: (name) => worldStorage.removeItem(name),
};

// Shared by importWorld (.zip) and importWorldFromFolder — creates a fresh
// world from an imported {world, entities} pair, remapping the old worldId
// to a new one and resolving name conflicts against the current worlds.
function applyImportedWorld(set, get, importedWorld, importedEntities) {
  const oldWorldId = importedWorld.id;
  const newWorldId = generateId();

  // Remap every reference to the old worldId → new worldId in entity data
  const remapped = JSON.parse(
    JSON.stringify(importedEntities).replace(
      new RegExp(oldWorldId.replace(/[-]/g, '\\-'), 'g'),
      newWorldId
    )
  );

  // Resolve name conflict
  const s = get();
  let worldName = importedWorld.name;
  if (s.worlds.some(w => w.name === worldName)) {
    worldName = `${worldName} (importado)`;
  }

  const newWorld = { ...importedWorld, id: newWorldId, name: worldName };

  set((state) => ({
    worlds: [...state.worlds, newWorld],
    ...Object.fromEntries(
      ENTITY_KEYS.map(k => [k, [...state[k], ...(remapped[k] || [])]])
    ),
    activeWorldId: newWorldId,
  }));
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------
const initialState = {
  worlds: [],
  regions: [],
  locations: [],
  players: [],
  npcs: [],
  encounters: [],
  notes: [],
  loreSections: [],
  loreEntries: [],

  activeWorldId: null,
  activeTab: 'map',
  pendingNpcId: null,
  pendingLoreEntryId: null,
  pendingLocationId: null,
  pendingPlayerId: null,
  pendingNoteId: null,
};

export const useStore = create(
  persist(
    (set, get) => ({
      ...initialState,

      // UI State
      setActiveWorldId: (id) => set({ activeWorldId: id }),
      setActiveTab: (tab) => set({ activeTab: tab }),
      goToNPC: (npcId) => set({ activeTab: 'npcs', pendingNpcId: npcId }),
      clearPendingNpcId: () => set({ pendingNpcId: null }),
      goToLoreEntry: (entryId) => set({ activeTab: 'lore', pendingLoreEntryId: entryId }),
      clearPendingLoreEntryId: () => set({ pendingLoreEntryId: null }),
      goToLocation: (locationId) => set({ activeTab: 'locations', pendingLocationId: locationId }),
      clearPendingLocationId: () => set({ pendingLocationId: null }),
      goToPlayer: (playerId) => set({ activeTab: 'players', pendingPlayerId: playerId }),
      clearPendingPlayerId: () => set({ pendingPlayerId: null }),
      goToNote: (noteId) => set({ activeTab: 'notes', pendingNoteId: noteId }),
      clearPendingNoteId: () => set({ pendingNoteId: null }),

      // ── World CRUD ──────────────────────────────────────────────────────
      addWorld: (world) => set((s) => {
        const id = generateId();
        return {
          worlds: [...s.worlds, { ...world, id }],
          activeWorldId: s.activeWorldId ?? id,
        };
      }),
      updateWorld: (id, data) => set((s) => ({
        worlds: s.worlds.map((w) => w.id === id ? { ...w, ...data } : w),
      })),
      deleteWorld: (id) => {
        // Remove the world's localStorage partition immediately
        localStorage.removeItem(`mytable-world-${id}`);
        // Best-effort: also remove the world's folder from disk — the fixed
        // Electron data folder, or the connected data directory if any
        // (no-op when neither applies).
        if (isElectron()) {
          deleteWorldFromElectron(id).catch((e) =>
            console.error('[MyTable] Failed to delete world folder from disk:', e)
          );
        } else {
          getActiveFsHandle().then((handle) => handle && deleteWorldFromFs(handle, id));
        }
        set((s) => {
          const remaining = s.worlds.filter((w) => w.id !== id);
          const newActiveId = s.activeWorldId === id
            ? (remaining[0]?.id ?? null)
            : s.activeWorldId;
          return {
            worlds: remaining,
            activeWorldId: newActiveId,
            // Also remove orphaned entities from memory
            ...Object.fromEntries(
              ENTITY_KEYS.map(k => [k, s[k].filter(e => e.worldId !== id)])
            ),
          };
        });
      },

      // ── Export / Import ─────────────────────────────────────────────────
      exportWorld: async (worldId) => {
        const s = get();
        const world = s.worlds.find(w => w.id === worldId);
        if (!world) throw new Error('Mundo não encontrado.');

        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();

        const entities = Object.fromEntries(
          ENTITY_KEYS.map(k => [k, s[k].filter(e => e.worldId === worldId)])
        );

        zip.file('world.json', JSON.stringify(
          { world, exportedAt: new Date().toISOString(), version: 1 },
          null, 2
        ));
        zip.file('entities.json', JSON.stringify(entities, null, 2));

        const blob = await zip.generateAsync({
          type: 'blob',
          compression: 'DEFLATE',
          compressionOptions: { level: 6 },
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const safeName = world.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        a.download = `mytable-${safeName}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      },

      importWorld: async (file) => {
        const { default: JSZip } = await import('jszip');

        let zip;
        try {
          zip = await JSZip.loadAsync(file);
        } catch {
          throw new Error('Arquivo ZIP inválido ou corrompido.');
        }

        const worldFile = zip.file('world.json');
        const entitiesFile = zip.file('entities.json');
        if (!worldFile || !entitiesFile) {
          throw new Error(
            'Arquivo inválido: não é um export do MyTable (world.json ou entities.json ausente).'
          );
        }

        const { world: importedWorld } = JSON.parse(await worldFile.async('string'));
        const importedEntities = JSON.parse(await entitiesFile.async('string'));

        applyImportedWorld(set, get, importedWorld, importedEntities);
      },

      importWorldFromFolder: async (folderHandle) => {
        let importedWorld, importedEntities;
        try {
          ({ world: importedWorld, entities: importedEntities } = await readWorldFolderFiles(folderHandle));
        } catch {
          throw new Error(
            'Pasta inválida: não contém world.json e entities.json (não é uma pasta de mundo do MyTable).'
          );
        }

        applyImportedWorld(set, get, importedWorld, importedEntities);
      },

      // ── Region CRUD ─────────────────────────────────────────────────────
      addRegion: (region) => set((s) => ({
        regions: [...s.regions, { mapImage: '', ...region, id: generateId() }],
      })),
      updateRegion: (id, data) => set((s) => ({
        regions: s.regions.map((r) => r.id === id ? { ...r, ...data } : r),
      })),
      deleteRegion: (id) => set((s) => ({
        regions: s.regions.filter((r) => r.id !== id),
      })),

      // ── Location CRUD ───────────────────────────────────────────────────
      addLocation: (location) => set((s) => ({
        locations: [...s.locations, { ...location, id: generateId() }],
      })),
      updateLocation: (id, data) => set((s) => ({
        locations: s.locations.map((l) => l.id === id ? { ...l, ...data } : l),
      })),
      deleteLocation: (id) => set((s) => ({
        locations: s.locations.filter((l) => l.id !== id),
      })),
      addPOI: (locationId, poi) => set((s) => ({
        locations: s.locations.map((l) =>
          l.id === locationId
            ? { ...l, pointsOfInterest: [...(l.pointsOfInterest || []), { ...poi, id: generateId() }] }
            : l
        ),
      })),
      updatePOI: (locationId, poiId, data) => set((s) => ({
        locations: s.locations.map((l) =>
          l.id === locationId
            ? { ...l, pointsOfInterest: l.pointsOfInterest.map((p) => p.id === poiId ? { ...p, ...data } : p) }
            : l
        ),
      })),
      deletePOI: (locationId, poiId) => set((s) => ({
        locations: s.locations.map((l) =>
          l.id === locationId
            ? { ...l, pointsOfInterest: l.pointsOfInterest.filter((p) => p.id !== poiId) }
            : l
        ),
      })),

      // ── Player CRUD ─────────────────────────────────────────────────────
      addPlayer: (player) => set((s) => ({
        players: [...s.players, { ...player, id: generateId() }],
      })),
      updatePlayer: (id, data) => set((s) => ({
        players: s.players.map((p) => p.id === id ? { ...p, ...data } : p),
      })),
      deletePlayer: (id) => set((s) => ({
        players: s.players.filter((p) => p.id !== id),
      })),

      // ── NPC CRUD ────────────────────────────────────────────────────────
      addNPC: (npc) => set((s) => ({
        npcs: [...s.npcs, { ...npc, id: generateId() }],
      })),
      updateNPC: (id, data) => set((s) => ({
        npcs: s.npcs.map((n) => n.id === id ? { ...n, ...data } : n),
      })),
      deleteNPC: (id) => set((s) => ({
        npcs: s.npcs.filter((n) => n.id !== id),
      })),

      // ── Lore Section CRUD ───────────────────────────────────────────────
      addLoreSection: (section) => set((s) => ({
        loreSections: [...s.loreSections, { parentId: null, description: '', ...section, id: generateId() }],
      })),
      updateLoreSection: (id, data) => set((s) => ({
        loreSections: s.loreSections.map((sec) => sec.id === id ? { ...sec, ...data } : sec),
      })),
      deleteLoreSection: (id) => set((s) => {
        // Cascade: also remove every descendant section and any entries filed under them.
        const toDelete = new Set([id]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const sec of s.loreSections) {
            if (toDelete.has(sec.parentId) && !toDelete.has(sec.id)) {
              toDelete.add(sec.id);
              grew = true;
            }
          }
        }
        return {
          loreSections: s.loreSections.filter((sec) => !toDelete.has(sec.id)),
          loreEntries: s.loreEntries.filter((e) => !toDelete.has(e.sectionId)),
        };
      }),

      // ── Lore Entry CRUD ─────────────────────────────────────────────────
      addLoreEntry: (entry) => set((s) => ({
        loreEntries: [...s.loreEntries, {
          sectionId: null, tags: [], locationIds: [], npcIds: [],
          ...entry,
          id: generateId(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }],
      })),
      updateLoreEntry: (id, data) => set((s) => ({
        loreEntries: s.loreEntries.map((e) =>
          e.id === id ? { ...e, ...data, updatedAt: new Date().toISOString() } : e
        ),
      })),
      deleteLoreEntry: (id) => set((s) => ({
        loreEntries: s.loreEntries.filter((e) => e.id !== id),
      })),

      // ── Encounter CRUD ──────────────────────────────────────────────────
      addEncounter: (encounter) => set((s) => ({
        encounters: [...s.encounters, {
          ...encounter,
          id: generateId(),
          status: 'planned',
          round: 1,
          currentTurnIndex: 0,
          combatants: [],
          createdAt: new Date().toISOString(),
        }],
      })),
      updateEncounter: (id, data) => set((s) => ({
        encounters: s.encounters.map((e) => e.id === id ? { ...e, ...data } : e),
      })),
      deleteEncounter: (id) => set((s) => ({
        encounters: s.encounters.filter((e) => e.id !== id),
      })),
      addCombatant: (encounterId, combatant) => set((s) => ({
        encounters: s.encounters.map((e) =>
          e.id === encounterId
            ? { ...e, combatants: [...e.combatants, { ...combatant, id: generateId() }] }
            : e
        ),
      })),
      updateCombatant: (encounterId, combatantId, data) => set((s) => ({
        encounters: s.encounters.map((e) =>
          e.id === encounterId
            ? { ...e, combatants: e.combatants.map((c) => c.id === combatantId ? { ...c, ...data } : c) }
            : e
        ),
      })),
      removeCombatant: (encounterId, combatantId) => set((s) => ({
        encounters: s.encounters.map((e) =>
          e.id === encounterId
            ? { ...e, combatants: e.combatants.filter((c) => c.id !== combatantId) }
            : e
        ),
      })),
      nextTurn: (encounterId) => set((s) => {
        const enc = s.encounters.find((e) => e.id === encounterId);
        if (!enc) return s;
        const active = enc.combatants.filter((c) => !c.defeated);
        const nextIndex = (enc.currentTurnIndex + 1) % (active.length || 1);
        const newRound = nextIndex === 0 ? enc.round + 1 : enc.round;
        return {
          encounters: s.encounters.map((e) =>
            e.id === encounterId ? { ...e, currentTurnIndex: nextIndex, round: newRound } : e
          ),
        };
      }),

      // ── Note CRUD ───────────────────────────────────────────────────────
      addNote: (note) => set((s) => ({
        notes: [...s.notes, {
          linkedLocationIds: [], linkedNpcIds: [], linkedPlayerIds: [], attachments: [],
          ...note,
          id: generateId(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }],
      })),
      updateNote: (id, data) => set((s) => ({
        notes: s.notes.map((n) =>
          n.id === id ? { ...n, ...data, updatedAt: new Date().toISOString() } : n
        ),
      })),
      deleteNote: (id) => set((s) => ({
        notes: s.notes.filter((n) => n.id !== id),
      })),
      addNoteAttachment: (noteId, attachment) => set((s) => ({
        notes: s.notes.map((n) =>
          n.id === noteId
            ? { ...n, attachments: [...(n.attachments || []), { ...attachment, id: generateId() }], updatedAt: new Date().toISOString() }
            : n
        ),
      })),
      removeNoteAttachment: (noteId, attachmentId) => set((s) => ({
        notes: s.notes.map((n) =>
          n.id === noteId
            ? { ...n, attachments: (n.attachments || []).filter((a) => a.id !== attachmentId), updatedAt: new Date().toISOString() }
            : n
        ),
      })),

      // ── Selectors ───────────────────────────────────────────────────────
      getWorldEntities: (worldId) => {
        const s = get();
        return {
          world: s.worlds.find((w) => w.id === worldId),
          regions: s.regions.filter((r) => r.worldId === worldId),
          locations: s.locations.filter((l) => l.worldId === worldId),
          players: s.players.filter((p) => p.worldId === worldId),
          npcs: s.npcs.filter((n) => n.worldId === worldId),
          encounters: s.encounters.filter((e) => e.worldId === worldId),
          notes: s.notes.filter((n) => n.worldId === worldId),
          loreSections: s.loreSections.filter((sec) => sec.worldId === worldId),
          loreEntries: s.loreEntries.filter((e) => e.worldId === worldId),
        };
      },
    }),
    {
      name: 'mytable-storage',
      storage: dispatchStorage,
      version: 1,
    }
  )
);

// ---------------------------------------------------------------------------
// Data-folder connection — orchestrates the File System Access API picker.
// Kept outside the store's actions since it drives `persist.rehydrate()`
// directly rather than going through `set()`.
// ---------------------------------------------------------------------------

// One of: 'unsupported' | 'disconnected' | 'needs-permission' | 'connected'
export async function getDataFolderStatus() {
  if (!isFsSupported()) return 'unsupported';
  const handle = await loadHandle();
  if (!handle) return 'disconnected';
  const perm = await getPermissionState(handle);
  return perm === 'granted' ? 'connected' : 'needs-permission';
}

// Must be called directly from a click handler — showDirectoryPicker and the
// permission request both require live user activation.
export async function connectDataFolder() {
  const handle = await window.showDirectoryPicker({ id: 'mytable-storage' });
  const perm = await requestFsPermission(handle);
  if (perm !== 'granted') {
    throw new Error('Permissão de acesso à pasta negada.');
  }
  await saveHandle(handle);

  // If the chosen folder is empty, seed it with whatever is in memory right
  // now (e.g. data recovered from localStorage); otherwise the folder's own
  // contents take precedence and are loaded as-is by rehydrate() below.
  let hasExistingData = false;
  try {
    const worldsDir = await handle.getDirectoryHandle('worlds');
    for await (const _ of worldsDir.values()) { hasExistingData = true; break; }
  } catch {
    // No "worlds" folder yet — freshly created directory.
  }
  if (!hasExistingData) {
    await writeAllToFs(handle, useStore.getState());
  }

  await useStore.persist.rehydrate();
}

// Must also be called directly from a click handler (same reason as above).
export async function reconnectDataFolder() {
  const handle = await loadHandle();
  if (!handle) {
    throw new Error('Nenhuma pasta de dados foi conectada ainda.');
  }
  const perm = await requestFsPermission(handle);
  if (perm !== 'granted') {
    throw new Error('Permissão de acesso à pasta negada.');
  }
  await useStore.persist.rehydrate();
}

// ---------------------------------------------------------------------------
// Cross-tab sync — without this, a stale tab (e.g. one left open from a
// previous dev-server session) would overwrite newer data on its next write,
// since zustand persist has no awareness of storage changes made elsewhere.
// The 'storage' event fires in OTHER tabs whenever these keys change here,
// so we re-hydrate this tab's state from localStorage to stay current.
// ---------------------------------------------------------------------------
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'mytable-meta' || e.key?.startsWith('mytable-world-')) {
      useStore.persist.rehydrate();
    }
  });
}
