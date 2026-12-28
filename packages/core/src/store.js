import { create } from 'zustand';
import { ENTITY_KEYS } from './schema.js';
import { readWorld } from './persistence/worldFolder.js';

// Persistence is not configured here: persistence/engine.js watches this store
// and saves what changed through the backend each app plugs in (services.js).

const generateId = () => crypto.randomUUID();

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

export const useStore = create((set, get) => ({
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

  importWorldFromFolder: async (driver) => {
    let importedWorld, importedEntities;
    try {
      ({ world: importedWorld, entities: importedEntities } = await readWorld(driver, ''));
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
}));
