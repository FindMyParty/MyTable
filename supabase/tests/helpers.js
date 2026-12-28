import { createHash, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { inject } from 'vitest';

const info = inject('backend');
const options = { auth: { persistSession: false, autoRefreshToken: false } };

// Never run these against anything but a developer machine.
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(info.API_URL)) throw new Error('Local backend only.');

export const admin = createClient(info.API_URL, info.SECRET_KEY, options);
export const anon = () => createClient(info.API_URL, info.PUBLISHABLE_KEY, options);

export async function newUser() {
  const email = `t-${randomUUID()}@test.local`;
  const password = 'senha-de-teste';
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const db = anon();
  const { data: session, error: signInError } = await db.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  const token = session.session.access_token;

  const call = (fn) => async (body, headers = { authorization: `Bearer ${token}` }) => {
    const res = await fetch(`${info.FUNCTIONS_URL}/${fn}`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
    });
    return { status: res.status, ...(await res.json()) };
  };
  const assets = call('assets');

  return {
    id: data.user.id, db, assets, deleteAccount: call('delete-account'),
    save: async (changes) => {
      const { data: out, error: e } = await db.rpc('save_changes', { p: changes });
      if (e) throw e;
      return out;
    },
    // Full upload as the app does it.
    upload: async (worldId, bytes, { declaredSize = bytes.length, mime = 'image/png' } = {}) => {
      const name = `${createHash('sha256').update(bytes).digest('hex')}.png`;
      const reserved = await assets({ op: 'upload', worldId, name, size: declaredSize, mime });
      if (!reserved.url) return { name, ...reserved };
      const put = await fetch(reserved.url, { method: 'PUT', headers: { 'content-type': mime }, body: bytes });
      return { name, put: put.status, ...(await assets({ op: 'confirm', worldId, name })) };
    },
  };
}

export const worldWith = (name = 'Mundo') => {
  const worldId = randomUUID();
  const npcId = randomUUID();
  return {
    worldId, npcId,
    changes: {
      worlds: [{ id: worldId, name }],
      upserts: [{ type: 'npcs', entity: { id: npcId, worldId, name: 'Brom' } }],
      settings: { activeWorldId: worldId, activeTab: 'npcs' },
    },
  };
};
