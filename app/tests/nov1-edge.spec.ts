// Edge tests (1 Nov): Realtime + hold expiry + hold input checks + RLS, against the TEST Supabase project only.
import { test, expect } from '@playwright/test'; import { createClient, SupabaseClient } from '@supabase/supabase-js'; import ws from 'ws'; import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('../.env.test', 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const mk = () => createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false }, realtime: { transport: ws as any } });
async function as(who: 'a' | 'b') { const c = mk(); const { error } = await c.auth.signInWithPassword({ email: `angler-${who}@example.com`, password: env.TEST_USER_PASSWORD }); if (error) throw error; return c; }
const day = (y: number) => new Date(Date.UTC(y, 0, 1) + Math.floor(Math.random() * 330) * 864e5).toISOString().slice(0, 10);
const plus = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
async function testSwim(c: SupabaseClient) { const r = await c.from('swims').select('id, venue_id, venues!inner(is_test,bookable)').eq('venues.is_test', true).eq('venues.bookable', true).eq('is_open', true).limit(20); expect(r.error).toBeNull(); return r.data![Math.floor(Math.random() * r.data!.length)]; }
test.describe.configure({ mode: 'serial' });

test('hold input checks: anon refused, bad lengths, past and back-to-front dates', async () => {
  const anon = mk(); const A = await as('a'); const s = await testSwim(A); const d = day(2035);
  const e0 = await anon.rpc('create_hold', { p_swim_id: s.id, p_arrive: d, p_depart: plus(d, 1) }); expect(e0.error).not.toBeNull();
  for (const m of [0, 21, -5]) { const r = await A.rpc('create_hold', { p_swim_id: s.id, p_arrive: d, p_depart: plus(d, 1), p_minutes: m }); expect(r.error?.message).toMatch(/bad hold length/); }
  const past = await A.rpc('create_hold', { p_swim_id: s.id, p_arrive: '2020-01-01', p_depart: '2020-01-02' }); expect(past.error?.message).toMatch(/past/);
  const back = await A.rpc('create_hold', { p_swim_id: s.id, p_arrive: d, p_depart: d }); expect(back.error?.message).toMatch(/depart must be after/);
  const ghost = await A.rpc('create_hold', { p_swim_id: '00000000-0000-0000-0000-000000000000', p_arrive: d, p_depart: plus(d, 1) }); expect(ghost.error).not.toBeNull();
});

test('RLS: anon sees no holds/bookings; angler B cannot read angler A\'s hold', async () => {
  const anon = mk(); for (const t of ['holds', 'bookings']) { const r = await anon.from(t).select('id').limit(5); expect(r.data?.length || 0).toBe(0); }
  const A = await as('a'), B = await as('b'); const s = await testSwim(A); const d = day(2036);
  const h = await A.rpc('create_hold', { p_swim_id: s.id, p_arrive: d, p_depart: plus(d, 2), p_minutes: 1 }); expect(h.error).toBeNull();
  const peek = await B.from('holds').select('id,user_id').eq('id', (h.data as any).id); expect(peek.data?.length || 0).toBe(0);
  const avail = await anon.from('swim_availability').select('*').eq('hold_id', (h.data as any).id); // public view of availability carries no user id
  expect(avail.error).toBeNull(); expect(Object.keys(avail.data?.[0] || {})).not.toContain('user_id');
});

test('Realtime: B sees A\'s hold appear, is blocked, sees it vanish on expiry, then can hold it', async () => {
  test.setTimeout(200_000); const A = await as('a'), B = await as('b'); const s = await testSwim(A); const d = day(2037); const ev: { t: string; st?: string; hid?: string; at: number }[] = []; let hid = ''; const t0 = Date.now();
  const ch = B.channel('edge-' + Date.now()).on('postgres_changes' as any, { event: '*', schema: 'public', table: 'swim_availability', filter: `venue_id=eq.${s.venue_id}` }, (p: any) => { const sw = p.new?.swim_id ?? p.old?.swim_id; if (!sw || sw === s.id) ev.push({ t: p.eventType, st: p.new?.state, hid: p.new?.hold_id ?? p.old?.hold_id, at: Date.now() - t0 }); });
  await new Promise<void>((ok, no) => { ch.subscribe(x => { if (x === 'SUBSCRIBED') ok(); if (x === 'CHANNEL_ERROR' || x === 'TIMED_OUT') no(new Error(x)); }); });
  const h = await A.rpc('create_hold', { p_swim_id: s.id, p_arrive: d, p_depart: plus(d, 2), p_minutes: 1 }); expect(h.error).toBeNull(); hid = (h.data as any).id;
  await expect.poll(() => ev.some(e => e.t === 'INSERT' && e.st === 'held' && e.hid === hid), { timeout: 10_000 }).toBe(true);
  const clash = await B.rpc('create_hold', { p_swim_id: s.id, p_arrive: plus(d, 1), p_depart: plus(d, 3), p_minutes: 1 }); expect(clash.error?.message).toMatch(/already held or booked/);
  const edge = await B.rpc('create_hold', { p_swim_id: s.id, p_arrive: plus(d, 2), p_depart: plus(d, 3), p_minutes: 1 }); expect(edge.error).toBeNull(); // back-to-back stays share no night
  // pg_cron expires within ~1 min after the 1-minute hold ends
  await expect.poll(() => ev.some(e => e.hid === hid && (e.t === 'DELETE' || (e.t === 'UPDATE' && e.st !== 'held'))), { timeout: 170_000, intervals: [3000] }).toBe(true);
  const after = await B.rpc('create_hold', { p_swim_id: s.id, p_arrive: d, p_depart: plus(d, 2), p_minutes: 1 }); expect(after.error).toBeNull();
  console.log('realtime events', JSON.stringify(ev)); await B.removeChannel(ch);
});
