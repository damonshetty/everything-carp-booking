# Launch checklist (Everything Carp booking), collected 2 Nov 2026 ~05:30 GMT

This list is collected from every review note in /workspace/review-booking-cycle/*/NOTES.md and our own open items.
Everything built so far is a TEST copy only. Nothing here is done for production.
Legal points are Damon's decisions; these notes are not legal advice.

## A. Keep test-only things out of production (or disabled)
- [ ] Deploy step: set environment = 'production' on EVERY non-test project (`insert into private.settings values ('environment','production') on conflict (key) do update set value = 'production'`). Only the TEST project gets environment = 'test', set by hand (test/set_environment_test.sql). The seed refuses unless it's exactly 'test', so a seed run by mistake on prod is refused twice (environment + the five test accounts).
- [ ] Don't apply the test seed (`test/seed_test_project.sql`) anywhere real. A fresh DB has test_mode off (029), and 029's guard plus `require_test_mode()` keep it off unless environment = 'test'.
- [ ] Leave these out of the production build, or confirm they refuse (they all call require_test_mode, 029–031):
  - test_confirm_booking (confirms WITHOUT payment);
  - test_reset_onboarding;
  - test_cleanup_range and the private.test_users allowlist;
  - claim_test_venue, onb_stripe_stub, admin_save_draft (TEST-only path), and onb_finish's online path.
  - submit_venue_feedback and the venue_feedback table (pilot feedback form, 042/043; TEST venues only, calls require_test_mode). Decide before live whether the pilot form ships at all.
- [ ] Exclude the TEST venues (id >= 900000 / venues.is_test) and their fixtures from production: the 'acct_TEST_FIXTURE_*' payout rows (020), test swims, prices and bookings.
  - These real staff actions still have is_test-only behaviour and are NOT behind require_test_mode: staff_check_in / mark_paid / undo (007/008) and the venues_directory_not_bookable constraint.
- [ ] Test-login route (/api/test-login): it must not exist in production. The early version checked only the Host header (b54987c M1). It now goes through testLoginAllowed, which uses a socket stamp (local socket only), not the Host header, and it returns 404 under NODE_ENV=production (a31b103). Leave the route out of the production build, and confirm it 404s on the real deploy.
- [ ] Outbox can't send (CHECK sent_at IS NULL, no mail/SMS library). Choosing the real sending provider is Damon's decision, and so is when to switch it on.

- [ ] SEO: keep the booking app noindex,nofollow until Damon turns on indexing. ALLOW_PUBLIC_INDEXING defaults to off; INDEXABLE_VENUE_SLUGS is empty. Before that flag is flipped, Damon picks per venue: either stay noindex, with a canonical pointing at the directory listing, or be opened for indexing, with a self-canonical on the clean `/venue/{slug}` URL (no query string, bookable venues only). `/venue/{slug}/book`, checkout, account, API, waitlist, holds and date/swim query URLs stay disallowed. Never index the TEST copy.
- [ ] robots.txt vs noindex: Disallow stops a crawler fetching a URL, which saves crawl budget (needed for thin date/query URLs) but means it may never see the noindex tag, and Google can still show a bare URL from incoming links. noindex (meta + X-Robots-Tag) is what keeps a fetched page out of results. Use both where we must not appear (checkout, account, API, waitlist, holds). Do not Disallow a `/venue/{slug}` page we later want indexed. robots.txt uses `/hold$` and `/hold/` so `/holds` stays its own rule and a bare `/hold` does not over-match.
- [ ] Book now widget: the TEST mock at `/widget/demo.html` must not be copied onto everythingcarp.co.uk. Any live embed is coordinated with Carp Directory, lazy-loads the iframe on click, and is speed-checked first.


## B. Payments, refunds, venues
- [ ] Real refunds: cancel_booking only writes the note "Full refund (test mode: no money moved)" and moves no money. Wire in real refunds (Stripe) and plain cancel wording before launch (085296f S2).
- [ ] Real Stripe Connect onboarding (onb_stripe_stub is a stub with charges disabled).
- [ ] BUILD: online booking only when the venue's Stripe charges are enabled (private.venue_ready / venue_payouts.charges_enabled). Keep the 020 bookable guard and recheck triggers (venues_bookable_guard, venues_recheck_bookable on payouts/swims/prices) on production, and test them there.
- [ ] BUILD: claim verification and approval route before any real venue claims (no staff rights until verified and approved).
- [ ] **Damon:** how real venues become bookable at launch. This replaces the is_test checks in onb_finish, claim, drafts and the bookable guard.
- [ ] **Damon:** the claim verification route for real venues. Claiming has no real verification yet (b54987c M2, a31b103).
- [ ] **Damon:** confirm the waitlist decisions recorded in 016 (offer hold, venue override, reopen priority) and the 30-minute exclusive offer window (16847ea, a31b103, ba57aed/da86391).
- [ ] **Damon:** the platform/product choice raised in review 16847ea item 5.

## C. Privacy, consent, retention (UK GDPR / PECR), all Damon's decisions
- [ ] D1: controller identity: partners' names, contact address, ICO registration (fee) number. The privacy notice must not go live without these (M3).
- [ ] D2: retention periods. 12 months for personal details (and whether venue-entered details should be shorter). Financial records about 6 years (HMRC). Deleting financial records isn't built (notes/todo-financial-retention.md).
- [ ] D3: whether opted-in anglers are exempt from the 12-month removal. It's off now (025), as the reviewer recommends.
- [ ] D4: the venue data processing agreement (we're processor for diary entries and imports).
- [ ] D5: SMS marketing. If yes: its own unticked box, version and phone field.
- [ ] D6: the backup and log retention window to state in the privacy notice.
- [ ] Supabase region: confirm it, then state it in the privacy notice (it's still a [DAMON – confirm] marker).
- [ ] Account deletion: build it, or word the notice as "ask us to delete" (handled manually).
- [ ] Diary-name retention: the purge helper exists but isn't scheduled (a31b103 S4).
- [ ] Privacy notice items from 5f43ced M2/M3 and their status:
  - user_id still links booking amounts to the account;
  - backups;
  - lawful basis for each purpose;
  - ICO complaint right;
  - your rights;
  - who data is shared with (venues, Stripe, Supabase) and international transfers.
  - notes/privacy-draft-marketing-retention.md is a DRAFT.
- [ ] Earlier review SHOULDs, still to check before launch (5f43ced, 4e57f04):
  - say the channel ("by email");
  - rotate or expire the unsubscribe token;
  - the data_owner NULL-default rule (S8);
  - unsubscribe wording when the link is incomplete (N3);
  - opt-in placed above Confirm (N2).

## D. Operations
- [ ] Nightly retention: a cancel or timeout stops the whole run, and its in-transaction alert is rolled back. The admin page's 36-hour "no successful run" check is the only signal (027). Decide whether that's enough, or add an external monitor.
- [ ] lock_timeout is set for the whole run transaction (fine under cron). Note it applies to any later statements if the run is called by hand (f907ab2 N2).
- [ ] Keep booking rules in one place, in the Postgres RPCs and @ec/shared (16847ea point 1).

## Known flaky tests (noted 2026-11-02, TEST build)
- Full Playwright suite under load (3fd906d run): booking.spec "full flow … self-cancel", builder.spec "one test booking writes exactly one confirmation + one reminder", onb.spec "angler messages land in the test outbox" timed out / saw stale state. Re-running the 3 files alone: 13/13 pass. Likely outbox/confirm timing under parallel load; fix (longer polls or serial band) before launch.
- Next full run (this cycle): import.spec "clean import from XLSX" timed out waiting for "Imported 3 bookings" once; passes alone (4/4). Same load-timing family.

## Pending Damon: Contacts rules + counts (TEST DB, as of 2026-11-02)
Rules in force (test project only):
- Phones: shown only when published on the official listing/page and the water is not a club/members-only/group water. Commercial fisheries ON; council and Canal & River Trust landlines from their official page ON; their mobiles (possibly volunteers) OFF; clubs and unclear OFF. Venues can switch their own number on/off in Setup ("Show this as our public booking number", default off for new unverified numbers).
- Address: lake's own postcode; street line only where it matches the fishery's official-site address in the directory data (not house-number style); club waters postcode only.
- Owner: business/club/trading name only; anything that may be a private person goes to the protected table.
Counts:
- Phones backfilled from the directory export: 393 -> ON 287 (275 commercial + 12 council/CRT landlines), OFF 106.
- Addresses: 196 restored; 300 protected (163 club waters postcode-only, 137 unclear).
- Owners protected: 17.
- notes/contact-review-for-damon.csv: 151 rows = 137 unclear addresses + 17 owners - 3 venues with both in one row (The Old Quarry Betchworth #199, Thorney Weir #209, Llandyfan Camping & Fishing #1405). Nothing dropped. 3 owner rows (Fernhill Fishery #268, Green/Blue Lagoon Arlesey #579/#580) are club waters whose street is postcode-only by rule.
Decisions for Damon: confirm the 151 CSV rows; confirm council/CRT mobiles stay hidden; legal/fee wording still TBC.
- Run after ca9ade9 follow-up: desktop-frame.spec "desktop frame flow" and import.spec "clashes, unknown swims…" timed out under full load; both files pass alone (5/5).

## Venue sign-off name (Damon to confirm)
- [ ] Venue copy sign-off (app/lib/venueCopy.ts) is back to the placeholder "[SIGN-OFF TBC], Everything Carp". Damon must confirm the names himself (Dan or Danny?) before it is filled in, on test or live.

## Pilot feedback form (TEST, migration 042)
- [ ] venue_feedback table + submit_venue_feedback(): test_mode guarded, TEST venues only. Nothing is emailed. Only admins and the person who wrote it can read it (043). Text and user link cleared after retention_months_feedback months (placeholder 12, Damon's decision); user link nulled if the account is deleted.
