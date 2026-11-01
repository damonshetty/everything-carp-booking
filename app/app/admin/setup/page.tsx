'use client';
// "We'll set it up for you": an admin prefills lakes, swims and prices as a DRAFT. Nothing changes for the venue until they accept it in onboarding.
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb } from '@/lib/sb'; import { useUser } from '@/lib/useUser';
export default function AdminSetup() {
  const u = useUser(); const [admin, setAdmin] = useState<boolean | null>(null); const [venues, setVenues] = useState<any[]>([]); const [vid, setVid] = useState('900010');
  const [lakes, setLakes] = useState('Big Pit: Peg 1, Peg 2, Peg 3'); const [night, setNight] = useState('25'); const [day, setDay] = useState('10'); const [dep, setDep] = useState('25'); const [msg, setMsg] = useState(''); const [drafts, setDrafts] = useState<any[]>([]);
  const load = async () => setDrafts((await sb().from('venue_drafts').select('id,venue_id,status,created_at,venues(name)').order('created_at', { ascending: false }).limit(10)).data || []);
  useEffect(() => { if (!u) return; sb().rpc('am_i_admin').then(r => setAdmin(!!r.data)); sb().from('venues').select('id,name').eq('is_test', true).order('id').then(r => setVenues(r.data || [])); load(); }, [u]);
  async function save() { setMsg(''); const payload = { lakes: lakes.split('\n').filter(l => l.trim()).map(l => { const [n, s = ''] = l.split(':'); return { name: n.trim(), swims: s.split(',').map(x => x.trim()).filter(Boolean) }; }),
      prices: { night: night ? Math.round(+night * 100) : undefined, day: day ? Math.round(+day * 100) : undefined }, deposit_percent: dep ? +dep : 0 };
    const { error } = await sb().rpc('admin_save_draft', { p_venue: +vid, p_payload: payload }); setMsg(error ? error.message : 'Draft saved. The venue sees it in onboarding and can accept or decline.'); load(); }
  if (u === null) return <><header className="h">Admin: set up a venue</header><main><Link className="btn" href="/login?next=/admin/setup">Admin sign in</Link></main></>;
  if (admin === false) return <><header className="h">Admin: set up a venue</header><main><div className="card" data-testid="admin-refused">Admins only.</div></main></>;
  return <><header className="h">Admin: we'll set it up for you</header><main>
    <div className="card"><b>Prefill a TEST venue as a draft</b>
      <label>Venue<select data-testid="admin-venue" value={vid} onChange={e => setVid(e.target.value)}>{venues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
      <label>Lakes and swims (one lake per line: "Lake: swim, swim")<textarea data-testid="admin-lakes" rows={3} style={{ width: '100%', fontSize: 16, padding: 10 }} value={lakes} onChange={e => setLakes(e.target.value)} /></label>
      <div className="row"><label>Night £<input data-testid="admin-night" value={night} onChange={e => setNight(e.target.value)} /></label><label>Day £<input data-testid="admin-day" value={day} onChange={e => setDay(e.target.value)} /></label><label>Deposit %<input data-testid="admin-deposit" value={dep} onChange={e => setDep(e.target.value)} /></label></div>
      <button className="btn" data-testid="admin-save" onClick={save}>Save draft for the venue to review</button>{msg && <div className="muted" data-testid="admin-msg">{msg}</div>}</div>
    <button className="btn sec" data-testid="admin-reset" onClick={async () => { const { error } = await sb().rpc('test_reset_onboarding'); setMsg(error ? error.message : 'Test onboarding venue reset.'); load(); }}>Reset the TEST onboarding venue</button>
    <div className="card"><b>Recent drafts</b>{drafts.map(d => <div key={d.id} className="muted" data-testid="admin-draft-row">{d.venues?.name}: {d.status} · {new Date(d.created_at).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' })}</div>)}</div>
  </main></>;
}
