'use client';
import { VENUE_COLS } from '@shared';
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb, fmt, gbp } from '@/lib/sb'; import { useUser } from '@/lib/useUser';
import { FIELDS, Field, guessMap, readFile, buildRows } from '@/lib/importParse';
const LABEL: Record<string, string> = { ok: 'Ready to import', clash_existing: 'Clashes with existing booking, hold or block', clash_in_file: 'Clashes with another row in this file', unknown_swim: 'Unknown swim', bad_date: 'Bad or missing dates', bad_row: 'Missing lead angler name' };
export default function Import() {
  const u = useUser(); const [v, setV] = useState<any>(null); const [step, setStep] = useState<'upload' | 'map' | 'preview' | 'done'>('upload');
  const [file, setFile] = useState(''); const [grid, setGrid] = useState<string[][]>([]); const [map, setMap] = useState<Record<Field, number>>({} as any);
  const [rows, setRows] = useState<any[]>([]); const [prev, setPrev] = useState<any[]>([]); const [res, setRes] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [hist, setHist] = useState<any[]>([]);
  const loadHist = (vid: number) => sb().from('import_batches').select('*').eq('venue_id', vid).order('created_at', { ascending: false }).limit(10).then(r => setHist(r.data || []));
  useEffect(() => { if (u) sb().from('venue_staff').select(`venue_id, venues(${VENUE_COLS})`).eq('user_id', u.id).then(r => { const s = r.data?.[0]; setV(s ? s.venues : false); if (s) loadHist(s.venue_id); }); }, [u]);
  async function onFile(f?: File) { setErr(''); if (!f) return; if (f.size > 2e6) return setErr('File too big (max 2 MB).');
    try { const g = await readFile(f); if (g.length < 2) return setErr('No rows found under the header row.'); setFile(f.name); setGrid(g); setMap(guessMap(g[0])); setStep('map'); } catch (e: any) { setErr('Could not read that file: ' + e.message); } }
  async function preview() { setErr(''); const req = FIELDS.filter(f => f[2] && map[f[0]] < 0); if (req.length) return setErr('Please choose a column for: ' + req.map(f => f[1]).join(', '));
    if (map.end < 0 && map.nights < 0) return setErr('Choose an End date or a Nights column.');
    const r = buildRows(grid, map); setRows(r); setBusy(true); const { data, error } = await sb().rpc('import_preview', { p_venue: v.id, p_rows: r }); setBusy(false);
    if (error) return setErr(error.message); setPrev(data || []); setStep('preview'); }
  async function commit() { setBusy(true); const { data, error } = await sb().rpc('import_commit', { p_venue: v.id, p_rows: rows, p_file: file }); setBusy(false);
    if (error) return setErr(error.message); setRes(data); setStep('done'); loadHist(v.id); }
  async function undo(id: string) { if (!confirm('Undo this import? Its bookings will be removed from the calendar.')) return; const { data, error } = await sb().rpc('import_undo', { p_batch: id });
    if (error) setErr(error.message); else { setRes((r: any) => r && r.batch_id === id ? { ...r, undone: data } : r); loadHist(v.id); } }
  if (u === null) return <><header className="h">Import bookings</header><main><Link className="btn" href="/login?next=/dashboard/import">Staff sign in</Link></main></>;
  if (v === false) return <><header className="h">Import bookings</header><main><div className="card">This account isn't venue staff.</div></main></>;
  if (!v) return <main>Loading…</main>;
  const counts = prev.reduce((a: any, p: any) => (a[p.status] = (a[p.status] || 0) + 1, a), {}); const byRow = Object.fromEntries(rows.map(r => [r.row, r]));
  const Steps = () => <div className="row" style={{ gap: 6, marginBottom: 8 }}>{['upload', 'map', 'preview', 'done'].map((s, i) => <span key={s} className={'tag' + (s === step ? ' on' : '')} style={s === step ? { background: '#1f4d2e', color: '#fff' } : {}}>{i + 1}. {s === 'map' ? 'Columns' : s[0].toUpperCase() + s.slice(1)}</span>)}</div>;
  return <><header className="h">Import existing bookings</header><main className="wide"><Steps />
    {err && <div className="err" data-testid="import-err">{err}</div>}
    {step === 'upload' && <><div className="card"><b>Bring your current diary across</b><p className="muted">Upload a CSV or Excel (.xlsx) file of bookings you already have, from the phone, Swimbooker, GoCatch or a spreadsheet. Nothing is saved until you check the preview. UK dates like 14/05/2027 are fine.</p>
        <a className="btn sec" href="/import-template.csv" download data-testid="template">Download template (CSV)</a>
        <label className="btn" style={{ display: 'block', textAlign: 'center', marginTop: 8 }}>Choose file…<input type="file" data-testid="import-file" accept=".csv,.xlsx,.xls,text/csv" style={{ display: 'none' }} onChange={e => onFile(e.target.files?.[0])} /></label>
        <p className="muted">We only keep the lead angler's name, party size, amount paid, source and your notes. Phone is optional and only your venue staff can see it. Anglers don't need an account, and no email is sent.</p></div>
      <div className="card"><b>Past imports</b>{hist.length === 0 && <div className="muted">None yet.</div>}{hist.map(h => <div key={h.id} className="row" style={{ alignItems: 'center', justifyContent: 'space-between' }} data-testid="hist-row">
        <span>{h.file_name} · {new Date(h.created_at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })} · {h.rows_imported} imported{h.undone_at ? ' · undone' : ''}</span>
        {!h.undone_at && h.rows_imported > 0 && <button className="tag" style={{ border: 0, flex: 0 }} onClick={() => undo(h.id)}>Undo</button>}</div>)}</div></>}
    {step === 'map' && <div className="card"><b>Match your columns</b> <span className="muted">({file}, {grid.length - 1} rows). We guessed from your headers; check them.</span>
      {FIELDS.map(([f, label, req]) => <label key={f} className="maprow"><span>{label}{req ? ' *' : ''}</span><select data-testid={'map-' + f} value={map[f]} onChange={e => setMap({ ...map, [f]: +e.target.value })}>
        <option value={-1}>(not in file)</option>{grid[0].map((h, i) => <option key={i} value={i}>{h || 'Column ' + (i + 1)} (e.g. {grid[1]?.[i] || '—'})</option>)}</select></label>)}
      <button className="btn" data-testid="preview-go" disabled={busy} onClick={preview}>{busy ? 'Checking…' : 'Check rows'}</button><button className="btn sec" onClick={() => setStep('upload')}>Back</button></div>}
    {step === 'preview' && <><div className="card"><b>Preview: nothing saved yet</b>
      {Object.keys(LABEL).filter(k => counts[k]).map(k => <div key={k} className="row" style={{ justifyContent: 'space-between' }}><span>{LABEL[k]}</span><b data-testid={'count-' + k} className={k === 'ok' ? 'okc' : 'badc'}>{counts[k]}</b></div>)}
      <p className="muted">Only rows marked ready are imported. Clashes are never imported; fix them in your file and import again.</p>
      <button className="btn" data-testid="import-go" disabled={busy || !counts.ok} onClick={commit}>{busy ? 'Importing…' : `Import ${counts.ok || 0} booking${counts.ok === 1 ? '' : 's'}`}</button><button className="btn sec" onClick={() => setStep('map')}>Back to columns</button></div>
      <div className="card" style={{ overflowX: 'auto' }}><table data-testid="preview-table"><thead><tr><th>Row</th><th>Swim</th><th>Dates</th><th>Lead angler</th><th>Paid</th><th>Result</th></tr></thead><tbody>
        {prev.map(p => { const r = byRow[p.row_no]; return <tr key={p.row_no} data-testid={'prow-' + p.row_no} data-status={p.status} className={p.status === 'ok' ? '' : 'bad'}>
          <td>{p.row_no}</td><td>{p.swim_name?.replace(' (TEST)', '') || r.swim}</td><td>{p.arrive && p.depart ? `${fmt(p.arrive)}–${fmt(p.depart)}` : `${r.raw_start || '?'} → ${r.raw_end || (r.nights ? r.nights + ' nights' : '?')}`}</td>
          <td>{r.name}</td><td>{gbp(r.paid_pence)}</td><td>{p.status === 'ok' ? '✓ Ready' : <span>✗ {LABEL[p.status]}{p.reason ? `: ${p.reason}` : ''}</span>}</td></tr>; })}</tbody></table></div></>}
    {step === 'done' && res && <div className="card" data-testid="done"><div className="ok">{res.undone !== undefined ? `Import undone: ${res.undone} bookings removed.` : `Imported ${res.imported} booking${res.imported === 1 ? '' : 's'}.`}</div>
      <p>{res.rejected} row{res.rejected === 1 ? '' : 's'} not imported (clashes or errors). Imported bookings now show as <b>Booked</b> to anglers straight away. They're marked "entered by venue" and no payment was taken.</p>
      <p className="muted">Logged: imported by {u?.email} from {file}. Batch {String(res.batch_id).slice(0, 8)}.</p>
      {res.undone === undefined && <button className="btn warn" data-testid="undo" onClick={() => undo(res.batch_id)}>Undo this import</button>}
      <Link className="btn sec" href="/dashboard">Back to dashboard</Link><button className="btn sec" onClick={() => { setStep('upload'); setRes(null); setPrev([]); }}>Import another file</button></div>}
  </main></>;
}
