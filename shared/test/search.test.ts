import { postcodeKind, searchArgs, cluster, hitPrice, geocodePostcode } from '../src';
test('postcode detection', () => { expect(postcodeKind('WA1')).toBe('outward'); expect(postcodeKind('wa1 1aa')).toBe('full'); expect(postcodeKind('NG23 6EQ')).toBe('full'); expect(postcodeKind('Kent')).toBeNull(); expect(postcodeKind('SW1A')).toBe('outward'); });
test('args carry filters and location', () => { const a = searchArgs(' Kent ', { mode: 'day_ticket', night: 'yes', bookOnline: true }, { lat: 1, lng: 2, label: 'x' });
  expect(a).toMatchObject({ q: 'Kent', p_mode: 'day_ticket', p_night: 'yes', p_book_online: true, p_lat: 1, p_lng: 2 }); });
test('cluster groups nearby pins', () => { const c = cluster([{ id: 1, lat: 51.01, lng: 0.01 }, { id: 2, lat: 51.02, lng: 0.02 }, { id: 3, lat: 54, lng: -6 }], 0.5);
  expect(c.length).toBe(2); expect(c.find(x => x.count === 2)).toBeTruthy(); });
test('price label never shows £0/null', () => { expect(hitPrice({ day_price: null, night_price: null } as any)).toBe('Price not published'); expect(hitPrice({ day_price: 10 } as any)).toBe('Day £10'); });
test('geocode uses postcodes.io outcodes', async () => { let url = ''; const w = await geocodePostcode('wa1', async (u) => { url = u; return { ok: true, json: async () => ({ result: { latitude: 53.39, longitude: -2.57, outcode: 'WA1' } }) }; });
  expect(url).toBe('https://api.postcodes.io/outcodes/WA1'); expect(w).toEqual({ lat: 53.39, lng: -2.57, label: 'WA1' }); });
