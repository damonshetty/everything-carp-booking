# Everything Carp booking: improvements and findings, 1 Nov 2026

Test build only. Nothing deployed, no payments, nobody contacted, everythingcarp.co.uk untouched.

## 1. What changed today (reviewer leftovers)

Expo app (`mobile/`, served from `dist-web` on :8081 and in the :8090 frame):
- **Timing readout** ("shown in 520 ms", "· 337 ms") now only shows in dev builds (`__DEV__`). Same on the Next app (:3100) in production.
- **Example swim data hidden**: the swim sheet says "The venue hasn't added details for this swim yet." In the test build there is a "Show example details (test build only)" button; outside TEST_MODE it does not exist. Real venue notes still show.
- **Payment placeholder notice**: already on the hold screen (dashed "PAYMENT PLACEHOLDER" box + red TEST banner). Checked by test.
- **Weather**: placeholder removed. New `Weather` card uses Open-Meteo (free, no key) and is hidden entirely if there are no coordinates or the call fails. Next app: placeholder card removed.
- **Map tab icon**: already a drawn SVG pin (fixed in the MUST round); confirmed rendering.
- **Find filters**: 3 quick chips (Near me, Night fishing, Book online) + a "Filters" chip that opens a sheet (Type of water; Night fishing: Any / Allowed / Day only / Not stated yet). The chip shows a count, e.g. "Filters (1)". Clear filters button.
- **Month calendar sheet**: "📅 Other dates: open calendar" under the date strip. Month grid, up to 12 months ahead, past days disabled, 46px cells.
- **Hold timer**: now says "Held until 14:05, then the swim is released for others to book" (UK time), and a live-region alert at under 2 and under 1 minute. After expiry: "This hold has ended and the swim was released."
- **Cancel booking**: moved behind "More options ▾". Cancel opens a confirm card showing the refund (e.g. "Full refund: £18.00 back to you" or "The venue keeps the deposit: £0") using `refundPreview`, which mirrors the database `cancel_booking` rule. Buttons: "Yes, cancel (refund £X)" / "Keep my booking".
- **Swim map accessibility**: Expo map already had per-swim labels; Next app SVG now has `role="group"` + label, and each peg is a focusable button labelled "Swim 3, available" with Enter/Space support.

Shared (`shared/src/stay.ts`): `refundPreview()`, `holdEndText()` + 6 unit tests.

## 2. Tests

- Jest (shared + mobile): 21/21 pass (was 15; +6).
- TypeScript: clean.
- Playwright: 31/31 pass (was 26), incl. new `nov1-ui.spec.ts` (2) and `nov1-edge.spec.ts` (3). Older specs updated for the new cancel menu, hidden example data and quick chips.
- New edge tests (test Supabase project only):
  - create_hold refuses anon, hold lengths 0/21/-5, past arrival, depart = arrive, unknown swim.
  - RLS: anon reads 0 holds/bookings; angler B can't read angler A's hold; public `swim_availability` rows carry no user id.
  - Realtime: B's subscription saw A's hold INSERT in ~0.4 s; B's overlapping hold blocked (23P01); back-to-back stay (A leaves the morning B arrives) allowed; the 1-minute hold's DELETE arrived at ~80 s (pg_cron each minute); B could then hold the swim.

### Supabase advisors (test project)
- Security: 11 WARN "signed-in users can execute SECURITY DEFINER function" (create_hold, cancel_booking, staff_*, import_*, test_confirm_booking). These are intended RPCs, each checks `auth.uid()`/staff inside; tests confirm anon and other users are refused. Before launch: drop `test_confirm_booking` entirely and consider moving staff/import RPCs behind an Edge Function.
- Security: "Leaked password protection disabled" (Auth setting). Turn on before launch (may need a paid plan). Not changed today.
- Performance: 10 INFO "unused index" (search/import indexes). Expected on a quiet test DB; keep.
- No RLS-disabled tables, no exposed private schema.

## 3. Venue SMS alerts with YES/NO reply (design outline)

Goal: owner gets a text for new bookings / cancellations / tomorrow's arrivals, and can reply YES or NO to approve bookings at "approval-required" venues.

