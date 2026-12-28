import { describe, expect, it } from 'vitest';
import { buildSnapshot, listMaps, sameJson } from '../src/share/snapshot.js';

const file = (c) => `${c.repeat(64)}.webp`;
const ref = (c, world = 'w') => `asset:${world}/${file(c)}`;

const entities = {
  world: { id: 'w', name: 'Aldória', description: 'SECRET', mapImage: ref('a') },
  regions: [{ id: 'r', name: 'Norte', description: 'SECRET', mapImage: ref('b') }, { id: 'r2', name: 'SECRET', mapImage: '' }],
  locations: [
    { id: 'city', name: 'Porto', type: 'cidade', description: 'Cais', status: 'SECRET', notes: 'SECRET', regionId: 'r', mapImage: ref('c'),
      mapX: 0, mapY: 20, regionMapX: 5, regionMapY: 6, npcIds: ['hidden'], pointsOfInterest: [{ id: 'poi', name: 'SECRET', description: 'SECRET' }] },
    { id: 'tavern', name: 'Javali', type: 'taverna', cityId: 'city', cityMapX: 1, cityMapY: 2, description: '' },
    { id: 'lair', name: 'SECRET', type: 'dungeon', mapX: 9, mapY: 9, description: 'SECRET' },
  ],
  npcs: [
    { id: 'brom', name: 'Brom', species: 'Anão', age: 90, role: 'Taverneiro', appearance: 'Barba', personality: 'SECRET', alignment: 'SECRET',
      notes: 'SECRET', tags: ['SECRET'], isVillain: true, locationId: 'lair', portrait: ref('d'), futureField: 'SECRET' },
    { id: 'hidden', name: 'SECRET', portrait: ref('e'), locationId: 'city' },
  ],
  players: [{ id: 'lia', name: 'Lia', class: 'Maga', level: 3, hp: { current: 1, max: 2 }, notes: 'SECRET', traits: { secret: 'SECRET', backstory: 'SECRET' }, portrait: '' }],
  notes: [
    { id: 'n', title: 'Sessão 1', content: 'Chegada', linkedNpcIds: ['hidden'], updatedAt: '2026-01-01', pinned: true,
      attachments: [{ id: 'x', name: 'carta.webp', mime: 'image/webp', dataUrl: ref('f'), extra: 'SECRET' }] },
    { id: 'n2', title: 'SECRET', attachments: [{ id: 'y', name: 'SECRET', dataUrl: ref('9') }] },
  ],
  loreEntries: [{ id: 'l', title: 'Aurel', content: 'Deus', tags: ['SECRET'], npcIds: ['hidden'], locationIds: ['lair'], sectionId: 's' }],
  loreSections: [{ id: 's', name: 'SECRET' }],
};
const chosen = {
  maps: ['world', 'region:r', 'city:city'], locations: ['city', 'tavern', 'deleted'], npcs: ['brom'], players: ['lia'], notes: ['n'], lore: ['l'],
};

describe('player link snapshot', () => {
  it('has nothing the GM did not choose, nor any private field', () => {
    const { payload, assetNames } = buildSnapshot(entities, chosen);
    const text = JSON.stringify(payload);
    expect(text).not.toContain('SECRET');
    expect(text).not.toMatch(/isVillain|hidden|lair|linked|"hp"/);
    expect(assetNames).toEqual(['a', 'b', 'c', 'd', 'f'].map(file));
  });

  it('keeps what the players need, including pins at 0', () => {
    const { payload } = buildSnapshot(entities, chosen);
    expect(payload.maps.map((m) => m.pins)).toEqual([
      [{ id: 'city', x: 0, y: 20 }], [{ id: 'city', x: 5, y: 6 }], [{ id: 'tavern', x: 1, y: 2 }],
    ]);
    expect(payload.locations[1]).toEqual({ id: 'tavern', name: 'Javali', type: 'taverna', cityId: 'city' });
    expect(payload.npcs[0]).toEqual({ id: 'brom', name: 'Brom', species: 'Anão', age: 90, role: 'Taverneiro', appearance: 'Barba', portrait: ref('d') });
    expect(payload.players[0]).toEqual({ id: 'lia', name: 'Lia', class: 'Maga', level: 3 });
    expect(payload.notes[0].attachments).toHaveLength(1);
  });

  it('starts empty and skips files that are not from this world', () => {
    const { payload, assetNames } = buildSnapshot({ ...entities, world: { ...entities.world, mapImage: ref('a', 'other') } }, { maps: ['world'] });
    expect(assetNames).toEqual([]);
    expect(Object.values(payload).filter(Array.isArray).flat()).toEqual([]);
    expect(listMaps(entities).map((m) => m.id)).toEqual(['world', 'region:r', 'city:city']);
  });

  it('compares like the database: key order and absent values do not matter', () => {
    expect(sameJson({ a: 1, b: [{ c: 2, d: undefined }] }, { b: [{ c: 2 }], a: 1 })).toBe(true);
    expect(sameJson({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(sameJson({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });
});
