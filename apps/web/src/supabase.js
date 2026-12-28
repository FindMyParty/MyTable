import { AuthClient } from '@supabase/auth-js';
import { PostgrestClient } from '@supabase/postgrest-js';

// Login and database only. The full supabase-js client also carries realtime
// and storage, which would double the download of the login page for nothing.

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

const auth = new AuthClient({
  url: `${url}/auth/v1`,
  headers: { apikey: key },
  storageKey: 'mytable-auth',
  flowType: 'pkce',
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: true,
});

const rest = new PostgrestClient(`${url}/rest/v1`, {
  headers: { apikey: key },
  fetch: async (input, init) => {
    const { data } = await auth.getSession(); // refreshes an expired token
    const headers = new Headers(init?.headers);
    if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`);
    return fetch(input, { ...init, headers });
  },
});

export const supabase = {
  auth,
  from: (table) => rest.from(table),
  rpc: (name, args) => rest.rpc(name, args),
};

export class ApiError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const OFFLINE = 'Sem conexão com o servidor. Verifique sua internet.';

export async function callFunction(name, body) {
  const { data } = await auth.getSession();
  let res;
  try {
    res = await fetch(`${url}/functions/v1/${name}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: key,
        ...(data.session && { authorization: `Bearer ${data.session.access_token}` }),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(OFFLINE, { status: 0 });
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(out.message || 'O servidor não respondeu como esperado.', { status: res.status, code: out.code });
  return out;
}

// Unwraps a PostgREST response, turning failures into readable errors.
export function unwrap({ data, error, status }) {
  if (!error) return data;
  if (!status) throw new ApiError(OFFLINE, { status: 0 });
  // P0001 is raised by our own rules (e.g. limits) with a message for the user.
  throw new ApiError(error.code === 'P0001' ? error.message : 'O servidor recusou a operação.', { status, code: error.code });
}
