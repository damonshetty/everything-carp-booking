// Venue-facing copy that needs Damon's decision. Everything in [… TBC] is a placeholder: fee wording, the approval-time
// promise and the sign-off are Damon's calls, so they are shown clearly marked until he replaces them. Do not reword them in code.
export const VENUE_COPY = {
  fee: '[FEE WORDING TBC] Free for venues during the pilot. No fees for anglers.',
  approval: 'We aim to approve within [APPROVAL TIME TBC].',
  signoff: 'Damon and Danny, Everything Carp', // TEST only: Damon to confirm before anything goes live
  contact: '[CONTACT TBC]',
  callLabel: 'Book a 10-minute call',
  callLink: '[CALL LINK TBC]', // not a real URL yet; nothing is booked or sent from this build
  whoWeAre: 'Everything Carp is a UK carp fishing site. We list carp venues so anglers can find them, check prices and, where the venue wants it, book a swim online.',
};
export const isPlaceholder = (s: string) => /\[[A-Z ]+ TBC\]/.test(s);
// Plain-English cancellation rule as the angler sees it.
export const policyPreview = (days: number, after: string, dep?: number | null) => after === 'full_refund' ? 'Anglers can cancel at any time before arrival and get all their money back.'
  : (days > 0 ? `Anglers can cancel up to ${days} day${days !== 1 ? 's' : ''} before arrival and get all their money back. After that, ` : 'Once booked, ')
    + (after === 'deposit_kept' ? `you keep the deposit${dep ? ` (${dep}% of the price)` : ''} and they get the rest back.` : 'they get no refund.');
