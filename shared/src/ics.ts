// Add to Calendar: RFC 5545 .ics for a booked stay. Floating UK local times via TZID=Europe/London.
const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const fold = (l: string) => { const out: string[] = []; let s = l; while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); } out.push(s); return out.join('\r\n'); };
const dt = (iso: string, hhmm: string) => iso.replace(/-/g, '') + 'T' + (hhmm || '12:00').replace(':', '').padEnd(4, '0').slice(0, 4) + '00';
export type IcsInput = { id: string; ref: string; venue: string; swim: string; arrive: string; depart: string; arriveFrom: string; leaveBy: string; postcode?: string | null; phone?: string | null; rules?: string[]; stamp?: Date };
export function bookingIcs(b: IcsInput): string {
  const stamp = (b.stamp || new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const desc = [`Booking ${b.ref} · ${b.swim}`, `Arrive from ${b.arriveFrom}, leave by ${b.leaveBy}`, b.phone ? `Bailiff: ${b.phone}` : '', ...(b.rules || []).slice(0, 5).map(r => `• ${r}`), 'Everything Carp (test build)'].filter(Boolean).join('\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Everything Carp//Booking//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${b.id}@booking.everythingcarp.test`, `DTSTAMP:${stamp}`, `DTSTART;TZID=Europe/London:${dt(b.arrive, b.arriveFrom)}`, `DTEND;TZID=Europe/London:${dt(b.depart, b.leaveBy)}`,
    `SUMMARY:${esc(`Fishing: ${b.venue} (${b.swim})`)}`, `LOCATION:${esc([b.venue, b.postcode].filter(Boolean).join(', '))}`, `DESCRIPTION:${esc(desc)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Fishing trip tomorrow', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}
export const icsFileName = (ref: string) => `everything-carp-${ref.replace(/[^\w-]/g, '')}.ics`;
