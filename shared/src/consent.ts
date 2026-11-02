// Marketing opt-in (approved by Damon 1 Nov 2026). Wording version must match private.consent_wording in migration 023.
export const MARKETING_WORDING_VERSION = 'mk-v1';
export const MARKETING_LABEL = 'Send me news and offers from Everything Carp';
export const MARKETING_SUBLINE = 'Optional. You can unsubscribe any time.';
export const MARKETING_DEFAULT = false; // never pre-ticked
export type ConsentSource = 'web' | 'app' | 'account';
/** RPC args to store consent after a booking. Only call when ticked: unticked means no marketing, nothing to store. */
export function consentArgs(ticked: boolean, source: ConsentSource): { p_opt_in: boolean; p_source: ConsentSource; p_version: string } | null {
  return ticked ? { p_opt_in: true, p_source: source, p_version: MARKETING_WORDING_VERSION } : null;
}
export const RETENTION_MONTHS = 12;
