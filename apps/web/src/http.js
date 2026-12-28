// Plain calls to the backend, without the login library, so that player links
// don't have to download it.
export const url = import.meta.env.VITE_SUPABASE_URL;
export const key = import.meta.env.VITE_SUPABASE_KEY;

export const OFFLINE = 'Sem conexão com o servidor. Verifique sua internet.';

export class ApiError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function post(path, body, token) {
  let res;
  try {
    res = await fetch(`${url}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: key, ...(token && { authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(OFFLINE, { status: 0 });
  }
  const out = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(out?.message || 'O servidor não respondeu como esperado.', { status: res.status, code: out?.code });
  return out;
}
