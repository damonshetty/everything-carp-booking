# Everything Carp — Venue Finder + Booking: Design (v1, draft)
Status: design only. Nothing deployed, no live payments, live site untouched. Mobile-first (most anglers book on phones).

## Product
iPhone/Android apps (Expo/React Native) + website: a full carp venue finder (~1,127 visible venues — prices, rules, facilities, map, nearby search, weather) with booking layered on top for venues that opt in. Card payments via Stripe Connect straight into each venue's own Stripe account. £0 booking fee for anglers.

## Stack (decided by Damon: Supabase)
- Booking database: **Supabase** (managed Postgres 15+, UK/EU region) with Supabase **Auth** (email magic link + Apple/Google sign-in), **Realtime** (websockets) for live swim availability, and **Row Level Security** on every table. Schema: `schema.sql`.
- Business logic lives in Postgres RPCs (`create_hold`, `confirm_booking`, `cancel_booking`) so app and web share one transactional path.
- Stripe Connect webhooks (later): a Supabase Edge Function, or our small TypeScript API, verifies the signature, logs the event in `payment_events` (idempotent) and calls `confirm_booking` with the service role. Card data only ever goes through Stripe Elements / PaymentSheet, and money goes to the venue's own Stripe account. Anglers pay £0 booking fee (enforced by a CHECK).
- Web: Next.js (angler site/PWA, venue dashboard, "Book now" embed for WordPress) using supabase-js. Apps: Expo (React Native) in a shared monorepo (types, supabase client, validation).
- WordPress/IONOS stays the directory only. Nothing booking-related runs there.

## Venue data sync (WordPress/GeoDirectory → app)
Source: Carp Directory handoff `/workspace/booking-handoff/` (fields.md, api-notes.md, export.php, venues.json/csv), checked on the local test copy (1.6.32). These are the reference docs. The theme rules are referenced here, not rewritten.

- Source of truth stays WordPress/GeoDirectory on everythingcarp.co.uk. Venue data is **read-only** from `ec/v1` and lands in the Supabase `venues` table (written only by the sync job using the service role). geodir/v2 is being locked down and is never used. Apps never call WordPress directly. Our sync service pulls every 15–60 min (`venues?since=`, using If-None-Match), caches the data in Postgres and serves it to apps from our API/CDN.
- **NEVER use `/wp-json/geodir/v2/places`** (or other raw GD/WP REST) because it anonymously leaks private fields: research_notes, data_gaps, source_urls, venue_id, pin_source, coords_source, nearby_towns, *_source, location_notes, phone, email and yoast_head. Locking it down (and `wp/v2/users` enumeration) is a separate theme change that needs Damon's OK.

### Custom read-only API: `/wp-json/ec/v1/` (theme `inc/app-api.php`, as proposed in api-notes.md)
| route | returns |
|---|---|
| `GET ec/v1/venues?since=<ISO>&page=` | compact list: id, slug, name, lat, lng, town, county, nation, type, badge, from-price, night yes/no, commercial rank, modified |
| `GET ec/v1/venues/<slug>` | full public record in the venues.json shape (drop `county_field`) |
| `GET ec/v1/index?v=<version>` | versioned gzipped bundle of all compact rows (first launch/offline), immutable |
| `GET ec/v1/meta` | data version, counts, categories, filter vocab, toggle states |

- GET only (`rest_pre_dispatch` rejects other methods). No user data. Bookings and other writes live in our separate authenticated service, never in WordPress.
- API key: the sync server sends a key header (`X-EC-App`). Per api-notes this is only good for analytics and blocking, not real security, so all output must be safe to publish anyway.
- Caching: the payload is held in a transient/object cache keyed by a data version. The version is bumped on `save_post_gd_place`, on trout/river option changes and on `ukfd_trout_flush`. Responses send `ETag` with `Cache-Control: public, max-age=300, stale-while-revalidate=86400` and return 304 for `If-None-Match`. The gzip `rest_pre_serve_request` hook is reused. Cloudflare in front is optional (Super Cache skips /wp-json/).
- Rate limits: a per-IP token bucket in transients, about 60 req/min for list and detail and 10/min for the index, returning 429 with `Retry-After`.
- Output is an explicit allowlist array. Never `SELECT *` into a response.

