import { createClient } from 'npm:@supabase/supabase-js@2';
import { HttpError } from './http.ts';

// Newer projects expose secret keys as a JSON object, older ones as a single
// service_role variable; accept both.
function serviceKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    if (keys.default) return keys.default;
  } catch { /* fall through */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

// Bypasses row level security: always filter by the verified user id.
export const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function requireUser(req: Request): Promise<string> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const { data } = token ? await admin.auth.getUser(token) : { data: null };
  if (!data?.user) throw new HttpError(401, 'unauthorized', 'Sua sessão expirou. Entre de novo.');
  return data.user.id;
}
