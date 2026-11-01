export const gbp = (p: number | null | undefined) => p == null ? 'Price not published' : '£' + (p / 100).toFixed(p % 100 ? 2 : 0);
export const parseRange = (r: string): [string, string] => { const m = r.match(/[\[(]([\d-]+),([\d-]+)[\])]/); if (!m) throw new Error('bad range ' + r); return [m[1], m[2]]; };
export const overlaps = (r: string, a: string, d: string) => { const [x, y] = parseRange(r); return x < d && a < y; };
export const nightsBetween = (a: string, d: string) => Math.round((Date.parse(d) - Date.parse(a)) / 864e5);
export const addDays = (s: string, n: number) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
export const todayISO = (now = new Date()) => new Date(now.getTime() - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Fri 20 Aug" without relying on Intl (Hermes on Android has partial Intl). */
export const fmt = (s: string) => { const d = new Date(s + 'T12:00:00Z'); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]}`; };
export const countdown = (expiresAt: string, now = Date.now()) => { const left = Math.max(0, Math.floor((Date.parse(expiresAt) - now) / 1000)); return { left, text: left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Expired' }; };
