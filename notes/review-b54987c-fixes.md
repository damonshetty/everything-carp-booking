# Fixes for review b54987c (TEST copy only)

- M1 (commit f4f1222): test-login 404s unless ENABLE_TEST_LOGIN=1, NODE_ENV is not production and the real socket address is loopback. :3100, :8081, :8090 bind 127.0.0.1.
- M2 (migration 020 + onboarding/admin UI): claims stay pending. They are approved by an admin (/admin/setup) or by a code. The code is a STUB: it goes to claim_code_outbox for the venue's published phone and is never sent. Nothing public changes while pending. Existing staff are not upgraded to owner. venue_claim_log records who did what and when.
- M3: bookable needs payouts with charges enabled, at least one swim and a price (DB trigger). Online finish without them shows a "payouts switched on" message.
- S1: drafts need source_url + checked_at. The card says "Everything Carp prepared a draft" and "From your website, checked <date>".
- S2: middleware.ts 404s /admin/* unless am_i_admin is true for the token in the ec-at cookie. noindex on /admin, /onboarding, /outbox (also /dashboard, /login, /account, /hold).
- S3: confirmation text uses the venue's arrive_from / leave_by.
- S4: the field is now "Lead angler (adult) name". Staff of other venues can't read it (DB test).
- S5: main padding = nav height + safe-area + gap. Desktop 1366px shots: app/shots/onb-desk-*.png.
- S6: mascot in every Next header. S7: chips are "Book here (TEST)" and "Own booking website". S8: per-route title/description.
- N1 "Night price: not published". N2 "£25.00 a night" plus a deposit example. N3 the draft marks lakes as new / same / different. N4 two-session deadlock test (test/deadlock_019_*).

## For Damon to decide (legal / privacy, not decided here)
- Retention of diary names: PROPOSAL only, private.purge_diary_names(months) exists and is NOT scheduled. Suggested: delete names 12 months after the stay. The retention period and the privacy-notice wording ("we store the lead adult angler's name the venue types in, to manage the booking, deleted N months after the stay") are your call.
- How real claims get verified (which published contact, who at Everything Carp approves), and the real sending provider: not built. The code route stays an outbox stub.
