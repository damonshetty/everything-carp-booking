// xlsx (~120KB gz) is loaded only when a venue picks a file, keeping the import page under the JS budget.
export const FIELDS = [
  ['swim', 'Swim name / number', true], ['start', 'Start date', true], ['end', 'End date', false], ['nights', 'Nights', false],
  ['name', 'Lead angler name', true], ['party', 'Party size', false], ['paid', 'Paid / deposit', false], ['source', 'Source', false],
  ['phone', 'Phone (venue only)', false], ['notes', 'Notes', false]] as const;
export type Field = typeof FIELDS[number][0];
const GUESS: [Field, RegExp][] = [['phone', /phone|tel|mobile/], ['notes', /note|comment|remark/], ['nights', /night|duration|length/],
  ['paid', /paid|deposit|amount|£|price|total/], ['source', /source|channel|via|booked on|platform/], ['swim', /swim|peg|pitch/],
  ['start', /start|arriv|from|check.?in|date in|^date$/], ['end', /end|depart|leav|until|check.?out|date out|^to$/],
  ['party', /party|people|size|number of|no\.? ?of|head ?count/], ['name', /name|angler|customer|lead|guest/]];
export function guessMap(headers: string[]): Record<Field, number> {
  const m: any = {}; const used = new Set<number>();
  for (const [f, re] of GUESS) { const i = headers.findIndex((h, j) => !used.has(j) && re.test(h.toLowerCase().trim())); if (i >= 0) { m[f] = i; used.add(i); } else m[f] = -1; }
  return m; }
export async function readFile(f: File): Promise<string[][]> {
  const XLSX = await import('xlsx'); const buf = await f.arrayBuffer(); const isCsv = /\.csv$/i.test(f.name) || f.type.includes('csv');
  const wb = isCsv ? XLSX.read(new TextDecoder().decode(buf), { type: 'string', raw: true }) : XLSX.read(buf, { type: 'array' });
  const rows: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
  return rows.map(r => r.map(c => (c == null ? '' : typeof c === 'number' ? String(c) : String(c)).trim())).filter(r => r.some(c => c !== '')); }
const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const iso = (y: number, m: number, d: number) => { if (y < 100) y += 2000; const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
/** UK-first date parsing: 14/05/2027, 14-5-27, 14.05.2027, 14 May 2027, 2027-05-14, Excel serials. Never reads dd/mm as mm/dd. */
export function parseUkDate(s: string): string | null {
  s = (s || '').trim().replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, ''); if (!s) return null; let m;
  if (/^\d{5}(\.\d+)?$/.test(s)) { const t = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5); return t.toISOString().slice(0, 10); }
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2}|\d{4})$/))) return iso(+m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([a-z]{3,9})[\s\-,]+(\d{2}|\d{4})$/i)) && MON[m[2].toLowerCase().slice(0, 3)]) return iso(+m[3], MON[m[2].toLowerCase().slice(0, 3)], +m[1]);
  return null; }
export function parsePence(s: string): number | null { s = (s || '').replace(/[£,\s]/g, ''); if (!s) return 0; return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(parseFloat(s) * 100) : null; }
export function buildRows(rows: string[][], map: Record<Field, number>) {
  const g = (r: string[], f: Field) => (map[f] >= 0 ? r[map[f]] || '' : '');
  return rows.slice(1).map((r, i) => { const start = parseUkDate(g(r, 'start')); const endRaw = g(r, 'end');
    const end = endRaw ? parseUkDate(endRaw) : null; const nights = g(r, 'nights').replace(/\D/g, '');
    return { row: i + 2, swim: g(r, 'swim'), start: start || (g(r, 'start') ? 'bad:' + g(r, 'start') : ''), end: endRaw ? end || 'bad:' + endRaw : '',
      nights, name: g(r, 'name'), party: g(r, 'party').replace(/\D/g, ''), paid_pence: parsePence(g(r, 'paid')) ?? 0,
      source: g(r, 'source'), phone: g(r, 'phone'), notes: g(r, 'notes'), raw_start: g(r, 'start'), raw_end: endRaw }; }); }