### Rules: reuse the theme functions (see fields.md "Visibility rules")
- Trout-only hiding: `ukfd_trout_and_not('d')` / `ukfd_trout_hide_on()` (option `ukfd_hide_trout_only`).
- River toggle: `ukfd_rivers_on()` (option `ukfd_show_rivers`).
- Published only: `post_status = 'publish'`.
- £0 guards: `ukfd_gbp()` (empty, 0 or negative = no price, shown as "Price not published") and `ukfd_night_ok()` (no night prices when night_fishing = no). Lake-exclusive £0 note parts are dropped (`ukfd_lx_*`).
- Status badge: `ukfd_status_badge()`.
- Commercial-first order: `ukfd_commercial_rank_sql()` / `ukfd_is_commercial_first()`.
- Noindex: the booking app is `noindex,nofollow` by default (meta + `X-Robots-Tag`). A later env flag (`ALLOW_PUBLIC_INDEXING=1` plus `INDEXABLE_VENUE_SLUGS`) can open indexing for one clean `/venue/{slug}` URL per bookable venue. While a page stays noindex, its canonical is `url` (the directory permalink). When that slug is opened for indexing, the canonical is the booking page itself (`/venue/{slug}`). Calendar dates and swim state stay in client state or a `#fragment`, never in crawlable query links. `robots.txt` disallows `/checkout`, `/account`, `/api`, `/waitlist`, `/holds`, `/hold$`, `/hold/` and query-string booking URLs.
- Changing a setting then changes the app without an app release. Our sync re-checks the null/£0 rules as a defence.

### Approved public field allowlist (from fields.md; public fields only)
- Identity: id (post_id), slug, name (post_title), url, categories (trout-fishery dropped, plus river-fishing when rivers are off), tags, about (post_content), featured_image + public attachments
- Location: lat, lng, street, street2, town (city), county (region), nation (country), postcode (zip), county_field (drop), nearest_town, neighbourhood
- Venue: venue_type (+label), booking_type, club_or_owner, water_type, lake_count, lake_names, river_name, stretch_description, open_hours, last_checked, onsite_checked, biggest_fish
- Prices (through the guards): day_per_angler, day_1rod, day_2rod, day_3rod, half_day, night_session, night_24h, night_48h, season_ticket, concession_price, guest_ticket, membership_adult, membership_junior, membership_concession, joining_fee; plus price_notes, concessions_notes, membership_notes, waiting_list, guest_notes, ticket_types (fishing_type)
- Rules: key_rules, bait_rules, tackle_rules, fish_care_rules, max_rods, max_rods_notes, max_stay, close_season, dogs, dogs_notes, trout_ticket_notes, bivvies_bbq, spectators
- Night: night_fishing, night_fishing_filter, night_fishing_notes
- Facilities: toilets, parking, cafe, tackle_shop, showers, disabled_access, disabled_pegs, bait_on_site, tackle_hire, accommodation, accommodation_types, hot_tub, hot_tub_notes, barrow_walk, payment_methods, facilities_notes, onsite_notes, match_fishing, match_calendar_url, coaching, lake_exclusive, lake_exclusive_notes, winter_open, winter_notes
- Species: species, species_tags
- Links: website, booking_url, permit_online_url, join_online_url, membership_url, facebook, social_instagram
- Offers: special_offers, offer_dates
- Derived: status_badge {slug,label}, commercial_first_rank, modified

**Never exposed (PRIVATE):** phone, email, location_notes, _search_title, featured, submit_ip, overall_rating, rating_count, mapview, mapzoom, venue_id, pin_source, coords_source, data_gaps, source_urls, source_type, source_official, research_notes, onsite_sources, hot_tub_source, nearby_towns, lake_exclusive_source, winter_source, winter_until, all private post meta (_ukfd_owner_id, _ukfd_prev_author, _ukfd_fr_hash, iawp_*, _yoast_*), and the users, newsletter, reports and stats tables. Outreach/contact-permission data (venue-growth pipeline) stays out of the app.
Free-text notes are display-only. They can contain venue phone numbers/emails or names, so never index them as contacts or extract them.

