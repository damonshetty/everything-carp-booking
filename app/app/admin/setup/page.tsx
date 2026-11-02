'use client';
import { PublicNumberToggle } from '@/lib/PublicNumberToggle';
// "We'll set it up for you": an admin prefills lakes, swims and prices as a DRAFT. Nothing changes for the venue until they accept it in onboarding.
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb } from '@/lib/sb'; import { useUser } from '@/lib/useUser';
export default function AdminSetup() {
  const u = useUser(); const [admin, setAdmin] = useState<boolean | null>(null); const [venues, setVenues] = useState<any[]>([]); const [vid, setVid] = useState('900010');
  const [lakes, setLakes] = useState('Big Pit: Peg 1, Peg 2, Peg 3'); const [night, setNight] = useState('25'); const [day, setDay] = useState('10'); const [dep, setDep] = useState('25'); const [msg, setMsg] = useState(''); const [drafts, setDrafts] = useState<any[]>([]);
  const [src, setSrc] = useState('https://example.com/test-venue'); const [checked, setChecked] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' }));
  const [claims, setClaims] = useState<any[]>([]); const [log, setLog] = useState<any[]>([]); const [codes, setCodes] = useState<any[]>([]); const [alerts, setAlerts] = useState<any[]>([]); const [runs, setRuns] = useState<any[] | null>(null); const [runsErr, setRunsErr] = useState(false); const [dc, setDc] = useState<any>(undefined); const [pls, setPls] = useState<any[]>([]); const [pv, setPv] = useState('');
  const load = async () => { setDrafts((await sb().from('venue_drafts').select('id,venue_id,status,created_at,source_url,checked_at,venues(name)').order('created_at', { ascending: false }).limit(10)).data || []);
    setClaims((await sb().from('venue_claims').select('id,venue_id,user_id,created_at,codes_sent,venues(name)').eq('status', 'pending').order('created_at')).data || []);
    setLog((await sb().from('venue_claim_log').select('id,venue_id,actor,action,at').order('at', { ascending: false }).limit(15)).data || []);
    const rs = await sb().rpc('retention_status').then(x => x, e => ({ data: null, error: e }));
    if (rs.error || !Array.isArray(rs.data)) { setRunsErr(true); setRuns(null); }
    else { setRunsErr(false); const got: any[] = rs.data; setRuns(['bookings', 'other'].map(job => got.find(r => r.job === job) || { job, last_ok_at: null, last_error_at: null, last_error: null, stale: true })); }
    const dq = await sb().rpc('data_checks_status').then(x => x, e => ({ data: null, error: e })); setDc(dq.error || !Array.isArray(dq.data) ? null : dq.data[0] || { ran_at: null, stale: true });
    setPls((await sb().from('venue_price_lists').select('id,venue_id,pasted,file_name,file_type,file_b64,created_at,venues(name)').order('created_at', { ascending: false }).limit(10)).data || []);
    setAlerts((await sb().from('ops_alerts').select('id,at,level,source,message,detail').order('at', { ascending: false }).limit(20)).data || []);
    setCodes((await sb().from('claim_code_outbox').select('id,venue_id,to_contact,body,created_at').order('created_at', { ascending: false }).limit(5)).data || []); };
  const when = (t: string) => new Date(t).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' });
  async function decide(id: string, ok: boolean) { const { data, error } = await sb().rpc('admin_decide_claim', { p_claim: id, p_approve: ok }); setMsg(error ? error.message : data?.ok ? (ok ? 'Claim approved.' + (data.note === 'existing_staff_role_kept' ? ' They were already staff, so their role was kept.' : '') : 'Claim rejected.') : String(data?.reason)); load(); }
  useEffect(() => { if (!u) return; sb().rpc('am_i_admin').then(r => setAdmin(!!r.data)); sb().from('venues').select('id,name').eq('is_test', true).order('id').then(r => setVenues(r.data || [])); load(); }, [u]);
  async function save() { setMsg(''); const payload = { lakes: lakes.split('\n').filter(l => l.trim()).map(l => { const [n, s = ''] = l.split(':'); return { name: n.trim(), swims: s.split(',').map(x => x.trim()).filter(Boolean) }; }),
      prices: { night: night ? Math.round(+night * 100) : undefined, day: day ? Math.round(+day * 100) : undefined }, deposit_percent: dep ? +dep : 0 };
    const { error } = await sb().rpc('admin_save_draft', { p_venue: +vid, p_payload: payload, p_source_url: src.trim(), p_checked_at: checked || null }); setMsg(error ? error.message : 'Draft saved. The venue sees it in onboarding and can accept or decline.'); load(); }
  if (u === null) return <><header className="h">Admin: set up a venue</header><main><Link className="btn" href="/login?next=/admin/setup">Admin sign in</Link></main></>;
  if (admin === false) return <><header className="h">Admin: set up a venue</header><main><div className="card" data-testid="admin-refused">Admins only.</div></main></>;
  return <><header className="h">Admin: we'll set it up for you</header><main>
    <div className="card"><b>Prefill a TEST venue as a draft</b>
      <label>Venue<select data-testid="admin-venue" value={vid} onChange={e => setVid(e.target.value)}>{venues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
      <PublicNumberToggle venueId={+vid} />
      <label>Lakes and swims (one lake per line: "Lake: swim, swim")<textarea data-testid="admin-lakes" rows={3} style={{ width: '100%', fontSize: 16, padding: 10 }} value={lakes} onChange={e => setLakes(e.target.value)} /></label>
      <div className="row"><label>Night £<input data-testid="admin-night" value={night} onChange={e => setNight(e.target.value)} /></label><label>Day £<input data-testid="admin-day" value={day} onChange={e => setDay(e.target.value)} /></label><label>Deposit %<input data-testid="admin-deposit" value={dep} onChange={e => setDep(e.target.value)} /></label></div>
      <label>Official source (venue website or social page)<input type="url" data-testid="admin-source" value={src} onChange={e => setSrc(e.target.value)} /></label>
      <label>Date checked<input type="date" data-testid="admin-checked" value={checked} onChange={e => setChecked(e.target.value)} /></label>
      <button className="btn" data-testid="admin-save" onClick={save}>Save draft for the venue to review</button>{msg && <div className="muted" data-testid="admin-msg">{msg}</div>}</div>
    <button className="btn sec" data-testid="admin-reset" onClick={async () => { const { error } = await sb().rpc('test_reset_onboarding'); setMsg(error ? error.message : 'Test onboarding venue reset.'); load(); }}>Reset the TEST onboarding venue</button>
    <div className="card" data-testid="admin-claims"><b>Pending claims</b>{claims.length === 0 && <div className="muted">None waiting.</div>}
      {claims.map(c => <div key={c.id} className="row" data-testid="admin-claim-row"><span>{c.venues?.name} · user {String(c.user_id).slice(0, 8)} · {when(c.created_at)}{c.codes_sent ? ' · ' + c.codes_sent + ' code(s) asked' : ''}</span>
        <button className="btn" data-testid="admin-claim-approve" onClick={() => decide(c.id, true)}>Approve</button><button className="btn sec" data-testid="admin-claim-reject" onClick={() => decide(c.id, false)}>Reject</button></div>)}</div>
    <div className="card" data-testid="admin-price-lists"><b>Price lists sent by venues</b><div className="muted">Build the draft from these by hand above. No OCR; nothing is sent back.</div>
      {pls.length === 0 ? <div className="muted">None yet.</div> : pls.map(x => <div key={x.id} className="muted" data-testid="admin-price-list">{x.venues?.name} · {when(x.created_at)}{x.pasted ? `: "${x.pasted}"` : ''}{x.file_b64 ? <> · <a download={x.file_name} href={`data:${x.file_type || 'application/octet-stream'};base64,${x.file_b64}`}>{x.file_name}</a></> : ''}</div>)}</div>
    <div className="card" data-testid="admin-preview"><b>Preview link (no sign-up)</b><div className="muted">Makes a private, unlisted link to the selected TEST venue's prefilled booking page. Expires in 14 days. Nothing is sent: copy it yourself.</div>
      <button className="btn sec" data-testid="admin-preview-make" onClick={async () => { const { data, error } = await sb().rpc('admin_make_preview', { p_venue: +vid }); setPv(error ? 'Error: ' + error.message : location.origin + '/preview/' + data); }}>Make preview link</button>
      {pv && <div data-testid="admin-preview-url">{pv.startsWith('http') ? <a href={pv}>{pv}</a> : pv}</div>}</div>
    <div className="card" data-testid="admin-code-outbox"><b>Claim code outbox (TEST stub, never sent)</b>{codes.map(c => <div key={c.id} className="muted">To {c.to_contact} · {when(c.created_at)}: {c.body}</div>)}</div>
    <div className="card" data-testid="admin-claim-log"><b>Claim log</b>{log.map(l => <div key={l.id} className="muted" data-testid="admin-log-row">{when(l.at)} · venue {l.venue_id} · {l.action} · by {l.actor ? String(l.actor).slice(0, 8) : 'system'}</div>)}</div>
    <div className="card"><b>Recent drafts</b>{drafts.map(d => <div key={d.id} className="muted" data-testid="admin-draft-row">{d.venues?.name}: {d.status}{d.source_url ? ' · source ' + d.source_url + ' checked ' + new Date(d.checked_at + 'T12:00:00Z').toLocaleDateString('en-GB') : ''} · {new Date(d.created_at).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' })}</div>)}</div>
  <div className="card" data-testid="ops-alerts"><b>System alerts (internal, never sent)</b><div className="muted">Nightly retention and data-check problems show here, e.g. a bad setting, a failed run, a table without RLS. <Link href="/admin/outbox" data-testid="admin-outbox-link">Message outbox (never sent)</Link></div>
      {dc === null && <div data-testid="data-checks-error" className="err">Couldn't load data check status</div>}
      {dc && <div data-testid="data-checks" className={dc.stale || !dc.ok ? 'err' : 'muted'}>{dc.ran_at == null ? 'Nightly data checks have never run' : dc.stale ? 'Nightly data checks have not run in the last 36 hours' : dc.ok ? 'Nightly data checks OK' : 'Nightly data checks found problems (see alerts below)'}{dc.ran_at ? ` · last run ${when(dc.ran_at)}` : ''}
        {dc.results && <span> · RLS off: {dc.results.rls_missing || 'none'} · stale holds: {dc.results.stale_active_holds ?? '?'} · cross-user rows visible: {(dc.results.cross_user_bookings_visible ?? 0) + (dc.results.cross_user_outbox_visible ?? 0)}</span>}</div>}
      {runsErr && <div data-testid="retention-status-error" className="err">Couldn't load retention status</div>}
      {runs && runs.map(j => <div key={j.job} data-testid={'retention-run-' + j.job} className={j.stale ? 'err' : 'muted'}>{j.stale ? `Retention job "${j.job}" has not finished successfully in the last 36 hours` : `Retention job "${j.job}" OK`} · last success: {j.last_ok_at ? when(j.last_ok_at) : 'never'}{j.last_error_at ? ` · last error ${when(j.last_error_at)}: ${j.last_error}` : ''}</div>)}
      {alerts.length === 0 ? <div data-testid="ops-alerts-none">No alerts.</div> : alerts.map(a => <div key={a.id} data-testid="ops-alert" className={a.level === 'error' ? 'err' : 'muted'}>{when(a.at)} · {a.level} · {a.source}: {a.message}{a.detail?.key ? ` (${a.detail.key} = "${a.detail.value ?? 'missing'}")` : ''}{a.detail?.error ? ` (${a.detail.error})` : ''}</div>)}</div>
    </main></>;
}
