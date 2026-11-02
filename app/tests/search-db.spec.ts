import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import ws from 'ws';
const env = Object.fromEntries(fs.readFileSync('../.env.test', 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const sb = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false }, realtime: { transport: ws as any } });
const times: Record<string, number> = {};
async function s(name: string, args: any) { await sb.rpc('search_venues', args); const t = Date.now(); const r = await sb.rpc('search_venues', args); times[name] = Date.now() - t; expect(r.error).toBeNull(); return r.data as any[]; }
test('search cases', async () => {
  let r = await s('typo Warington', { q: 'Warington' }); expect(r[0].matched).toBe('did you mean: warrington'); expect(r.length).toBeGreaterThan(5);
  r = await s('county Kent', { q: 'Kent' }); expect(r.length).toBeGreaterThan(20); expect(r.filter(h => h.tier === 2).every(h => h.county === 'Kent')).toBe(true);
  const ranks = r.filter(h => h.tier === 2).map(h => h.rank); expect([...ranks].sort()).toEqual(ranks); // commercial first
  r = await s('typo Nothern Ireland', { q: 'Nothern Ireland' }); expect(r.length).toBe(14); expect(r.every(h => h.nation === 'Northern Ireland')).toBe(true);
  r = await s('alias NI', { q: 'NI' }); expect(r.length).toBe(14);
  r = await s('outward WA4', { q: 'WA4' }); expect(r.length).toBeGreaterThan(0); expect(r.every(h => h.postcode.startsWith('WA4'))).toBe(true);
  r = await s('outward WA1 + centroid', { q: 'WA1', p_lat: 53.3937, p_lng: -2.5724 }); expect(r.length).toBeGreaterThan(3); expect(r[0].distance_km).toBeLessThan(15);
  r = await s('full postcode', { q: 'NG23 6EQ' }); expect(r[0].slug).toBe('a1-pits-south-muskham-fisheries');
  r = await s('near me 25km', { p_lat: 51.5, p_lng: -0.12, p_radius_km: 25 }); expect(r.length).toBeGreaterThan(5); expect(r.every(h => h.distance_km <= 25)).toBe(true);
  const c = r.filter(h => h.rank === 0).map(h => h.distance_km); expect([...c].sort((a, b) => a - b)).toEqual(c);
  r = await s('exact name', { q: 'A1 Pits (South Muskham Fisheries)' }); expect(r[0].tier).toBe(0);
  r = await s('night yes + day ticket', { q: 'Kent', p_mode: 'day_ticket', p_night: 'yes' }); expect(r.every(h => h.night === 'Yes' && ['walk_up', 'prebook'].includes(h.booking_type))).toBe(true);
  r = await s('book online', { p_book_online: true, p_lim: 200 }); expect(r.every(h => h.online_url)).toBe(true);
  r = await s('members only', { p_mode: 'members_only', p_lim: 5 }); expect(r.every(h => ['members_only', 'group_only'].includes(h.booking_type))).toBe(true);
  r = await s('derry', { q: 'Derry' }); expect(r.every(h => /londonderry|derry/i.test(h.county + h.town + h.name))).toBe(true);
  // read-only + never fake availability
  const w = await sb.from('venues').update({ name: 'x' }).eq('id', 992).select('id'); expect(w.data?.length || 0).toBe(0);
  const sw = await sb.from('swims').select('id, venues!inner(is_test)').eq('venues.is_test', false); expect(sw.data?.length || 0).toBe(0);
  const bk = await sb.from('venues').select('id').eq('is_test', false).eq('bookable', true); expect(bk.data?.length).toBe(0);
  console.log(JSON.stringify(times)); expect(Math.max(...Object.values(times))).toBeLessThan(1500); // round trip from box; DB time measured separately
});
