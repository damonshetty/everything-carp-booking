import { offerLeftText, freedAgoText, queueText, waitMissText, WAITLIST_HOW, VENUE_CLOSED_TEXT, venueClosedText, nightsText } from '../src';
const now = Date.parse('2027-01-01T12:00:00Z');
test('waitlist copy', () => {
  expect(WAITLIST_HOW).toMatch(/order people joined.*30 minutes/);
  expect(offerLeftText('2027-01-01T12:25:00Z', now)).toBe('Yours for 25 more min.'); expect(offerLeftText('2027-01-01T11:59:00Z', now)).toBe('Your turn is ending now.');
  expect(freedAgoText('2027-01-01T11:53:00Z', now)).toBe('Freed 7 min ago'); expect(freedAgoText('2027-01-01T12:00:10Z', now)).toBe('Freed just now'); expect(freedAgoText('2027-01-01T10:30:00Z', now)).toBe('Freed 1 h 30 min ago');
  expect(queueText(1)).toMatch(/first/); expect(queueText(3)).toBe("You're number 3 in the queue.");
  expect(waitMissText('taken')).toBe("Someone else got there first. You're still on the list.");
});
test('venue-closed wording', () => { expect(VENUE_CLOSED_TEXT).toBe("The venue has closed these dates, so your turn was cancelled. You're still on the list."); });
test('venue-closed note carries the dates', () => {
  expect(venueClosedText('2027-05-19', '2027-05-21')).toBe("The venue has closed these dates (19–21 May), so your turn was cancelled. You're still on the list.");
  expect(nightsText('2027-05-30', '2027-06-01')).toBe('30 May–1 Jun'); expect(waitMissText('venue_closed')).toBe(VENUE_CLOSED_TEXT);
});
