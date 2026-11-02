import { bookingIcs, icsFileName, hhmm } from '../src';
declare const TextEncoder: any;
const base = { id: 'abc-1', ref: 'K7Q2', venue: 'Test Lake, Kent', swim: 'Swim 4', arrive: '2027-03-28', depart: '2027-03-30', arriveFrom: '12:00', leaveBy: '11:00', postcode: 'TE5 7AA', phone: '01632 960101', rules: ['Barbless; mats'], stamp: new Date('2027-01-01T00:00:00Z') };
test('ics has UK local start/end, escaped text, CRLF and alarm', () => {
  const t = bookingIcs(base);
  expect(t).toContain('DTSTART;TZID=Europe/London:20270328T120000');
  expect(t).toContain('DTEND;TZID=Europe/London:20270330T110000');
  expect(t).toContain('SUMMARY:Fishing: Test Lake\\, Kent (Swim 4)');
  expect(t).toContain('UID:abc-1@');
  expect(t).toContain('TRIGGER:-P1D');
  expect(t.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
  expect(t).toContain('Barbless\\; mats');
  expect(t.endsWith('END:VCALENDAR\r\n')).toBe(true);
});
test('ics file name is safe', () => { expect(icsFileName('K7/Q2')).toBe('everything-carp-K7Q2.ics'); });
test('ics has a Europe/London VTIMEZONE, padded hours, byte folding, address + GEO, placeholder UID domain', () => {
  const t = bookingIcs({ ...base, arriveFrom: '7:00', leaveBy: '9', address: 'Gate Lane, Testville', lat: 51.2, lng: 0.51, rules: ['•'.repeat(60) + ' · long rule with symbols ·'] });
  expect(t).toContain('BEGIN:VTIMEZONE\r\nTZID:Europe/London'); expect(t).toContain('RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU'); expect(t).toContain('TZNAME:GMT');
  expect(t).toContain('DTSTART;TZID=Europe/London:20270328T070000'); expect(t).toContain('DTEND;TZID=Europe/London:20270330T090000');
  expect(t).toContain('LOCATION:Test Lake\\, Kent\\, Gate Lane\\, Testville\\, TE5 7AA'); expect(t).toContain('GEO:51.200000;0.510000'); expect(t).toContain('@booking.everythingcarp.invalid');
  const lines = t.split('\r\n'); expect(lines.every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
  expect(lines.join('').includes('\uFFFD')).toBe(false);
  const unfolded = t.replace(/\r\n /g, ''); expect(unfolded).toContain('•'.repeat(60));
});
test('hhmm normalises', () => { expect(hhmm('7:00')).toBe('0700'); expect(hhmm('11:30')).toBe('1130'); expect(hhmm('')).toBe('1200'); expect(hhmm('9')).toBe('0900'); });
test('ics description shows times as HH:MM', () => {
  const t = bookingIcs({ ...base, arriveFrom: '7', leaveBy: '11' }).replace(/\r\n /g, '');
  expect(t).toContain('Arrive from 07:00\\, leave by 11:00');
  expect(t).not.toContain('leave by 11\\n');
});

test('.ics LOCATION is name + venue postcode only, with a directions line; contact is labelled neutrally', () => {
  const t = bookingIcs({ ...base, address: null, phone: '01632 960001' }).replace(/\r\n /g, '');
  expect(t).toContain('LOCATION:Test Lake\\, Kent\\, TE5 7AA\r\n'); expect(t).toContain('destination=TE5%207AA'); expect(t).not.toMatch(/Bailiff/); expect(t).toContain('Contact: 01632 960001');
});
