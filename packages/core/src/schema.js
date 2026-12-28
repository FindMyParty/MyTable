// ---------------------------------------------------------------------------
// Single source of truth for what a world is made of and how its binary
// fields map to files. Pure data and string helpers — no DOM, no Node — so it
// is shared by the browser, the Electron main process and the tests.
// ---------------------------------------------------------------------------

export const ENTITY_KEYS = [
  'regions', 'locations', 'players', 'npcs',
  'encounters', 'notes', 'loreSections', 'loreEntries',
];

// { entity array key → { field holding the image, filename prefix } }
export const IMAGE_SPECS = [
  { arrayKey: 'regions', field: 'mapImage', prefix: 'region' },
  { arrayKey: 'locations', field: 'mapImage', prefix: 'location' },
  { arrayKey: 'npcs', field: 'portrait', prefix: 'npc' },
  { arrayKey: 'players', field: 'portrait', prefix: 'player' },
];

export const FILE_REF_PREFIX = 'file:';

export function extFromMime(mime) {
  const sub = (mime.split('/')[1] || 'img').split('+')[0];
  return sub === 'jpeg' ? 'jpg' : sub;
}

export function extFromName(name) {
  const match = /\.([a-zA-Z0-9]+)$/.exec(name || '');
  return match ? match[1].toLowerCase() : '';
}

export function mimeFromDataUrl(dataUrl) {
  const match = /^data:([^;]+);base64,/.exec(dataUrl);
  return match ? match[1] : '';
}

const MIME_BY_EXT = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml',
  pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv',
  json: 'application/json', zip: 'application/zip',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm',
};

export function mimeFromName(name) {
  return MIME_BY_EXT[extFromName(name)] || 'application/octet-stream';
}

export const emptyEntities = () => Object.fromEntries(ENTITY_KEYS.map((k) => [k, []]));

export const entitiesOfWorld = (state, worldId) => Object.fromEntries(
  ENTITY_KEYS.map((k) => [k, (state[k] || []).filter((e) => e.worldId === worldId)])
);
