// The ONLY way Next shows a venue contact: business-flagged venue number, or "Contact the club through its website" for club waters.
import { publicContact, CLUB_CONTACT, telUrl, type ContactVenue } from '@shared';
export function VenueContact({ v, prefix = 'Call', testId = 'contact-link' }: { v: ContactVenue; prefix?: string; testId?: string }) {
  const c = publicContact(v);
  if (c.kind === 'phone') return <a className="btn sec" data-testid={testId} href={telUrl(c.phone)}>{prefix} {c.phone}</a>;
  if (c.kind === 'club') return c.url ? <a className="btn sec" data-testid="club-contact" href={c.url} target="_blank" rel="noopener nofollow">{CLUB_CONTACT}</a> : <span className="muted" data-testid="club-contact">{CLUB_CONTACT}</span>;
  return <span className="muted" data-testid="contact-none">No public booking number listed yet</span>;
}
