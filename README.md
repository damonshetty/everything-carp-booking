# Everything Carp — Booking Builder

A test booking build that sits alongside the Everything Carp venue directory. It is a portfolio and design/development repo: **nothing here is deployed to the live directory, and it must not take real payments.**

The product idea is a mobile-first venue finder with optional booking for venues that opt in. The stack is Next.js, an Expo app, and Supabase (see `design.md`). Card payments, if ever switched on, would go through Stripe Connect into each venue's own account; that is not live.

## What's in this repo

| Path | What it holds |
|---|---|
| `design.md` | The draft product and data-model design, including what must stay private. |
| `app/` | The Next.js web app and tests. |
| `mobile/` | The Expo / React Native app. |
| `schema.sql` and `migrations_*.sql` | Database schema and incremental migrations. |
| `test/` | SQL and fixtures for the test mode. |
| `notes/` | Launch and review notes. |

Secrets, `.env` files and backups are gitignored and are not in this repository. Tests run against a test mode and example accounts only.

See `design.md` for the full design, and `notes/LAUNCH-CHECKLIST.md` for what would have to happen before any launch.
