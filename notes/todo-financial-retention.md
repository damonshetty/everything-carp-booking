# TODO (tracked, NOT built): 6-year financial record deletion (reviewer S4, 5f43ced/4e57f04)
Status: open, waiting for Damon's decision on the exact period (D2). Test build only.

- What: after the personal details are removed at 12 months, booking rows still keep dates, amounts and refs, linked to the account (user_id), forever.
- Proposal: a nightly step deletes, or aggregates into monthly per-venue totals, bookings, payment events and refunds about 6 years after the end of the financial year they fall in. HMRC: partnerships keep records at least 5 years after the 31 January filing deadline.
- Needs:
  - Damon's period, for example 6 full tax years;
  - whether to aggregate or hard-delete;
  - the Stripe-side record retention (Stripe keeps its own);
  - an accountant check.
- Build when decided: a setting `retention_years_financial` (validated like the others), a step in private.run_retention() with an alerts entry on failure, a SQL test, and an update to the privacy draft.