## v1 data model (see schema.sql)
- `venues`: cache of ec/v1 (id = WP post_id, slug, name, lat/lng, town/county, allowlisted `data` jsonb, badge, rank) plus our booking settings (bookable, deposit %, cancellation rule). Public read.
- `venue_payouts`: Stripe Connect account id and charges_enabled. Private, readable by the venue's own staff only.
- `venue_staff` (venue_id, user_id, role owner/staff) · `lakes` · `swims` (capacity, is_open) · `prices` (pence, always > 0, so £0 can't be stored) · `profiles`
- `holds`: **the single occupancy record**. Covers angler checkout holds (`active` with `expires_at`), venue blocks (`venue_block`/`manual`) and every booking (`converted`). Released or expired holds stop counting.
- `bookings`: ref, hold_id (unique), swim, user (null for phone/cash), source online/phone/cash, nights, party, total/paid now, booking_fee_pence = 0, status, stripe_payment_intent.
- `payment_events`: Stripe webhook log. Service role only.
- `swim_availability`: public, trigger-maintained feed of (swim, nights, state held/booked/blocked) with no personal data. This is the table Realtime broadcasts.

## Double-booking guards
- Stays are `daterange` nights `[arrive, depart)`, so leaving on the 8th and arriving on the 8th don't clash.
- `btree_gist` exclusion `holds_no_overlap (swim_id =, nights &&) WHERE status IN ('active','converted')` covers active holds and confirmed bookings (plus blocks) in one constraint. A second exclusion `bookings_no_overlap WHERE status='confirmed'` is a backstop.
- `create_hold()` RPC (security definer, one transaction): requires sign-in, validates dates, checks the swim is open and the venue bookable, releases the angler's previous hold, expires stale overlapping holds, inserts a 10-minute hold, and maps an exclusion violation to "already held or booked".
- `confirm_booking()` (service role only, from the Stripe webhook) converts the hold to a booking. An expired hold is honoured only if the constraint still allows it.
- Cleanup: `expire_stale_holds()` runs every minute via pg_cron on Supabase. The RPC also expires stale holds itself, so a late cron run can't block a swim.
- RLS: anglers see only their own holds and bookings. Staff see their venue's and can add blocks and phone/cash bookings. Angler holds can only be created via the RPC.

## Realtime: live swim availability
- Realtime is enabled on **`public.swim_availability` only** (added to the `supabase_realtime` publication, `REPLICA IDENTITY FULL` so DELETEs carry `venue_id`). The `holds`/`bookings` tables are never broadcast, so no personal data goes out.
- Client: on a venue's swim picker/calendar, load `swim_availability where venue_id = X` and subscribe to channel `venue:<id>:availability` with `postgres_changes` on `swim_availability`, filter `venue_id=eq.<id>`.
  - INSERT `held` → the swim shows **Held** (with countdown to expires_at) the moment another angler starts checkout.
  - UPDATE to `booked` → **Booked** once Stripe confirms.
  - DELETE (expired/released/cancelled) → back to **Free**.
- Verified on the test project: with RLS on, DELETE events carry only the primary key (`old.hold_id`), so clients keep a hold_id → swim map and clear by hold_id. DELETE events are not filtered by venue_id, so clients ignore unknown hold_ids.
- Clients re-fetch on reconnect/app foreground. The DB constraint remains the real guard, and Realtime is only for display.
- Venue dashboard subscribes to the same channel plus its own RLS-filtered `bookings` changes for new-booking alerts.
- Scale: one filtered channel per open venue screen. If load grows, switch to Realtime Broadcast from a trigger (`realtime.send`) per venue topic.

## Weather
Open-Meteo paid/commercial plan (free tier is non-commercial) or Met Office DataHub/Weather DataHub. Cache per ~5 km grid cell for 30–60 min. Show temp, wind, pressure trend.

## Maps
Real map tiles (MapLibre + provider such as MapTiler/Stadia, or Apple/Google maps in apps) — mockup map is a drawn placeholder.

## Open legal/business decisions (Damon & Dan)
- Supabase plan/region (UK/EU data residency) and DPA; Supabase as a data processor in the privacy policy
- Company/legal entity operating the platform
- Angler Terms, Venue Terms (incl. marketplace/agent role), cancellations & refunds liability
- Privacy policy, ICO registration fee, UK GDPR data processing roles, cookie consent
- Fee charged to venues (subscription vs per-booking Stripe application fee)
- Stripe Connect account type and who bears disputes/chargebacks
- App Store / Play developer accounts and ownership

## Mockups
mockups/*.html (static, example data, MOCKUP banner) and mockups/shots/<name>-phone.png (390px) / -desktop.png (1280px).

## Test environment (Supabase free tier)
- Project `everything-carp-booking-test` (ref mittdioszvfeaqfilute), eu-west-2 London, free plan at $0/month. Fake data only: venue 900001 "Example Lakes (TEST)", 1 lake, 3 swims, and 3 @example.com test users.
- Migrations: `booking_v1_schema` (schema.sql v1) and `advisor_fixes` (migrations_002_advisor_fixes.sql, also appended to schema.sql).
- Security-definer helpers live in the unexposed `private` schema. `create_hold`/`cancel_booking` are intentionally callable by signed-in users (the advisor WARN is accepted) and check auth.uid() internally. Anon users can't call them.
- Keys only in `.env.test` (chmod 600). Tests: `test/remote_test.sql`, Realtime listener `rt/listen.mjs`.
