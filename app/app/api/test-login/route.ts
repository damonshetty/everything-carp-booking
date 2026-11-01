import fs from 'node:fs'; import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
const USERS: Record<string, string> = { a: 'angler-a@example.com', b: 'angler-b@example.com', staff: 'staff-test@example.com', admin: 'admin-test@example.com', owner: 'owner-new@example.com' };
// CORS only for the Expo web dev/preview server on this same box (localhost).
const cors = (req: Request) => { const o = req.headers.get('origin') || ''; return /^http:\/\/(localhost|127\.0\.0\.1):(8081|8082|8090)$/.test(o) ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type', Vary: 'Origin' } : {}; };
export async function OPTIONS(req: Request) { return new Response(null, { status: 204, headers: cors(req) }); }
export async function POST(req: Request) { const r = await post(req); const h = new Headers(r.headers); for (const [k, v] of Object.entries(cors(req))) h.set(k, v as string); return new Response(r.body, { status: r.status, headers: h }); }
async function post(req: Request) {
  const host = req.headers.get('host') || '';
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return Response.json({ error: 'test login is local only' }, { status: 403 });
  const { who } = await req.json(); const email = USERS[who];
  if (!email) return Response.json({ error: 'unknown test user' }, { status: 400 });
  const env = Object.fromEntries(fs.readFileSync(path.join(process.cwd(), '..', '.env.test'), 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  const c = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password: env.TEST_USER_PASSWORD });
  if (error) return Response.json({ error: error.message }, { status: 401 });
  return Response.json({ access_token: data.session!.access_token, refresh_token: data.session!.refresh_token });
}
