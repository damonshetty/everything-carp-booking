export type BookingMode = 'day_ticket' | 'members_only';
export interface Venue { id: number; slug: string; name: string; town: string | null; county: string | null; lat: number | null; lng: number | null;
  bookable: boolean; booking_mode: BookingMode; phone_display?: string | null; public_phone?: string | null; contact_phone_is_business?: boolean | null; deposit_percent: number | null; cancel_free_days: number; cancel_after: string; data?: any; }
export interface Swim { id: string; venue_id: number; lake_id: string; name: string; capacity: number; is_open: boolean; map_x: number | null; map_y: number | null; notes: string | null; }
export interface Lake { id: string; venue_id: number; name: string; exclusive_allowed: boolean; }
export interface Price { venue_id: number; swim_id: string | null; kind: 'night' | 'day' | 'guest' | 'junior'; amount_pence: number; }
export type AvailState = 'held' | 'booked' | 'blocked';
export interface Availability { hold_id: string; swim_id: string; venue_id: number; nights: string; state: AvailState; expires_at: string | null; group_id?: string | null; }
export type SwimState = 'free' | 'held' | 'booked' | 'blocked' | 'closed' | 'checking'; // checking = availability not loaded yet (never pickable)
export interface PartyMember { name: string; type: 'angler' | 'junior' | 'guest'; }
