import { bookingIcs, icsFileName } from '../src';
const base = { id: 'abc-1', ref: 'K7Q2', venue: 'Test Lake, Kent', swim: 'Swim 4', arrive: '2027-03-28', depart: '2027-03-30', arriveFrom: '12:00', leaveBy: '11:00', postcode: 'TE5 7AA', phone: '01632 960101', rules: ['Barbless; mats'], stamp: new Date('2027-01-01T00:00:00Z') };
test('ics has UK local start/end, escaped text, CRLF and alarm', () => {
  const t = bookingIcs(base);
  expect(t).toContain('DTSTART;TZID=Europe/London:20270328T120000');
  expect(t).toContain('DTEND;TZID=Europe/London:20270330T110000');
  expect(t).toContain('SUMMARY:Fishing: Test Lake\\, Kent (Swim 4)');
  expect(t).toContain('UID:abc-1@');
  expect(t).toContain('TRIGGER:-P1D');
  expect(t.split('\r\n').every(l => l.length <= 75)).toBe(true);
  expect(t).toContain('Barbless\\; mats');
  expect(t.endsWith('END:VCALENDAR\r\n')).toBe(true);
});
test('ics file name is safe', () => { expect(icsFileName('K7/Q2')).toBe('everything-carp-K7Q2.ics'); });
