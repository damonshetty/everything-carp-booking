// Add to Calendar: RFC 5545 .ics for a booked stay. Floating UK local times via TZID=Europe/London.
const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const utf8 = (c: string) => { const n = c.codePointAt(0)!; return n < 0x80 ? 1 : n < 0x800 ? 2 : n < 0x10000 ? 3 : 4; };
/** Fold to max 75 octets per line (RFC 5545 3.1), never splitting a UTF-8 character. */
export const fold = (l: string) => { const out: string[] = []; let cur = '', bytes = 0;
  for (const ch of Array.from(l)) { const b = utf8(ch); if (bytes + b > 75) { out.push(cur); cur = ' '; bytes = 1; } cur += ch; bytes += b; }
  out.push(cur); return out.join('\r\n'); };
export const hhmm = (t: string) => { const m = /^(\d{1,2})(?::?(\d{2}))?$/.exec((t || '').trim()); const h = m ? Math.min(23, +m[1]) : 12; const mi = m && m[2] ? Math.min(59, +m[2]) : 0; return String(h).padStart(2, '0') + String(mi).padStart(2, '0'); };
const VTZ = ['BEGIN:VTIMEZONE', 'TZID:Europe/London', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0000', 'TZOFFSETTO:+0100', 'TZNAME:BST', 'DTSTART:19700329T010000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0000', 'TZNAME:GMT', 'DTSTART:19701025T020000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE'];
/** Domain for event UIDs. Placeholder until the live booking domain is chosen (set before go-live). */
export const hhmmColon = (t: string) => { const v = hhmm(t); return v.slice(0, 2) + ':' + v.slice(2); };
export const ICS_UID_DOMAIN = 'booking.everythingcarp.invalid';
const dt = (iso: string, t: string) => iso.replace(/-/g, '') + 'T' + hhmm(t) + '00';
export type IcsInput = { id: string; ref: string; venue: string; swim: string; arrive: string; depart: string; arriveFrom: string; leaveBy: string; postcode?: string | null; address?: string | null; lat?: number | null; lng?: number | null; phone?: string | null; rules?: string[]; stamp?: Date };
export function bookingIcs(b: IcsInput): string {
  const stamp = (b.stamp || new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const desc = [`Booking ${b.ref} · ${b.swim}`, `Arrive from ${hhmmColon(b.arriveFrom)}, leave by ${hhmmColon(b.leaveBy)}`, b.phone ? `Contact: ${b.phone}` : '', b.postcode && !/example/i.test(b.postcode) ? `Directions: https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(b.postcode)}` : '', ...(b.rules || []).slice(0, 5).map(r => `• ${r}`), 'Everything Carp (test build)'].filter(Boolean).join('\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Everything Carp//Booking//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...VTZ, 'BEGIN:VEVENT',
    `UID:${b.id}@${ICS_UID_DOMAIN}`, `DTSTAMP:${stamp}`, `DTSTART;TZID=Europe/London:${dt(b.arrive, b.arriveFrom)}`, `DTEND;TZID=Europe/London:${dt(b.depart, b.leaveBy)}`,
    `SUMMARY:${esc(`Fishing: ${b.venue} (${b.swim})`)}`, `LOCATION:${esc([b.venue, b.address, b.postcode].filter(Boolean).join(', '))}`, ...(b.lat != null && b.lng != null ? [`GEO:${(+b.lat).toFixed(6)};${(+b.lng).toFixed(6)}`] : []), `DESCRIPTION:${esc(desc)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Fishing trip tomorrow', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}
export const icsFileName = (ref: string) => `everything-carp-${ref.replace(/[^\w-]/g, '')}.ics`;
