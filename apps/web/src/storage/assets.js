import { extFromMime, extFromName, mimeFromName } from '@mytable/core/schema';
import { compressImage, isCompressible } from './compress.js';

// ---------------------------------------------------------------------------
// Files of MyTable WEB. An entity holds `asset:<worldId>/<sha256>.<ext>`; the
// bytes live in object storage. Names come from the content, so a file never
// changes: each one is downloaded once per device and kept in the browser's
// Cache Storage.
//
// `api(body)` talks to the `assets` function (supabase/functions/assets).
// ---------------------------------------------------------------------------
const PREFIX = 'asset:';
const REF = /^asset:([\w-]{1,64})\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const assetName = (ref) => REF.exec(ref)?.[2] ?? null;
export const cacheNameFor = (scope) => `mytable-assets-${scope}`;

async function sha256(blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Collects requests made in the same instant (a list of portraits rendering)
// into a single call for download URLs.
function createUrlBatcher(api) {
  let queue = new Map(); // worldId → Map(name → [{ resolve, reject }])
  let timer = null;

  async function send() {
    const batch = queue;
    queue = new Map();
    timer = null;
    for (const [worldId, names] of batch) {
      const all = [...names.keys()];
      for (let i = 0; i < all.length; i += 200) {
        const slice = all.slice(i, i + 200);
        api({ op: 'urls', worldId, names: slice }).then(
          ({ urls }) => slice.forEach((n) => names.get(n).forEach((w) => (
            urls[n] ? w.resolve(urls[n]) : w.reject(new Error('Arquivo indisponível.'))
          ))),
          (e) => slice.forEach((n) => names.get(n).forEach((w) => w.reject(e))),
        );
      }
    }
  }

  return (worldId, name) => new Promise((resolve, reject) => {
    if (!queue.has(worldId)) queue.set(worldId, new Map());
    const names = queue.get(worldId);
    names.set(name, [...(names.get(name) || []), { resolve, reject }]);
    timer ??= setTimeout(send, 15);
  });
}

export function createCloudAssets({ api, scope, getWorldId }) {
  const objectUrls = new Map(); // ref → blob: URL
  const loading = new Map();    // ref → promise of a Blob
  const requestUrl = createUrlBatcher(api);
  // Unavailable in some private-browsing modes: then files are just refetched.
  const openCache = () => (globalThis.caches ? caches.open(cacheNameFor(scope)).catch(() => null) : Promise.resolve(null));
  const cacheKey = (ref) => `/__asset/${ref.slice(PREFIX.length)}`;

  async function remember(ref, blob) {
    const cache = await openCache();
    await cache?.put(cacheKey(ref), new Response(blob, { headers: { 'content-type': blob.type } })).catch(() => {});
  }

  async function fetchBlob(ref) {
    const match = REF.exec(ref);
    if (!match) throw new Error('Referência de arquivo inválida.');
    const [, worldId, name] = match;
    const cached = await (await openCache())?.match(cacheKey(ref));
    if (cached) return cached.blob();
    const res = await fetch(await requestUrl(worldId, name), { referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error('Não foi possível baixar o arquivo.');
    const blob = new Blob([await res.arrayBuffer()], { type: mimeFromName(name) });
    remember(ref, blob);
    return blob;
  }

  function getBlob(ref) {
    if (!loading.has(ref)) loading.set(ref, fetchBlob(ref).finally(() => loading.delete(ref)));
    return loading.get(ref);
  }

  async function getUrl(ref) {
    if (!objectUrls.has(ref)) {
      const blob = await getBlob(ref);
      if (!objectUrls.has(ref)) objectUrls.set(ref, URL.createObjectURL(blob));
    }
    return objectUrls.get(ref);
  }

  async function put(original, kind, { worldId = getWorldId() } = {}) {
    const blob = await compressImage(original, kind);
    if (!blob.size) throw new Error('O arquivo está vazio.');
    if (blob.size > MAX_FILE_BYTES) throw new Error(`O limite é de ${MAX_FILE_BYTES / 1024 ** 2} MB por arquivo.`);

    const mime = blob.type || mimeFromName(original.name);
    const fromMime = extFromMime(mime);
    const ext = kind === 'attachment' ? extFromName(original.name) || fromMime : fromMime;
    const name = `${await sha256(blob)}.${/^[a-z0-9]{1,8}$/.test(ext) ? ext : 'bin'}`;

    const { url } = await api({ op: 'upload', worldId, name, size: blob.size, mime });
    if (url) { // absent when this exact file is already stored
      const res = await fetch(url, { method: 'PUT', body: blob, headers: { 'content-type': mime } })
        .catch(() => { throw new Error('O envio foi interrompido. Verifique sua internet.'); });
      if (!res.ok) throw new Error('O envio do arquivo falhou. Tente de novo.');
      await api({ op: 'confirm', worldId, name });
    }
    const ref = `${PREFIX}${worldId}/${name}`;
    await remember(ref, blob);
    return ref;
  }

  return {
    put, getUrl, getBlob,
    peekUrl: (ref) => objectUrls.get(ref) ?? null,
    limits: { maxFileBytes: MAX_FILE_BYTES, compressible: isCompressible },
    codec: {
      isStored: (value) => value.startsWith(PREFIX),
      mimeOf: (value) => mimeFromName(value),
      toBytes: async (value) => new Uint8Array(await (await getBlob(value)).arrayBuffer()),
    },
    // Forgets everything this account left on the device.
    clear: async () => {
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
      objectUrls.clear();
      await globalThis.caches?.delete(cacheNameFor(scope)).catch(() => {});
    },
  };
}
