import { publicContact, directionsUrl, stayInfo, stayText, freeCancelUntil, freeCancelText, STATUS, MAP_KEY, swimDetail, mapsUrl, telUrl, owed, arrivals, calendarGrid, STATE_LABEL } from '../src';
test('stay times on date picker and ticket', () => {
  const s = stayInfo({ data: { arrive_from: '12:00', leave_by: '11:00', rules_list: ['Barbless'], gate_postcode: 'TE5 7AA (example)', bailiff_phone: '01632 960101' } });
  expect(stayText('2027-03-28', '2027-03-30', s)).toBe('Arrive from 12:00 Sun 28 Mar · Leave by 11:00 Tue 30 Mar');
  expect(stayInfo(null)).toMatchObject({ arriveFrom: '12:00', leaveBy: '11:00', rules: [] });
  expect(stayInfo({ data: { rules: 'Barbless hooks; mats (example)' } }).rules).toEqual(['Barbless hooks', 'mats']);
});
test('free cancellation date shown before confirm', () => {
  expect(freeCancelUntil('2027-05-20', 7, '2027-05-01')).toBe('2027-05-13'); expect(freeCancelUntil('2027-05-05', 7, '2027-05-01')).toBeNull();
  expect(freeCancelText('2027-05-20', 7, '2027-05-01')).toBe('Free cancellation until 23:59 Thu 13 May');
});
test('status labels never say Free; icon + label; map key covers states', () => {
  expect(STATE_LABEL.free).toBe('Available'); expect(Object.values(STATUS).map(x => x.label)).not.toContain('Free');
  for (const k of MAP_KEY) expect(STATUS[k].icon.length).toBeGreaterThan(0);
});
test('swim detail: stable EXAMPLE data with all fields', () => {
  const a = swimDetail({ name: 'Swim 1 (TEST)', capacity: 2 }, '2027-01-10'), b = swimDetail({ name: 'Swim 1 (TEST)', capacity: 2 }, '2027-01-10');
  expect(a).toEqual(b); expect(a.example).toBe(true); expect(a.depth).toMatch(/ft$/); expect(a.features.length).toBe(2); expect(a.carPark).toMatch(/car park/); expect(a.catches).toHaveLength(3); expect(a.size).toMatch(/2 bivvies/);
});
test('maps and phone links', () => {
  expect(mapsUrl('X', 'TE5 7AA (example)', 52, -1)).toContain('query=52%2C-1'); expect(mapsUrl('Lake', 'WA1 1AA')).toContain('Lake%2C%20WA1%201AA'); expect(telUrl('01632 960 101')).toBe('tel:01632960101');
});
test('dashboard: arrivals, amount owed, calendar grid', () => {
  const bs: any[] = [{ id: '1', ref: 'A', nights: '[2027-02-01,2027-02-03)', status: 'confirmed', total_pence: 9000, paid_now_pence: 2700, swim_id: 's2', swims: { name: 'Swim 10' } },
    { id: '2', ref: 'B', nights: '[2027-02-01,2027-02-02)', status: 'confirmed', total_pence: 3000, paid_now_pence: 3000, swim_id: 's1', swims: { name: 'Swim 2' } },
    { id: '3', ref: 'C', nights: '[2027-02-01,2027-02-02)', status: 'cancelled', total_pence: 3000, paid_now_pence: 0, swim_id: 's1', swims: { name: 'Swim 3' } }];
  expect(arrivals(bs, '2027-02-01').map(b => b.ref)).toEqual(['B', 'A']); expect(owed(bs[0])).toBe(6300); expect(owed(bs[1])).toBe(0);
  const { dates, g } = calendarGrid([{ id: 's1' }, { id: 's2' }], [{ swim_id: 's2', nights: '[2027-02-01,2027-02-03)', state: 'booked' }, { swim_id: 's1', nights: '[2027-02-02,2027-02-03)', state: 'blocked' }], '2027-02-01', 3);
  expect(dates).toEqual(['2027-02-01', '2027-02-02', '2027-02-03']); expect(g.s2).toEqual(['booked', 'booked', 'free']); expect(g.s1).toEqual(['free', 'blocked', 'free']);
});
import { refundPreview, holdEndText } from '../src/stay';
describe('refundPreview mirrors cancel_booking', () => {
  it('full refund outside the free window', () => expect(refundPreview('2027-06-20', '2027-06-01', 7, 'deposit_kept', 1800)).toMatchObject({ amount: 1800, text: 'Full refund' }));
  it('deposit kept inside the window', () => expect(refundPreview('2027-06-05', '2027-06-01', 7, 'deposit_kept', 1800)).toMatchObject({ amount: 0, canCancel: true }));
  it('no refund rule', () => expect(refundPreview('2027-06-05', '2027-06-01', 7, 'no_refund', 1800).text).toMatch(/No refund/));
  it('full_refund rule always refunds', () => expect(refundPreview('2027-06-02', '2027-06-01', 7, 'full_refund', 900).amount).toBe(900));
  it('session started cannot cancel', () => expect(refundPreview('2027-06-01', '2027-06-01', 7, 'full_refund', 900).canCancel).toBe(false));
});
describe('holdEndText', () => { it('says what happens at 0, in UK time', () => expect(holdEndText('2027-01-10T14:05:00Z')).toBe('Held until 14:05, then the swim is released for others to book')); });

test("Damon's rule: only business-flagged venue numbers; club waters point to the website; unsure = hidden", () => {
  expect(publicContact({ booking_mode: 'day_ticket', phone_display: '01632 960001', contact_phone_is_business: true })).toEqual({ kind: 'phone', phone: '01632 960001' });
  expect(publicContact({ booking_mode: 'day_ticket', phone_display: '07700 900123' })).toEqual({ kind: 'none' });
  expect(publicContact({ booking_mode: 'day_ticket', phone_display: '07700 900123', contact_phone_is_business: null })).toEqual({ kind: 'none' });
  expect(publicContact({ booking_mode: 'members_only', phone_display: '07700 900123', contact_phone_is_business: true, data: { url: 'https://club.example' } })).toEqual({ kind: 'club', url: 'https://club.example' });
  expect(publicContact({ booking_mode: 'members_only', data: { url: 'javascript:alert(1)' } })).toEqual({ kind: 'club', url: null });
  const s = stayInfo({ postcode: null, booking_mode: 'day_ticket', phone_display: '01632 960001', data: { gate_postcode: 'SEC 1RY', bailiff_phone: '07700 900111' } });
  expect(s.postcode).toBeNull(); expect(s.bailiffPhone).toBeNull();
  expect(directionsUrl('TE5 7AA')).toBe('https://www.google.com/maps/dir/?api=1&destination=TE5%207AA'); expect(directionsUrl(null)).toBeNull();
});