- **Provider**: Twilio or Vonage (UK ~3–5p per text each way, ~£1/month number). Check live prices before choosing. Use a UK long number (2-way); alphanumeric sender IDs can't receive replies.
- **Venue settings**: `sms_enabled`, `owner_mobile` (E.164, verified by a 6-digit code first), `approval_mode` ('auto' | 'reply'), quiet hours (e.g. 21:00–07:00, queue non-urgent texts), daily cap.
- **Tables**: `sms_outbox` (id, venue_id, booking_id, kind, body, short_code, status, provider_id, sent_at, cost_pence) and `sms_inbox` (from, body, received_at, matched_booking_id, action, raw). Private schema, RLS staff-only read.
- **Flow (approval venues)**: booking created as `pending_venue` (swim still held, so no double-book) → text: "EC: New booking K7Q2. Swim 4, Fri 6–Sun 8 Nov, J. Smith, £60 (£18 paid). Reply YES K7Q2 or NO K7Q2." → provider webhook → Edge Function verifies the provider signature, checks the sender is that venue's verified number, parses `YES|Y|OK` / `NO|N` + code (code optional if only one pending) → calls `private.venue_decide(booking, decision)` → booking confirmed/declined, angler notified by push/email, Realtime updates the dashboard.
- **Timeouts**: if no reply in e.g. 4 h (or before arrival, whichever sooner), auto-decline with full refund, or auto-confirm, per venue setting. Remind once at 2 h.
- **Safety**: unknown sender → ignore + log; wrong code → reply "Code not found"; STOP handled by provider; never put angler phone numbers in texts; replies are idempotent (second YES is a no-op).
- **Cost control**: push notification + email by default (free); SMS opt-in or part of a paid venue tier; monthly cost shown in the dashboard.
- **Needs Damon's yes**: provider account, number purchase, who pays for texts, wording, PECR/consent text.

## 4. Pre-launch checklist

Legal/business (Damon's decisions): company + D-U-N-S; Terms for anglers and venues; privacy policy; ICO registration; data retention periods; Supabase region (eu-west-2 London) + DPA; venue fee model.
Payments: Stripe Connect Express live account; venue onboarding; webhook → `private.confirm_booking`; refunds via Stripe; remove `test_confirm_booking` and TEST_MODE; no raw card data ever (Stripe Payment Sheet/Checkout only).
Security: enable leaked password protection; review the 11 SECURITY DEFINER RPCs; rate limits on holds per user/IP; Auth redirect URLs for magic links; rotate test keys; separate prod project.
Data: hide example data (done in UI; also drop example fields from DB); venues fill swim details/photos; real venues only bookable once they sign up (trigger already enforces).
Apps: Apple Developer (£79/yr) + Google Play ($25); EAS builds; TestFlight + internal track with Dan and pilot venues; store listings, privacy labels, Google Maps key for Android.
Ops: monitoring/alerts; backups (Supabase PITR on paid plan); support email; status of pg_cron job; load test search + holds.
Content: "Book now" widgets on everythingcarp.co.uk coordinated with Carp Directory (never edit the live site ourselves); llms.txt mention of booking only after go-live.

## 5. Ideas to beat Swimbooker and GoCatch

1. **Directory-wide reach on day one**: 1,000+ venues searchable already; "Call to book" / "Book on official site" for non-members, real booking for members. Anglers have one app for every water; a venue joining just flips a switch.
2. **Owner text-to-confirm + today's arrivals**: venues run their day from SMS and a one-screen dashboard (check in, mark paid, undo). Huge for small fisheries that live on the phone.
3. **Ticket that works with no signal**: rules, gate postcode, bailiff call button, QR, all offline. Add Wallet pass + calendar invite next.
4. **£0 angler fee, money straight to the venue** (Stripe Connect): headline it on every price.
5. **Waitlist for booked swims**: "Tell me if Swim 4 frees up" using the Realtime feed we already have; first to tap gets a 10-minute hold.
6. **Smart swim picks**: wind direction from Open-Meteo + swim aspect → "into the wind" badge.
7. **Catch reports tied to bookings**: after the stay, one-tap catch log feeds the swim sheet's "recent catches" (real data replaces example data).
8. **Import from other systems** (already built): a switching venue uploads its export and is live the same day.
9. **Accessibility first**: 44–48px targets, screen-reader labels, colour + icon + word statuses; competitors are weak here.
10. **Group/club trips**: whole-lake exclusive already works; add split payments per angler.

Best 3 for now: owner SMS text-to-confirm, swim waitlist via Realtime, offline ticket + Wallet pass.
