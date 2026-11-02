import { useEffect } from 'react'; import { Linking, ScrollView, Text, View } from 'react-native'; import { router, useLocalSearchParams, Stack } from 'expo-router';
import { gbp, publicContact, CLUB_CONTACT, telUrl } from '@shared'; import { Btn, Card, Err, H2, Loading, Muted, Tag, s } from '@/src/components/ui'; import { useCached } from '@/src/lib/useCached'; import { fetchVenue } from '@/src/lib/venues'; import { ago, pushRecent } from '@/src/lib/cache'; import { Weather } from '@/src/components/Weather';
export default function VenuePage() {
  const { slug, arrive, nights } = useLocalSearchParams<{ slug: string; arrive?: string; nights?: string }>(); const { data, at, err, refresh } = useCached('venue:' + slug, () => fetchVenue(slug));
  useEffect(() => { pushRecent(slug); }, [slug]);
  if (!data) return err ? <View style={[s.screen, s.pad]}><Err text={err} onRetry={refresh} /></View> : <Loading text="Loading venue…" />;
  const { venue: v, prices, swims, lakes } = data;
  if (!(v as any).is_test) return <DirectoryVenue v={v as any} />; const pk = (k: string) => prices.find(p => p.kind === k && p.swim_id == null)?.amount_pence;
  return <ScrollView style={s.screen} contentContainerStyle={s.pad}><Stack.Screen options={{ title: v.name.replace(/ \(TEST.*\)/, '') }} />
    {err && <Err text={`Offline: details saved ${at ? ago(at) : ''}. Booking needs signal.`} onRetry={refresh} />}
    <Card><H2>{v.name}</H2><Muted>{v.town}, {v.county}</Muted><View style={s.row}><Tag title={v.booking_mode === 'members_only' ? 'Members only' : 'Day ticket'} /><Tag title={`${swims.length} swims · ${lakes.length} lake${lakes.length > 1 ? 's' : ''}`} /></View></Card>
    {v.bookable ? <Btn testID="book-now" title="Book now" label="Book now: pick a swim" onPress={() => router.push(`/book/${slug}${arrive ? `?arrive=${arrive}&nights=${nights}` : ''}`)} />
      : <Card testID="call-to-book"><H2>Book by phone or email</H2><Muted>This venue doesn't take online bookings yet.</Muted>{(c => c.kind === 'phone' ? <Btn title={`Call ${c.phone}`} label={`Call to book on ${c.phone}`} onPress={() => Linking.openURL(telUrl(c.phone))} /> : c.kind === 'club' ? <Btn testID="club-contact" title={CLUB_CONTACT} onPress={() => c.url && Linking.openURL(c.url)} /> : <Muted testID="contact-none">No public booking number listed yet</Muted>)(publicContact(v))}</Card>}
    <Card style={{ marginTop: 12 }}><H2>Prices</H2><Text style={s.t}>Night {gbp(pk('night'))}{pk('day') ? ` · Day ${gbp(pk('day'))}` : ''}</Text>{pk('junior') ? <Text style={s.t}>Junior {gbp(pk('junior'))} · Guest {gbp(pk('guest'))}</Text> : null}<Text style={s.t}>Booking fee: £0, always</Text>
      <Muted>{v.deposit_percent ? `${v.deposit_percent}% deposit online, rest at the venue. ` : ''}Free cancellation up to {v.cancel_free_days} days before arrival.</Muted></Card>
    <Weather lat={(v as any).lat} lng={(v as any).lng} />
  </ScrollView>; }

const P: [string, string][] = [['day_per_angler', 'Day'], ['day_1rod', 'Day, 1 rod'], ['day_2rod', 'Day, 2 rods'], ['half_day', 'Half day'], ['night_session', 'Night session'], ['night_24h', '24 hours'], ['night_48h', '48 hours'], ['season_ticket', 'Season'], ['membership_adult', 'Membership (adult)'], ['membership_junior', 'Membership (junior)'], ['guest_ticket', 'Guest ticket']];
// Real directory venue: public listing facts only. Never fake availability; booking is off in TEST.
function DirectoryVenue({ v }: { v: { name: string; town: string; county: string; postcode: string | null; data: any } }) { const d = v.data || {}; const pr = d.prices_gbp || {};
  const online = d.booking_url || d.permit_online_url; const rows = P.filter(([k]) => typeof pr[k] === 'number' && pr[k] > 0);
  return <ScrollView style={s.screen} contentContainerStyle={s.pad}><Stack.Screen options={{ title: v.name }} />
    <Card><H2>{v.name}</H2><Muted>{[v.town, v.county, v.postcode].filter(Boolean).join(', ')}</Muted>
      <View style={s.row}>{d.status_badge?.label ? <Tag title={d.status_badge.label} tone={['closed', 'partial'].includes(d.status_badge.slug) ? 'held' : 'free'} /> : null}{d.venue_type_label ? <Tag title={d.venue_type_label} /> : null}{d.night_fishing_filter ? <Tag title={`Night fishing: ${d.night_fishing_filter}`} /> : <Tag title="Night fishing: unknown" />}</View></Card>
    {online ? <Btn testID="official-book" title="Book on the official site" label="Book on the venue's official site (opens browser)" onPress={() => Linking.openURL(online)} />
      : <Card testID="call-to-book"><H2>Call to book</H2><Muted>Online booking isn't available for this venue. Contact details are on its official listing.</Muted></Card>}
    {d.url ? <Btn testID="listing" kind="secondary" title="Open full listing" label="Open the full listing on Everything Carp" onPress={() => Linking.openURL(d.url)} /> : null}
    <Card style={{ marginTop: 12 }}><H2>Prices</H2>{rows.length ? rows.map(([k, l]) => <Text key={k} style={s.t}>{l} £{pr[k]}</Text>) : <Text style={s.t} testID="no-price">Prices not published</Text>}
      {d.price_notes ? <Muted>{d.price_notes}</Muted> : null}</Card>
    {d.about ? <Card><H2>About</H2><Text style={s.t}>{d.about}</Text></Card> : null}
    {d.species?.length ? <Card><H2>Species</H2><Muted>{[].concat(d.species).join(', ')}</Muted></Card> : null}
    <Muted>Listing facts from Everything Carp{d.last_checked ? `, last checked ${String(d.last_checked).slice(0, 10)}` : ''}. Not bookable in this TEST app.</Muted>
  </ScrollView>; }
