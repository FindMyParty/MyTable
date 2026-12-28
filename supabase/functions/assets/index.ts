import { handle, HttpError } from '../_shared/http.ts';
import { admin, requireUser } from '../_shared/supabase.ts';
import { deleteObject, objectKey, objectSize, presign, removeAssets } from '../_shared/storage.ts';

// ---------------------------------------------------------------------------
// Authorizes file transfers. Bytes go straight between the browser and object
// storage; this only checks ownership and limits and hands out short-lived
// URLs. Files are named after their content (<sha256>.<ext>), so a name never
// changes meaning and can be cached forever.
//
//   { op: 'upload',  worldId, name, size, mime } → { url } | { exists: true }
//   { op: 'confirm', worldId, name }
//   { op: 'urls',    worldId, names } or { share, names } → { urls: { name: url } }
//   { op: 'remove',  worldId }   every file of a world being deleted
//   { op: 'sweep' }              files nothing uses anymore
//   { op: 'usage' }              → { used, quota } in bytes
// ---------------------------------------------------------------------------
const MB = 1024 * 1024;
const limit = (name: string, fallback: number) => Number(Deno.env.get(name) || fallback) * MB;
const MAX_FILE = limit('MAX_FILE_MB', 10);
const USER_QUOTA = limit('USER_QUOTA_MB', 500);
const TOTAL_QUOTA = limit('TOTAL_QUOTA_MB', 9 * 1024);

const UPLOAD_TTL = 10 * 60;
const DOWNLOAD_TTL = 60 * 60;
const NAME = /^[0-9a-f]{64}\.[a-z0-9]{1,8}$/;

const text = (value: unknown, field: string, pattern = /^[\w-]{1,64}$/) => {
  if (typeof value !== 'string' || !pattern.test(value)) throw new HttpError(400, 'invalid', `Campo inválido: ${field}.`);
  return value;
};
const nameList = (value: unknown) => {
  if (!Array.isArray(value) || value.length > 200) throw new HttpError(400, 'invalid', 'Campo inválido: names.');
  return [...new Set(value.map((n) => text(n, 'names', NAME)))];
};

async function upload(owner: string, body: Record<string, unknown>) {
  const worldId = text(body.worldId, 'worldId');
  const name = text(body.name, 'name', NAME);
  const mime = text(body.mime, 'mime', /^[\w.+-]{1,60}\/[\w.+-]{1,100}$/);
  const size = Number(body.size);
  if (!Number.isSafeInteger(size) || size <= 0) throw new HttpError(400, 'invalid', 'Campo inválido: size.');
  if (size > MAX_FILE) throw new HttpError(413, 'file_too_big', `O arquivo passa do limite de ${MAX_FILE / MB} MB.`);

  const { data, error } = await admin.rpc('reserve_asset', {
    p_owner: owner, p_world: worldId, p_name: name, p_size: size, p_mime: mime,
    p_user_quota: USER_QUOTA, p_total_quota: TOTAL_QUOTA,
  });
  if (error) throw error;
  if (data === 'exists') return { exists: true };
  if (data === 'user_quota') throw new HttpError(413, 'user_quota', `Você atingiu o limite de ${USER_QUOTA / MB} MB de arquivos da sua conta.`);
  if (data === 'total_quota') throw new HttpError(507, 'total_quota', 'O MyTable WEB está sem espaço para novos arquivos. Avise o administrador.');
  if (data !== 'reserved') throw new HttpError(403, 'forbidden', 'Você não tem acesso a este mundo.');

  return { url: await presign('PUT', objectKey(owner, worldId, name), UPLOAD_TTL, { 'content-type': mime }) };
}

// The browser may have sent something else than it announced: trust only what
// is actually stored.
async function confirm(owner: string, body: Record<string, unknown>) {
  const worldId = text(body.worldId, 'worldId');
  const name = text(body.name, 'name', NAME);
  const row = { owner_id: owner, world_id: worldId, name };
  const { data: asset, error } = await admin.from('assets').select('size, status').match(row).maybeSingle();
  if (error) throw error;
  if (!asset) throw new HttpError(404, 'not_found', 'Envio não encontrado.');
  if (asset.status === 'ready') return {};

  const key = objectKey(owner, worldId, name);
  const size = await objectSize(key);
  if (size !== asset.size) {
    if (size !== null) await deleteObject(key);
    await admin.from('assets').delete().match(row);
    throw new HttpError(422, 'incomplete', 'O envio do arquivo não foi concluído. Tente de novo.');
  }
  const { error: updateError } = await admin.from('assets').update({ status: 'ready' }).match(row);
  if (updateError) throw updateError;
  return {};
}

async function urls(req: Request, body: Record<string, unknown>) {
  let names = nameList(body.names);
  let owner: string;
  let worldId: string;
  if (body.share !== undefined) {
    const token = text(body.share, 'share', /^[0-9a-f-]{36}$/);
    const { data: share } = await admin.from('shares').select('owner_id, world_id, asset_names').eq('token', token).maybeSingle();
    if (!share) throw new HttpError(404, 'not_found', 'Este link não está mais disponível.');
    ({ owner_id: owner, world_id: worldId } = share);
    names = names.filter((n) => share.asset_names.includes(n));
  } else {
    owner = await requireUser(req);
    worldId = text(body.worldId, 'worldId');
  }
  // The owner is part of the key, so a user can only ever reach their own files.
  const entries = await Promise.all(names.map(async (n) => [n, await presign('GET', objectKey(owner, worldId, n), DOWNLOAD_TTL)]));
  return { urls: Object.fromEntries(entries) };
}

async function remove(owner: string, body: Record<string, unknown>) {
  const worldId = text(body.worldId, 'worldId');
  const { data: world } = await admin.from('worlds').select('id').eq('id', worldId).eq('owner_id', owner).maybeSingle();
  if (world) throw new HttpError(409, 'in_use', 'O mundo ainda existe.');
  for (;;) {
    const { data, error } = await admin.from('assets').select('world_id, name').eq('owner_id', owner).eq('world_id', worldId).limit(500);
    if (error) throw error;
    if (!data.length) return {};
    await removeAssets(owner, data);
  }
}

async function sweep(owner: string) {
  const { data, error } = await admin.rpc('unused_assets', { p_owner: owner });
  if (error) throw error;
  await removeAssets(owner, data);
  return { removed: data.length };
}

async function usage(owner: string) {
  const { data, error } = await admin.rpc('asset_usage', { p_owner: owner });
  if (error) throw error;
  return { used: data, quota: USER_QUOTA };
}

handle(async (req, body) => {
  if (body.op === 'urls') return urls(req, body);
  const owner = await requireUser(req);
  switch (body.op) {
    case 'upload': return upload(owner, body);
    case 'confirm': return confirm(owner, body);
    case 'remove': return remove(owner, body);
    case 'sweep': return sweep(owner);
    case 'usage': return usage(owner);
    default: throw new HttpError(400, 'invalid', 'Operação desconhecida.');
  }
});
