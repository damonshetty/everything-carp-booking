// One-click unsubscribe (RFC 8058 List-Unsubscribe-Post) for links in FUTURE messages. Nothing is sent from this build.
import { createClient } from '@supabase/supabase-js';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get('t') || '';
  if (!UUID.test(t)) return Response.json({ ok: false }, { status: 400 });
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await c.rpc('unsubscribe_by_token', { p_token: t });
  // Same answer whether or not the token existed, so tokens can't be probed.
  void data; return Response.json({ ok: !error }, { status: error ? 500 : 200 });
}
