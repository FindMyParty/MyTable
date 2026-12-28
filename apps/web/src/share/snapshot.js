// ---------------------------------------------------------------------------
// The copy of a world that players see. Built only from the fields listed
// here: anything else — GM notes, plot status, the villain flag, tags,
// personality and secrets — never leaves the GM's account, not even in the
// data behind the page. Points of interest stay out too, since they often
// describe what the players have yet to find.
//
// When adding a field to an entity, it stays private until it is listed here.
// ---------------------------------------------------------------------------
const ASSET_REF = /^asset:([\w-]+)\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/;

const FIELDS = {
  locations: ['name', 'type', 'description'],
  npcs: ['name', 'species', 'age', 'role', 'appearance'],
  players: ['name', 'player', 'species', 'class', 'subclass', 'background', 'level'],
  notes: ['title', 'content', 'category', 'sessionNumber', 'updatedAt'],
  lore: ['title', 'content'],
};
const PIN_FIELDS = { world: ['mapX', 'mapY'], region: ['regionMapX', 'regionMapY'], city: ['cityMapX', 'cityMapY'] };

const isCity = (l) => l.type === 'cidade' || l.type === 'vila';
const isShown = (v) => (typeof v === 'string' && v !== '') || typeof v === 'number';
const pick = (entity, fields) => Object.fromEntries(
  [['id', entity.id], ...fields.map((f) => [f, entity[f]])].filter(([, v]) => isShown(v)),
);

// Every map there is, whether or not it is published.
export function listMaps({ world, regions, locations }) {
  return [
    { id: 'world', kind: 'world', name: world.name, image: world.mapImage },
    ...regions.map((r) => ({ id: `region:${r.id}`, kind: 'region', ownerId: r.id, name: r.name, image: r.mapImage })),
    ...locations.filter(isCity).map((l) => ({ id: `city:${l.id}`, kind: 'city', ownerId: l.id, name: l.name, image: l.mapImage })),
  ].filter((m) => m.image);
}

// `selection`: { maps, locations, npcs, players, notes, lore } → lists of ids.
export function buildSnapshot(entities, selection) {
  const { world } = entities;
  const chosen = (group, list) => {
    const ids = new Set(selection[group] || []);
    return list.filter((e) => ids.has(e.id));
  };
  const assetNames = new Set();
  const file = (ref) => {
    const [, worldId, name] = ASSET_REF.exec(ref) || [];
    if (worldId !== world.id) return undefined;
    assetNames.add(name);
    return ref;
  };

  const locations = chosen('locations', entities.locations);
  const published = new Set(locations.map((l) => l.id));

  const payload = {
    version: 1,
    name: world.name,
    maps: chosen('maps', listMaps(entities)).map((map) => {
      const [x, y] = PIN_FIELDS[map.kind];
      const here = (l) => map.kind === 'world'
        || (map.kind === 'region' ? l.regionId === map.ownerId : l.cityId === map.ownerId);
      return {
        id: map.id,
        name: map.name,
        image: file(map.image),
        pins: locations
          .filter((l) => here(l) && typeof l[x] === 'number' && typeof l[y] === 'number')
          .map((l) => ({ id: l.id, x: l[x], y: l[y] })),
      };
    }).filter((m) => m.image),
    locations: locations.map((l) => ({
      ...pick(l, FIELDS.locations),
      ...(published.has(l.cityId) && { cityId: l.cityId }),
    })),
    npcs: chosen('npcs', entities.npcs).map((n) => ({
      ...pick(n, FIELDS.npcs),
      ...(published.has(n.locationId) && { locationId: n.locationId }),
      ...(file(n.portrait) && { portrait: n.portrait }),
    })),
    players: chosen('players', entities.players).map((p) => ({
      ...pick(p, FIELDS.players),
      ...(file(p.portrait) && { portrait: p.portrait }),
    })),
    notes: chosen('notes', entities.notes).map((n) => ({
      ...pick(n, FIELDS.notes),
      attachments: (n.attachments || []).filter((a) => file(a.dataUrl))
        .map(({ id, name, mime, dataUrl }) => ({ id, name, mime, dataUrl })),
    })),
    lore: chosen('lore', entities.loreEntries).map((e) => pick(e, FIELDS.lore)),
  };
  return { payload, assetNames: [...assetNames].sort() };
}

// Compares JSON values regardless of key order (the database reorders keys).
export function sameJson(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a).filter((k) => a[k] !== undefined);
  return keys.length === Object.keys(b).filter((k) => b[k] !== undefined).length && keys.every((k) => sameJson(a[k], b[k]));
}
