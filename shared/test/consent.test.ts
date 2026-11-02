import { consentArgs, MARKETING_DEFAULT, MARKETING_WORDING_VERSION, MARKETING_LABEL, RETENTION_MONTHS } from '../src/consent';
test('checkbox is off by default', () => { expect(MARKETING_DEFAULT).toBe(false); });
test('unticked stores nothing', () => { expect(consentArgs(false, 'web')).toBeNull(); });
test('ticked stores opt-in with version and source', () => { expect(consentArgs(true, 'app')).toEqual({ p_opt_in: true, p_source: 'app', p_version: MARKETING_WORDING_VERSION }); });
test('wording and retention as approved', () => { expect(MARKETING_LABEL).toBe('Send me news and offers from Everything Carp'); expect(RETENTION_MONTHS).toBe(12); });
