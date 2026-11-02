import { sb } from './sb'; import type { Venue, Price, Lake, Swim } from '@shared'; import { VENUE_COLS } from '@shared';
export const fetchVenues = async () => { const [v, p] = await Promise.all([sb().from('venues').select('id,slug,name,town,county,lat,lng,bookable,booking_mode,public_phone,contact_phone_is_business,data,deposit_percent,cancel_free_days,cancel_after').eq('is_test', true).order('name'), sb().from('prices').select('venue_id,swim_id,kind,amount_pence')]);
  if (v.error) throw v.error; return { venues: (v.data || []) as Venue[], prices: (p.data || []) as Price[] }; };
export const fetchVenue = async (slug: string) => { const v = await sb().from('venues').select(VENUE_COLS).eq('slug', slug).single(); if (v.error) throw v.error;
  const [l, s, p] = await Promise.all([sb().from('lakes').select('*').eq('venue_id', v.data.id).order('name'), sb().from('swims').select('*').eq('venue_id', v.data.id).order('name'), sb().from('prices').select('*').eq('venue_id', v.data.id)]);
  return { venue: v.data as Venue, lakes: (l.data || []) as Lake[], swims: (s.data || []) as Swim[], prices: (p.data || []) as Price[] }; };
export const nightPrice = (prices: Price[], id: number) => prices.find(p => p.venue_id === id && p.kind === 'night' && p.swim_id == null)?.amount_pence;
