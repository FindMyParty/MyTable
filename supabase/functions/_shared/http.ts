// CORS and JSON plumbing shared by the functions.

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const allowed = (Deno.env.get('SITE_ORIGINS') ?? 'http://localhost:5174').split(',').map((s) => s.trim());

export function handle(run: (req: Request, body: Record<string, unknown>) => Promise<unknown>) {
  Deno.serve(async (req) => {
    const origin = req.headers.get('origin') ?? '';
    const headers: Record<string, string> = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    headers['Content-Type'] = 'application/json';
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method', 'Use POST.');
      const body = await req.json().catch(() => ({}));
      return new Response(JSON.stringify(await run(req, body) ?? {}), { headers });
    } catch (e) {
      if (e instanceof HttpError) {
        return new Response(JSON.stringify({ code: e.code, message: e.message }), { status: e.status, headers });
      }
      console.error(e);
      return new Response(JSON.stringify({ code: 'internal', message: 'Erro interno. Tente de novo.' }), { status: 500, headers });
    }
  });
}
