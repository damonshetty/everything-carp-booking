# Next as the public web site (TEST copy only)

Status: trial on the test copy. **Damon makes the final platform call.** Nothing live has changed.

## Rules stay where they are
- Booking rules stay in the database (overlap exclusion, holds, waitlist order, deposits, outbox) and in the shared package (`@shared`: texts, search, prices). Next and Expo are thin screens over the same RPCs.

## Screens Next was missing, and what was done
| Screen | Before | Now on Next |
|---|---|---|
| Waitlist list / claim / leave | Expo only | `/bookings` waitlist card (my_waitlist, claim_waitlist → /hold/:id, leave_waitlist, shared texts) |
| Join waitlist on a held/booked swim | Expo only | `/venue/[slug]/book` "Join the waitlist" (join_waitlist) |
| Staff confirm box | already on Next | dates now shown in angler's offer text, en-GB |
| Import | already on Next | unchanged |
| Onboarding wizard, admin draft, outbox, diary | new this cycle | `/onboarding`, `/admin/setup`, `/outbox`, dashboard diary card |

## Addresses kept
Same: `/`, `/map`, `/venue/:slug`, `/hold/:id`, `/bookings`, `/bookings/:id`, `/account`, `/dashboard`, `/login`.
Permanent (308) redirects from old Expo web URLs: `/book/:slug` → `/venue/:slug/book` (query kept), `/booking/:id` → `/bookings/:id`, `/auth` → `/login`.

## Checks
Black/gold header and buttons, 44px tap targets, no sideways scroll at 390px (tests/nextweb.spec.ts). Lighthouse accessibility 100 on :3100 and :8081.
