import type { Price, PartyMember } from './types';
/** Mirrors public.test_confirm_booking pricing. Booking fee is always £0. */
export function quote(prices: Price[], nights: number, party: PartyMember[], opts: { swims?: number; exclusive?: boolean; depositPercent?: number | null } = {}) {
  const pr = (k: Price['kind']) => prices.find(p => p.kind === k && p.swim_id == null)?.amount_pence || 0;
  const anglers = 1 + party.filter(x => x.type === 'angler').length, juniors = party.filter(x => x.type === 'junior').length, guests = party.filter(x => x.type === 'guest').length;
  const swims = opts.exclusive ? Math.max(1, opts.swims || 1) : 1;
  const nightUnits = opts.exclusive ? swims + anglers - 1 : anglers;
  const lines = [{ label: `${opts.exclusive ? swims + ' swims' : 'Swim'} × ${nights} night${nights === 1 ? '' : 's'}${anglers > 1 ? ` (${anglers} anglers)` : ''}`, pence: nights * pr('night') * nightUnits }];
  if (juniors) lines.push({ label: `Juniors × ${juniors}`, pence: nights * pr('junior') * juniors });
  if (guests) lines.push({ label: `Guests × ${guests}`, pence: nights * pr('guest') * guests });
  const total = lines.reduce((a, l) => a + l.pence, 0); const pct = opts.depositPercent ?? 100; const payNow = Math.ceil(total * pct / 100);
  return { lines, fee: 0, total, payNow, payOnArrival: total - payNow, anglers, juniors, guests };
}
