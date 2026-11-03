import { useEffect, useState } from 'react'; import { Alert, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { VENUE_COLS, addDays, fmt, parseRange, gbp, todayISO, friendlyError, arrivals, owed, calendarGrid, telUrl, type DashBooking } from '@shared';
import { Btn, Card, Carp, Chip, Err, Field, H2, Loading, Muted, Ok, s, C, MIN_TAP } from '@/src/components/ui'; import { DateStrip, Stepper } from '@/src/components/DateStrip'; import { ScrollCue } from '@/src/components/ScrollCue'; import { sb } from '@/src/lib/sb'; import { useUser } from '@/src/lib/useUser'; import { useAvailability } from '@/src/lib/useAvailability';
import * as hap from '@/src/lib/haptics'; import { FeedbackCard } from '@/src/components/FeedbackCard';
const DAYS = 14; const CELL: Record<string, [string, string, string]> = { free: ['#fff', '#14532d', ''], held: [C.heldBg, C.held, '⏳'], booked: [C.bookedBg, C.booked, '✕'], blocked: ['#d9d9d9', '#333', '⛔'] };
const clean = (n?: string | null) => (n || '').replace(' (TEST)', '');
export default function Dash() { const u = useUser(); const [v, setV] = useState<any>(null); const [swims, setSwims] = useState<any[]>([]); const [bk, setBk] = useState<DashBooking[]>([]); const [blocks, setBlocks] = useState<any[]>([]);
  const today = todayISO(); const [swim, setSwim] = useState(''); const [from, setFrom] = useState(addDays(today, 1)); const [n, setN] = useState(1); const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(''); const [dn, setDn] = useState(''); const [dsrc, setDsrc] = useState<'phone' | 'cash'>('phone'); const [dmsg, setDmsg] = useState(''); const [confirm, setConfirm] = useState('');
  const load = async (vid: number) => {
    const r = await sb().from('bookings').select('id,ref,nights,status,total_pence,paid_now_pence,checked_in_at,paid_before_mark_pence,customer_name,swim_id,source,entered_by_venue,swims(name),booking_venue_private(phone)').eq('venue_id', vid).eq('status', 'confirmed').filter('nights', 'ov', `[${today},${addDays(today, DAYS)})`).limit(300);
    setBk(((r.data || []) as any[]).map(b => ({ ...b, phone: Array.isArray(b.booking_venue_private) ? b.booking_venue_private[0]?.phone : b.booking_venue_private?.phone })));
    setBlocks((await sb().from('holds').select('*, swims(name)').eq('venue_id', vid).eq('kind', 'venue_block').eq('status', 'active').order('nights')).data || []); };
  useEffect(() => { if (!u) return; (async () => { const st = (await sb().from('venue_staff').select(`venue_id, venues(${VENUE_COLS})`).eq('user_id', u.id)).data?.[0] as any; if (!st) return setV(false);
    const sw = (await sb().from('swims').select('*').eq('venue_id', st.venue_id).order('name')).data || []; setSwims(sw); setSwim(sw[0]?.id || ''); setV(st.venues); load(st.venue_id); })(); }, [u]);
  const { rows } = useAvailability(v?.id || undefined); useEffect(() => { if (v) load(v.id); }, [rows.length]);
  async function blockRange(swimId: string, a: string, nights: number) { setMsg(''); setErr(''); // the database exclusion constraint refuses clashes
    const { error } = await sb().from('holds').insert({ swim_id: swimId, venue_id: v.id, nights: `[${a},${addDays(a, nights)})`, kind: 'venue_block' });
    if (error) { hap.fail(); setErr(error.code === '23P01' ? "Can't block: those dates clash with a booking or hold." : friendlyError(error).text); } else { hap.success(); setMsg('Dates blocked.'); } load(v.id); }
  async function unblock(id: string) { await sb().from('holds').update({ status: 'released' }).eq('id', id); setMsg('Swim unblocked.'); load(v.id); }
  async function act(fn: 'staff_check_in' | 'staff_mark_paid' | 'staff_undo_check_in' | 'staff_undo_mark_paid', b: DashBooking) { setConfirm(''); setBusy(fn + b.id); setErr(''); const { error } = await sb().rpc(fn, { p_booking_id: b.id }); setBusy('');
    if (error) { hap.fail(); setErr(friendlyError(error).text); } else { hap.success(); load(v.id); } }
  if (u === null || v === false) return <View style={[s.screen, s.pad]}><Card><Carp kind="empty" text="Sign in as the venue staff test user to see the dashboard." /></Card></View>;
  if (!v) return <Loading text="Loading your venue…" />;
  const { dates, g } = calendarGrid(swims, rows, today, DAYS);
  const tapCell = (sw: any, d: string, c: string) => { const name = `${clean(sw.name)} on ${fmt(d)}`;
    if (c === 'free') { const go = () => blockRange(sw.id, d, 1); if (Platform.OS === 'web') go(); else Alert.alert('Block swim?', `Block ${name} for 1 night?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Block', onPress: go }]); }
    else if (c === 'blocked') { (async () => { // read fresh so a just-made block can be undone at once
      const fresh = (await sb().from('holds').select('id,swim_id,nights').eq('venue_id', v.id).eq('swim_id', sw.id).eq('kind', 'venue_block').eq('status', 'active')).data || [];
      const h = fresh.find(b => { const [a, z] = parseRange(b.nights); return a <= d && d < z; }); if (h) unblock(h.id); })(); } };
  return <ScrollView style={s.screen} contentContainerStyle={s.pad}>
    {msg ? <Ok testID="block-msg" text={msg} /> : null}{err ? <Err testID="block-err" text={err} /> : null}
    {([['Today', today], ['Tomorrow', addDays(today, 1)]] as const).map(([lbl, day]) => { const list = arrivals(bk, day); return <Card key={lbl} testID={'arrivals-' + lbl.toLowerCase()} style={{ borderTopWidth: 4, borderColor: C.gold }}>
      <H2>{lbl}: {list.length} arrival{list.length !== 1 ? 's' : ''} · {fmt(day)}</H2>
      {list.length === 0 ? <Muted>No arrivals.</Muted> : list.map(b => { const due = owed(b); return <View key={b.id} testID="arrival" style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: '#eee' }}>
        <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={[s.t, { fontWeight: '800' }]}>{b.customer_name || 'Online angler'} · {clean(b.swims?.name)}</Text>
          <Text testID="owed" style={{ fontWeight: '800', fontSize: 16, color: due ? C.booked : '#14532d' }}>{due ? `Owes ${gbp(due)}` : '✓ Paid'}</Text></View>
        <Muted>{b.ref}{b.checked_in_at ? ' · ✓ Checked in' : ''}</Muted>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
          {b.checked_in_at ? <Mini testID="undo-check-in" title="↶ Undo in" busy={busy === 'staff_undo_check_in' + b.id} onPress={() => act('staff_undo_check_in', b)} label={`Undo check in for ${b.customer_name || b.ref}`} />
            : <Mini testID="check-in" title="Check in" busy={busy === 'staff_check_in' + b.id} onPress={() => act('staff_check_in', b)} label={`Check in ${b.customer_name || b.ref}`} />}
          {due ? <Mini testID="mark-paid" title="Mark paid" busy={busy === 'staff_mark_paid' + b.id} onPress={() => setConfirm(b.id)} label={`Mark ${gbp(due)} paid for ${b.customer_name || b.ref}`} />
            : (b as any).paid_before_mark_pence != null ? <Mini testID="undo-paid" title="↶ Undo paid" busy={busy === 'staff_undo_mark_paid' + b.id} onPress={() => act('staff_undo_mark_paid', b)} label={`Undo mark paid for ${b.customer_name || b.ref}`} />
            : <Mini testID="mark-paid" title="✓ Paid" disabled onPress={() => {}} label="Paid in full" />}
          <Mini testID="call" title="📞 Call" disabled={!b.phone} onPress={() => b.phone && Linking.openURL(telUrl(b.phone))} label={b.phone ? `Call ${b.customer_name || 'angler'}` : 'No phone number on file'} /></View>
        {confirm === b.id ? <View testID="confirm-paid-box" style={{ marginTop: 6, padding: 10, borderRadius: 10, backgroundColor: C.goldSoft, borderWidth: 1, borderColor: C.gold }}>
          <Text style={[s.t, { fontWeight: '700' }]}>Mark {gbp(due)} as paid at the venue? (TEST, no money moves)</Text>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}><Mini testID="confirm-paid" title={`Yes, ${gbp(due)} paid`} onPress={() => act('staff_mark_paid', b)} label={`Confirm ${gbp(due)} paid`} /><Mini testID="cancel-paid" title="Cancel" kind="plain" onPress={() => setConfirm('')} label="Cancel mark paid" /></View></View> : null}</View>; })}</Card>; })}
    <Card testID="calendar"><H2>Swims by date</H2><Muted>Tap an empty night to block it. Tap ⛔ to unblock. Clashes are refused by the database.</Muted>
      <ScrollCue testID="calendar"><View>
        <View style={{ flexDirection: 'row' }}><View style={{ width: 76 }} />{dates.map(d => { const [w, dd] = fmt(d).split(' '); return <View key={d} style={{ width: 46, alignItems: 'center' }}><Text style={{ fontSize: 11, color: C.muted }}>{w}</Text><Text style={{ fontWeight: '800', color: d === today ? C.booked : C.text }}>{dd}</Text></View>; })}</View>
        {swims.map(sw => <View key={sw.id} style={{ flexDirection: 'row', alignItems: 'center' }}><Text numberOfLines={1} style={{ width: 76, fontWeight: '700', color: C.text }}>{clean(sw.name)}</Text>
          {g[sw.id].map((c, i) => <Pressable key={i} testID={`cell-${clean(sw.name).replace(/\W+/g, '-')}-${dates[i]}`} accessibilityRole="button" accessibilityLabel={`${clean(sw.name)} ${fmt(dates[i])}: ${c === 'free' ? 'available, tap to block' : c}`} onPress={() => tapCell(sw, dates[i], c)}
            style={{ width: 44, height: MIN_TAP > 44 ? 44 : MIN_TAP, margin: 1, borderRadius: 6, backgroundColor: CELL[c][0], borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: CELL[c][1], fontWeight: '800' }}>{CELL[c][2]}</Text></Pressable>)}</View>)}</View></ScrollCue>
      <View style={[s.row, { marginTop: 6 }]}><Muted>Key: blank = available · ⏳ held · ✕ booked · ⛔ blocked</Muted></View></Card>
    <Card testID="diary-card"><H2>Add a phone or cash booking</H2><Muted>Uses the swim, date and nights chosen under "Block a swim" below. Same rule as online: no double bookings.</Muted>
      <Field label="Lead angler (adult) name" testID="diary-name" value={dn} onChangeText={setDn} placeholder="Adult name only" />
      <View style={s.row}>{(['phone', 'cash'] as const).map(k => <Chip key={k} testID={'diary-' + k} title={k === 'phone' ? 'Phone' : 'Cash'} on={dsrc === k} onPress={() => setDsrc(k)} />)}</View>
      <Btn testID="diary-add" title={`Add ${clean(swims.find(x => x.id === swim)?.name)} · ${fmt(from)} · ${n} night${n > 1 ? 's' : ''}`} disabled={!swim || !dn.trim()} onPress={async () => { setDmsg('');
        const { data, error } = await sb().rpc('diary_add_booking', { p_swim: swim, p_arrive: from, p_depart: addDays(from, n), p_name: dn, p_source: dsrc, p_paid_pence: 0 });
        setDmsg(error ? error.message : data.ok ? `Added ${data.ref}.` : data.reason === 'overlap' ? 'Already booked, held or blocked on those dates.' : 'Check the name and dates.'); if (data?.ok) { setDn(''); load(v.id); } }} />
      {!!dmsg && <Muted testID="diary-msg">{dmsg}</Muted>}</Card>
    <Card><H2>Block a swim</H2><View style={s.row}>{swims.map(x => <Chip key={x.id} testID={'block-swim-' + x.name.replace(/\W+/g, '-')} title={clean(x.name)} on={swim === x.id} onPress={() => setSwim(x.id)} />)}</View>
      <DateStrip value={from} onChange={setFrom} /><Stepper testID="block-nights" value={n} onChange={setN} unit="nights" /><Btn testID="block" title={`Block ${fmt(from)} for ${n} night${n > 1 ? 's' : ''}`} onPress={() => blockRange(swim, from, n)} />
      {blocks.map(b => { const [a, d] = parseRange(b.nights); return <View key={b.id} style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.t}>{clean(b.swims.name)}: {fmt(a)}–{fmt(d)}</Text><Chip title="Unblock" label={`Unblock ${b.swims.name} ${fmt(a)}`} onPress={() => unblock(b.id)} /></View>; })}</Card>
    {v.is_test ? <FeedbackCard venueId={v.id} /> : null}
    <Muted>Import of existing bookings is on the web dashboard.</Muted></ScrollView>; }
function Mini({ title, onPress, disabled, busy, testID, label, kind }: { title: string; onPress: () => void; disabled?: boolean; busy?: boolean; testID?: string; label: string; kind?: 'plain' }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled || busy} onPress={() => { hap.tap(); onPress(); }}
    style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: disabled ? '#e6e6e6' : kind === 'plain' ? '#fff' : C.gold, borderWidth: kind === 'plain' ? 1 : 0, borderColor: C.black, opacity: busy ? 0.6 : 1 }}><Text style={{ fontWeight: '800', color: disabled ? '#3d3d3d' : C.black }}>{busy ? '…' : title}</Text></Pressable>; }
