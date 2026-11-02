// Marketing opt-in. Damon approved the TEST-build opt-in and 12-month removal on 1 Nov 2026; whether opted-in anglers' booking names are also cleared at 12 months is still open (Damon to decide).
export const MARKETING_WORDING_VERSION = 'mk-v2';
export const MARKETING_LABEL = 'Send me news and offers from Everything Carp by email';
export const MARKETING_CHANNEL = 'email'; // SMS would need its own unticked box and wording (Damon's decision)
export const CONSENT_SAVE_FAILED = "Couldn't save your news choice. You can set it in Account.";
export const UNSUB_INCOMPLETE = 'This link is incomplete. Turn off news in Account.';
export const MARKETING_SUBLINE = 'Optional. You can unsubscribe any time.';
export const MARKETING_DEFAULT = false; // never pre-ticked
export type ConsentSource = 'web' | 'app' | 'account';
/** RPC args to store consent after a booking. Only call when ticked: unticked means no marketing, nothing to store. */
export function consentArgs(ticked: boolean, source: ConsentSource): { p_opt_in: boolean; p_source: ConsentSource; p_version: string } | null {
  return ticked ? { p_opt_in: true, p_source: source, p_version: MARKETING_WORDING_VERSION } : null;
}
export const RETENTION_MONTHS = 12;
