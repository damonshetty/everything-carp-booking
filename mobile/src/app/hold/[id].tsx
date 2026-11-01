import { useEffect, useState } from 'react'; import { ScrollView, Text, View, Pressable } from 'react-native'; import { router, useLocalSearchParams } from 'expo-router'; import AsyncStorage from '@react-native-async-storage/async-storage';
import { countdown, fmt, gbp, nightsBetween, parseRange, quote, friendlyError, PartyMember, freeCancelText, todayISO, stayInfo, stayText, holdEndText } from '@shared'; import { Btn, Card, Chip, Err, Field, H2, Muted, s, C, Loading } from '@/src/components/ui';
import { sb, withTimeout, TEST_MODE } from '@/src/lib/sb'; import * as hap from '@/src/lib/haptics';
export default function Hold() {
  const { id } = useLocalSearchParams<{ id: string }>(); const [h, setH] = useState<any>(null); const [group, setGroup] = useState<any[]>([]); const [v, setV] = useState<any>(null); const [prices, setPrices] = useState<any[]>([]);
  const [party, setParty] = useState<PartyMember[]>([]); const [nm, setNm] = useState(''); const [ty, setTy] = useState<PartyMember['type']>('guest'); const [now, setNow] = useState(Date.now()); const [err, setErr] = useState<{ text: string; retry: boolean } | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  async function load() { setErr(null); try { const { data, error } = await withTimeout(sb().from('holds').select('*, swims(name)').eq('id', id).single()); if (error) throw error; setH(data);
    const [g, vv, pp] = await Promise.all([data.group_id ? sb().from('holds').select('*, swims(name)').eq('group_id', data.group_id) : Promise.resolve({ data: [] }), sb().from('venues').select('*').eq('id', data.venue_id).single(), sb().from('prices').select('*').eq('venue_id', data.venue_id).is('swim_id', null)]);
    setGroup((g as any).data || []); setV(vv.data); setPrices(pp.data || []); } catch (e: any) { setErr(friendlyError(e)); } }
  useEffect(() => { load(); }, [id]);
  if (!h || !v) return err ? <View style={[s.screen, s.pad]}><Err text={err.text} onRetry={load} /></View> : <Loading text="Getting your hold…" />;
  const [a, d] = parseRange(h.nights); const n = nightsBetween(a, d); const q = quote(prices, n, party, { exclusive: group.length > 0, swims: group.length, depositPercent: v.deposit_percent });
  const cd = countdown(h.expires_at, now); const expired = h.status !== 'active' || cd.left === 0;
  async function confirm() { setBusy(true); setErr(null);
    try { const { data, error } = await withTimeout(sb().rpc('test_confirm_booking', { p_hold_id: h.id, p_party: party }), 10000); if (error) throw error;
      const ch = await AsyncStorage.getItem('changeFrom'); if (ch) { await AsyncStorage.removeItem('changeFrom'); await sb().rpc('cancel_booking', { p_booking_id: ch }); }
      hap.success(); router.replace(`/booking/${data.id}?new=1`); } catch (e: any) { hap.fail(); setErr(friendlyError(e)); setBusy(false); } }
  return <ScrollView style={s.screen} contentContainerStyle={s.pad}>
    <Card style={{ alignItems: 'center' }}><Muted>Swim held for you for</Muted><Text testID="countdown" accessibilityLabel={expired ? 'Hold expired' : `Held for ${cd.text} more`} style={{ fontSize: 34, fontWeight: '800', color: cd.left < 60 ? C.red : C.held }}>{expired ? 'Expired' : cd.text}</Text>
      <Text testID="hold-end" style={[s.t, { textAlign: 'center', fontWeight: '600' }]}>{expired ? 'This hold has ended and the swim was released. Go back to pick again.' : holdEndText(h.expires_at)}</Text>
      {!expired && (cd.left <= 120) ? <Text testID="hold-alert" accessibilityLiveRegion="assertive" aria-live="assertive" style={{ color: C.red, fontWeight: '800', marginTop: 4 }}>{cd.left <= 60 ? 'Under 1 minute left on your hold' : 'Under 2 minutes left on your hold'}</Text> : null}</Card>
    <Card><H2>{v.name}</H2><Text style={s.t}>{group.length ? `Whole lake exclusive: ${group.map(g => g.swims.name).join(', ')}` : h.swims.name}</Text><Text style={s.t}>{fmt(a)} to {fmt(d)} · {n} night{n > 1 ? 's' : ''}</Text><Muted>{stayText(a, d, stayInfo(v))}</Muted></Card>
    <Card><H2>Who's coming</H2><Muted>Lead angler: you. Add others by name only, no email or phone. Prices are set by the venue.</Muted>
      {party.map((x, i) => <View key={i} style={[s.row, { justifyContent: 'space-between', minHeight: 48 }]}><Text style={s.t}>{x.name} · {x.type}</Text><Chip title="Remove" label={`Remove ${x.name}`} onPress={() => setParty(party.filter((_, j) => j !== i))} /></View>)}
      <Field testID="party-name" label="Name of person to add" placeholder="e.g. Sam Smith (test name)" value={nm} onChangeText={setNm} style={{ marginTop: 8 }} />
      <View style={[s.row, { marginTop: 8 }]}>{(['angler', 'junior', 'guest'] as const).map(t => <Chip key={t} testID={'party-type-' + t} title={t === 'guest' ? 'Non-fishing guest' : t[0].toUpperCase() + t.slice(1)} on={ty === t} onPress={() => setTy(t)} />)}</View>
      <Btn testID="party-add" kind="secondary" title="Add to party" disabled={!nm.trim()} onPress={() => { setParty([...party, { name: nm.trim(), type: ty }]); setNm(''); }} /></Card>
    <Card testID="summary"><H2>Summary</H2>{q.lines.map(l => <Row key={l.label} a={l.label} b={gbp(l.pence)} />)}<Row a="Booking fee" b="£0.00" bold testID="fee" /><Row a="Total" b={gbp(q.total)} bold testID="total" />
      <Row a={`Pay now${v.deposit_percent ? ` (${v.deposit_percent}% deposit)` : ''}`} b={gbp(q.payNow)} />{q.payOnArrival > 0 && <Row a="Pay venue on arrival" b={gbp(q.payOnArrival)} />}
      <Muted>Cancellation: free up to {v.cancel_free_days} days before arrival, then {String(v.cancel_after).replace('_', ' ')}. Cancel or change dates yourself in My bookings.</Muted></Card>
    <View testID="payment-placeholder" style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: '#888', borderRadius: 14, padding: 14, marginBottom: 12, alignItems: 'center' }}><Text style={{ fontWeight: '800', fontSize: 16 }}>PAYMENT PLACEHOLDER</Text><Muted>No Stripe in this test build. Later: card, Apple Pay and Google Pay via Stripe, paid to the venue's own account.</Muted></View>
    {err && <Err testID="confirm-error" text={err.text} onRetry={err.retry ? confirm : undefined} />}
    <View testID="pay-split" accessibilityLabel={`Pay now ${gbp(q.payNow)}${q.payOnArrival > 0 ? `, ${gbp(q.payOnArrival)} at the venue` : ''}. ${freeCancelText(a, v.cancel_free_days, todayISO())}.`} style={{ backgroundColor: C.black, borderRadius: 14, padding: 14, marginBottom: 4 }}>
      <Text testID="pay-now" style={{ color: C.gold, fontSize: 20, fontWeight: '800' }}>Pay now {gbp(q.payNow)}{v.deposit_percent ? ' deposit' : ''}</Text>
      {q.payOnArrival > 0 ? <Text testID="pay-venue" style={{ color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 2 }}>{gbp(q.payOnArrival)} at the venue on arrival</Text> : <Text style={{ color: '#fff', fontSize: 15, marginTop: 2 }}>Nothing more to pay at the venue</Text>}
      <Text testID="free-cancel" style={{ color: '#fff', fontSize: 15, marginTop: 6 }}>✓ {freeCancelText(a, v.cancel_free_days, todayISO())}</Text><Text style={{ color: '#d0d0d0', fontSize: 13, marginTop: 2 }}>Booking fee £0</Text></View>
    {TEST_MODE && <Btn testID="test-confirm" title="TEST MODE: confirm without payment" disabled={expired} busy={busy} onPress={confirm} />}</ScrollView>; }
function Row({ a, b, bold, testID }: { a: string; b: string; bold?: boolean; testID?: string }) { return <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderColor: '#eef1ef' }}><Text style={[s.t, bold && { fontWeight: '800' }]}>{a}</Text><Text testID={testID} style={[s.t, bold && { fontWeight: '800' }]}>{b}</Text></View>; }
