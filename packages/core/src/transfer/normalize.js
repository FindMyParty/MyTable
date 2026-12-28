import { ENTITY_KEYS, IMAGE_SPECS } from '../schema.js';

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const ID_KEY = /^id$|Id$/;
const ID_LIST_KEY = /Ids$/;

// Keeps only what looks like a MyTable world. Files come from other people:
// anything malformed is dropped here so the views can trust what they get.
export function sanitizeWorld(world, entities) {
  if (!isObject(world) || typeof world.name !== 'string' || !isObject(entities)) {
    throw new Error('Arquivo inválido: os dados do mundo estão corrompidos.');
  }
  const cleanFile = (item, field) => (
    item[field] !== undefined && typeof item[field] !== 'string' ? { ...item, [field]: '' } : item
  );
  const list = (value) => (Array.isArray(value) ? value.filter((e) => isObject(e) && typeof e.id === 'string') : []);

  const clean = Object.fromEntries(ENTITY_KEYS.map((key) => [key, list(entities[key])]));
  for (const { arrayKey, field } of IMAGE_SPECS) clean[arrayKey] = clean[arrayKey].map((e) => cleanFile(e, field));
  clean.notes = clean.notes.map((n) => ({ ...n, attachments: list(n.attachments).map((a) => cleanFile(a, 'dataUrl')) }));
  clean.locations = clean.locations.map((l) => ({ ...l, pointsOfInterest: list(l.pointsOfInterest) }));
  const withHp = (e) => ({ ...e, hp: { current: 0, max: 0, temp: 0, ...(isObject(e.hp) && e.hp) } });
  clean.players = clean.players.map(withHp).map((p) => ('traits' in p && !isObject(p.traits) ? { ...p, traits: {} } : p));
  clean.encounters = clean.encounters.map((e) => ({ ...e, combatants: list(e.combatants).map(withHp) }));
  return { world: cleanFile(world, 'mapImage'), entities: clean };
}

// Gives every record a brand-new id and rewrites the references between them,
// so importing a copy of a world you already have never links the two.
export function withFreshIds(world, entities, newId = () => crypto.randomUUID()) {
  const ids = new Map();
  const collect = (value) => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (isObject(value)) {
      if (typeof value.id === 'string' && !ids.has(value.id)) ids.set(value.id, newId());
      Object.values(value).forEach(collect);
    }
  };
  const worldId = newId();
  ids.set(world.id, worldId);
  collect(entities);

  const swap = (id) => ids.get(id) ?? id;
  const rewrite = (value) => {
    if (Array.isArray(value)) return value.map(rewrite);
    if (!isObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, v]) => {
      if (ID_KEY.test(key) && typeof v === 'string') return [key, swap(v)];
      if (ID_LIST_KEY.test(key) && Array.isArray(v)) return [key, v.map(swap)];
      return [key, rewrite(v)];
    }));
  };

  return {
    world: { ...rewrite(world), id: worldId },
    entities: Object.fromEntries(ENTITY_KEYS.map((key) => (
      [key, entities[key].map((e) => ({ ...rewrite(e), worldId }))]
    ))),
  };
}
