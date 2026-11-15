import { indexEnvFrom, isIndexablePath, robotsTag, directoryListingUrl, venueCanonical, bookStateFromParams, hrefHasBookingQuery } from '../src/seo';
const off = indexEnvFrom('0', 'example-lakes-test');
const on = indexEnvFrom('1', 'example-lakes-test, other-water');
const listing = 'https://everythingcarp.co.uk/lakes/example-lakes/';

test('indexing is off by default, even for a listed bookable slug', () => {
  expect(off.allow).toBe(false);
  expect(isIndexablePath('/venue/example-lakes-test', '', off, true)).toBe(false);
  expect(robotsTag(false)).toBe('noindex, nofollow');
});

test('when the flag is on, only a clean, bookable /venue/{slug} on the list is indexable', () => {
  expect(isIndexablePath('/venue/example-lakes-test', '', on, true)).toBe(true);
  expect(isIndexablePath('/venue/example-lakes-test', '', on, false)).toBe(false);
  expect(isIndexablePath('/venue/example-lakes-test/', '', on, true)).toBe(false);
  expect(isIndexablePath('/venue/example-lakes-test/book', '', on, true)).toBe(false);
  expect(isIndexablePath('/venue/example-lakes-test', '?arrive=2027-03-01', on, true)).toBe(false);
  expect(isIndexablePath('/venue/not-listed', '', on, true)).toBe(false);
  expect(isIndexablePath('/', '', on, true)).toBe(false);
  expect(robotsTag(true)).toBe('all');
});

test('canonical is the directory permalink when noindex, and self when indexable', () => {
  expect(directoryListingUrl({ url: listing })).toBe(listing);
  expect(directoryListingUrl({ url: 'javascript:alert(1)' })).toBeNull();
  expect(directoryListingUrl({ url: '/relative' })).toBeNull();
  expect(directoryListingUrl(null)).toBeNull();
  expect(venueCanonical(false, 'example-lakes-test', listing)).toBe(listing);
  expect(venueCanonical(true, 'example-lakes-test', listing)).toBe('/venue/example-lakes-test');
  expect(venueCanonical(true, 'example-lakes-test', null)).toBe('/venue/example-lakes-test');
  expect(venueCanonical(false, 'example-lakes-test', null)).toBeNull();
});

test('book state prefers the hash over the query string', () => {
  const s = bookStateFromParams('#arrive=2027-06-01&nights=3&change=abc', '?arrive=2027-01-01&nights=1', '2027-12-01');
  expect(s).toEqual({ arrive: '2027-06-01', nights: 3, change: 'abc' });
  expect(bookStateFromParams('', '?arrive=2027-01-02&nights=2', '2027-12-01').arrive).toBe('2027-01-02');
  expect(bookStateFromParams('', '', '2027-12-01').arrive).toBe('2027-12-01');
});

test('crawlable date/swim state is only the query string, not a hash', () => {
  expect(hrefHasBookingQuery('/venue/x/book?arrive=2027-03-01&nights=2')).toBe(true);
  expect(hrefHasBookingQuery('/venue/x/book?change=abc&arrive=2027-03-01')).toBe(true);
  expect(hrefHasBookingQuery('/venue/x/book#arrive=2027-03-01&change=abc')).toBe(false);
  expect(hrefHasBookingQuery('/venue/x/book')).toBe(false);
  expect(hrefHasBookingQuery('/login?next=%2Fvenue%2Fx%2Fbook')).toBe(false);
});
