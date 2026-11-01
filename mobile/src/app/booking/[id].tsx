import { useEffect, useState } from 'react'; import { Linking, Platform, ScrollView, Share, Text, View } from 'react-native'; import { router, useLocalSearchParams } from 'expo-router'; import QRCode from 'react-native-qrcode-svg';
import { fmt, gbp, parseRange, friendlyError, stayInfo, arriveText, leaveText, mapsUrl, telUrl, refundPreview, todayISO, bookingIcs, icsFileName } from '@shared'; import { Btn, Card, Carp, Err, H2, Loading, Muted, Ok, s, C } from '@/src/components/ui'; import { sb, withTimeout } from '@/src/lib/sb'; import { getCache, setCache } from '@/src/lib/cache'; import * as hap from '@/src/lib/haptics';
export default function Ticket() {
  const { id, new: isNew } = useLocalSearchParams<{ id: string; new?: string }>(); const [b, setB] = useState<any>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [arm, setArm] = useState(false); const [menu, setMenu] = useState(false); const [busy, setBusy] = useState(false);
  async function load() { setErr(''); const c = await getCache<any>('ticket:' + id); if (c && !b) setB(c.data); // tickets work offline at the lake
    try { const r = await withTimeout(sb().from('bookings').select('*, swims(name), venues(name,slug,cancel_free_days,cancel_after,postcode,lat,lng,data,phone_display)').eq('id', id).single()); if (r.error) throw r.error; setB(r.data); setCache('ticket:' + id, r.data); } catch (e: any) { if (!c) setErr(friendlyError(e).text); } }
  useEffect(() => { load(); }, [id]);
  if (!b) return err ? <View style={[s.screen, s.pad]}><Err text={err} onRetry={load} /></View> : <Loading text="Opening your ticket…" />;
  const [a, d] = parseRange(b.nights); const party = (b.party || []) as any[]; const st = stayInfo(b.venues); const phone = st.bailiffPhone || b.venues.phone_display;
  async function cancel() { if (!arm) { setArm(true); hap.warn(); return; } setBusy(true); try { const { data, error } = await withTimeout(sb().rpc('cancel_booking', { p_booking_id: b.id })); if (error) throw error; setMsg(data); setArm(false); hap.success(); load(); } catch (e: any) { setErr(friendlyError(e).text); } finally { setBusy(false); } }
  return <ScrollView style={s.screen} contentContainerStyle={s.pad}>
    {b.status === 'confirmed' && isNew && <Card style={{ borderWidth: 2, borderColor: C.gold }}><Carp kind="success" text="Booked! Tight lines." /><Ok testID="confirmed" text="Show this ticket to the bailiff. It works offline." /></Card>}
    {b.status === 'confirmed' && <Card style={{ alignItems: 'center' }} testID="qr"><QRCode value={`EC-TEST|${b.ref}|${b.id}`} size={200} /><Muted>Test QR ticket {b.ref}</Muted></Card>}
    <Card><H2>{b.venues.name}</H2><Text style={s.t}>{b.is_exclusive ? 'Whole lake exclusive' : b.swims.name}</Text><View testID="ticket-times" style={{ backgroundColor: C.goldSoft, borderRadius: 10, padding: 10, marginVertical: 6 }}><Text style={[s.t, { fontWeight: '700' }]}>🕛 {arriveText(a, st)}</Text><Text style={[s.t, { fontWeight: '700' }]}>🏁 {leaveText(d, st)}</Text></View><Text style={s.t}>Party: you{party.map(p => `, ${p.name} (${p.type})`).join('')}</Text>
      <Text style={s.t}>Total {gbp(b.total_pence)} · paid now {gbp(b.paid_now_pence)} (test, no money moved) · fee £0</Text><Text style={s.t}>Status: <Text testID="status" style={{ fontWeight: '800' }}>{b.status}</Text></Text></Card>
    <Card testID="ticket-rules"><H2>Venue rules</H2>{st.rules.length ? st.rules.map(r => <Text key={r} style={s.t}>• {r}</Text>) : <Muted>Ask the bailiff for the rules on arrival.</Muted>}{st.example ? <Muted>Example rules for this TEST venue.</Muted> : null}</Card>
    <Card testID="ticket-getting-there"><H2>Getting there</H2><Text style={s.t}>Gate postcode: <Text testID="ticket-postcode" style={{ fontWeight: '800' }}>{st.postcode || 'not given'}</Text></Text>
      <Btn testID="open-maps" title="Open in Maps" label={`Open ${b.venues.name} in Maps`} onPress={() => Linking.openURL(mapsUrl(b.venues.name, st.postcode, b.venues.lat, b.venues.lng))} />
      {phone ? <Btn testID="call-bailiff" kind="secondary" title={`📞 Call bailiff ${phone}`} label={`Call the bailiff on ${phone}`} onPress={() => Linking.openURL(telUrl(phone))} /> : null}
      {b.status === 'confirmed' ? <Btn testID="add-calendar" kind="secondary" title="📅 Add to calendar" label="Add this trip to your calendar" onPress={() => { const ics = bookingIcs({ id: b.id, ref: b.ref, venue: b.venues.name, swim: b.is_exclusive ? 'Whole lake' : b.swims.name, arrive: a, depart: d, arriveFrom: st.arriveFrom, leaveBy: st.leaveBy, postcode: st.postcode, phone, rules: st.rules });
        if (Platform.OS === 'web') { const u = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); const el = document.createElement('a'); el.href = u; el.download = icsFileName(b.ref); document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); } else Share.share({ title: icsFileName(b.ref), message: ics }); }} /> : null}
      <Muted>Saved on your phone, so the rules, postcode and number work with no signal. {st.example ? 'Fake test postcode and number.' : ''}</Muted></Card>
    {msg ? <Ok testID="cancel-msg" text={msg} /> : null}{err ? <Err text={err} onRetry={load} /> : null}
    {b.status === 'confirmed' && <><Muted>Free cancellation up to {b.venues.cancel_free_days} days before arrival.</Muted>
      <Btn testID="change" kind="secondary" title="Change dates" onPress={() => router.push(`/book/${b.venues.slug}?change=${b.id}&arrive=${a}`)} />
      <Btn testID="more" kind="secondary" title={menu ? 'Fewer options ▴' : 'More options ▾'} label="More booking options" onPress={() => { setMenu(!menu); setArm(false); }} />
      {menu && !arm && <Btn testID="cancel" kind="secondary" title="Cancel booking…" onPress={cancel} />}
      {arm && (() => { const r = refundPreview(a, todayISO(), b.venues.cancel_free_days, b.venues.cancel_after, b.paid_now_pence); return <Card testID="cancel-confirm" style={{ borderWidth: 2, borderColor: C.red }}>
        <H2>Cancel this booking?</H2><Text testID="refund" style={[s.t, { fontWeight: '800' }]}>{r.text}: {gbp(r.amount)} back to you{r.amount ? ' (test mode, no money moves)' : ''}</Text>
        <Muted>Your swim is released straight away for other anglers.</Muted>
        {r.canCancel ? <Btn testID="cancel-yes" kind="danger" busy={busy} title={`Yes, cancel (refund ${gbp(r.amount)})`} onPress={cancel} /> : null}
        <Btn testID="cancel-keep" title="Keep my booking" kind="secondary" onPress={() => { setArm(false); setMenu(false); }} /></Card>; })()}</>}
  </ScrollView>; }
