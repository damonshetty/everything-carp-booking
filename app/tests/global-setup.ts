// Before every run: clear the test users' own bookings/holds for the next 60 days (files that use "tomorrow"-style dates).
import { cleanupRange } from './helpers';
const iso = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
export default async function () { const f = await cleanupRange(iso(-3), iso(60)); if (f.length) throw new Error('pre-run clean-up failed: ' + f.join('; ')); }
