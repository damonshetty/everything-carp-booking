# DRAFT – privacy notice (for Damon's legal decision, not legal advice)

**Status: DRAFT. Test build only. Every item marked [DAMON] needs Damon's decision, and ideally a solicitor or ICO-guidance check, before go-live.**
Code note: Damon approved the test-build opt-in and the 12-month removal on 1 Nov 2026. Whether opted-in anglers' booking names are also cleared at 12 months is still open.

## Who we are (the controller)
- Everything Carp, a partnership (partners' names to be added) [DAMON].
- Postal address: [DAMON – to add]. Email for privacy questions: [DAMON – to add]. Phone (optional): [DAMON].
- ICO registration (data protection fee) number: [DAMON – to add].

## What we use your information for, and our lawful basis
| Purpose | Data | Lawful basis (UK GDPR Art. 6) |
|---|---|---|
| Your account (sign-in, 18+ check) | email, name, age confirmation | contract (6(1)(b)); age check also legitimate interests (6(1)(f)) |
| Taking and running your booking | your name, party names (including juniors), dates, swim, amounts | contract (6(1)(b)) |
| Booking messages (confirmation, reminders) | email, booking details | contract (6(1)(b)) |
| News and offers by email, only if you tick the box | email | consent (6(1)(a)); PECR reg. 22 |
| Fraud prevention and keeping the service secure | account data and server/database logs | legitimate interests (6(1)(f)) |
| Accounts and tax records | booking dates, amounts, refs | legal obligation (6(1)(c)) |
| Bookings a venue enters itself (phone, cash, walk-in, imports) | what the venue types in | the venue is the controller; we are its processor [DAMON – venue agreement] |

## Marketing from Everything Carp
- When you book, you can tick "Send me news and offers from Everything Carp by email". It is never ticked for you, and booking works without it.
- We record when you said yes or no, the exact wording you saw, the channel (email) and whether it was on the website or the app.
- Stop any time: untick it in Account, or use the unsubscribe link in any email. It works straight away. Each link only works once and a new one is made if you opt in again.
- We don't send marketing texts. If we ever do, there will be a separate box [DAMON].

## Sharing
- **The venue you book with:** it sees your name, party names and booking details. Venues never see your marketing choice.
- **Stripe** (payments, later): it handles card details. We never see or store card numbers.
- **Supabase** (our database and hosting, processor). Region: [DAMON - confirm: London, AWS eu-west-2 (the test project's region); check the live project and Supabase's sub-processors]. International transfers: [DAMON – confirm none, or list them with safeguards].
- **Email/text provider** (later, processor): [DAMON – to name].
- We don't sell your data.

## How long we keep it
- **Booking names, party names, phone numbers and venue notes:** removed 12 months after your fishing date [DAMON: is 12 months right? shorter for venue-entered bookings?].
- **Opted-in anglers:** [DAMON – open] the test build now clears their booking names at 12 months like everyone else (safe default). Keeping them while opted in is a one-line switch if Damon wants it.
- **Dates, amounts and booking refs:** these are kept for accounts and disputes. For online bookings they **stay linked to your account and email**. [DAMON - decide: add delete-account] (there is no delete-account option in the app yet; until there is, ask us by email to delete your account). They are then deleted after the financial-records period (about 6 years; not built yet).
- **Messages queue, waitlist entries, expired holds and venue-claim logs:** removed or unlinked from you 12 months after the dates or the event (each period can be changed).
- **Venue pilot feedback (venue staff only):** only the Everything Carp team and you can read it. The written answers and the link to your account are removed 12 months after you send it [DAMON – confirm period]; the 1-5 score and yes/maybe/no answer stay, unlinked. If you delete your account, the link to you is removed straight away.
- **Marketing consent record:** kept while you're opted in, and afterwards as proof of what you chose [DAMON – how long].
- **Backups:** our database provider keeps backup copies, which are overwritten after [DAMON – N days, depends on the Supabase plan and point-in-time recovery]. Deleted data can stay in those copies until then.
- **Logs:** server and database logs are kept for [DAMON – N days].

## Your rights
You can ask us to:
- give you a copy of your data (access);
- correct it;
- delete it (erasure);
- limit how we use it (restrict);
- send it to someone else (portability).

You can also object to processing based on legitimate interests, and you can always object to marketing. Where we rely on consent, you can withdraw it at any time. Contact: [DAMON – email]. We reply within one month.

## Complaints
You have the right to complain to the Information Commissioner's Office (ICO): ico.org.uk, 0303 123 1113. We'd like the chance to sort it out first, though.

## Decisions for Damon (all DRAFT)
1. Partners' names, address, contact email and ICO number.
2. Retention periods: 12 months for personal details (shorter for venue-entered bookings?), and the financial records period (about 6 years).
3. Whether opted-in anglers' booking names are also cleared at 12 months. This is a config switch: `retention_exempt_opted_in` on/off.
4. The venue data processing agreement.
5. SMS marketing (separate box), yes or no.
6. Backup and log retention windows to state here.
