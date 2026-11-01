import { useEffect, useMemo, useRef, useState } from 'react'; import { ScrollView, Pressable, Text, View } from 'react-native'; import Svg, { Circle, Ellipse, G, Text as SText } from 'react-native-svg'; import { router, useLocalSearchParams, Stack } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage'; import { addDays, fmt, todayISO, swimStates, newlyTaken, STATE_LABEL, friendlyError, SwimState, stayInfo, arriveText, leaveText } from '@shared';
import { Btn, Card, Err, H2, Muted, s, C, MIN_TAP, Loading, Status } from '@/src/components/ui'; import { SwimSheet, MapKey } from '@/src/components/SwimSheet'; import { DateStrip, Stepper } from '@/src/components/DateStrip'; import { useCached } from '@/src/lib/useCached'; import { fetchVenue } from '@/src/lib/venues';
import { useAvailability } from '@/src/lib/useAvailability'; import { sb, withTimeout } from '@/src/lib/sb'; import { useUser } from '@/src/lib/useUser'; import * as hap from '@/src/lib/haptics';
export default function Book() {
  const p = useLocalSearchParams<{ slug: string; arrive?: string; nights?: string; change?: string }>(); const user = useUser(); const { data, err: vErr, refresh } = useCached('venue:' + p.slug, () => fetchVenue(p.slug));
  const [arrive, setArrive] = useState(p.arrive || addDays(todayISO(), 1)); const [nights, setNights] = useState(+(p.nights || 2)); const depart = addDays(arrive, nights);
  const [sel, setSel] = useState<string | null>(null); const [waitMsg, setWaitMsg] = useState(''); const [pending, setPending] = useState<string | null>(null); const [err, setErr] = useState<{ text: string; retry: boolean } | null>(null); const [taken, setTaken] = useState(''); const [info, setInfo] = useState<string | null>(null);
  useEffect(() => { if (p.change) AsyncStorage.setItem('changeFrom', p.change); }, [p.change]);
  const { rows, live, loadMs } = useAvailability(data?.venue.id); const swims = data?.swims || [];
  const state = useMemo(() => swimStates(swims, rows, arrive, depart), [rows, swims, arrive, depart]);
  const prev = useRef<Record<string, SwimState>>({}); const prevKey = useRef('');
  useEffect(() => { const key = arrive + depart; if (prevKey.current === key && pending == null) { const gone = newlyTaken(prev.current, state);
      if (gone.length) { const names = gone.map(id => swims.find(x => x.id === id)?.name.replace(' (TEST)', '')).join(', '); hap.warn();
        setTaken(gone.includes(sel || '') ? `${names} just got taken by another angler. Pick another swim.` : `${names} just got taken.`); if (sel && gone.includes(sel)) setSel(null); } }
    prev.current = state; prevKey.current = key; }, [state]);
  async function hold(lakeId?: string, swimId?: string) { const sid = swimId || sel; setErr(null); setTaken('');
    if (!user) return router.push(`/login?next=${encodeURIComponent(`/book/${p.slug}?arrive=${arrive}&nights=${nights}`)}`);
    setPending(lakeId || sid); // optimistic: show "Holding…" at once; the database still decides
    try { const res: any = await withTimeout(lakeId ? sb().rpc('create_lake_hold', { p_lake_id: lakeId, p_arrive: arrive, p_depart: depart }) : sb().rpc('create_hold', { p_swim_id: sid, p_arrive: arrive, p_depart: depart }));
      if (res.error) throw res.error; const h = Array.isArray(res.data) ? res.data[0] : res.data; hap.success(); router.push(`/hold/${h.id}`);
    } catch (e: any) { hap.fail(); setErr(friendlyError(e)); } finally { setPending(null); } }
  if (!data) return vErr ? <View style={[s.screen, s.pad]}><Err text={vErr} onRetry={refresh} /></View> : <Loading text="Loading swims…" />;
  const stay = stayInfo(data.venue as any); const infoSwim = swims.find(x => x.id === info) || null;
  const selName = swims.find(x => x.id === sel)?.name.replace(' (TEST)', '');
  return <View style={s.screen}><Stack.Screen options={{ title: data.venue.name.replace(/ \(TEST.*\)/, '') }} /><ScrollView contentContainerStyle={[s.pad, { paddingBottom: 120 }]}>
    <Card><DateStrip value={arrive} onChange={d => { setArrive(d); setSel(null); }} /><View style={[s.row, { justifyContent: 'space-between' }]}><Stepper testID="nights" value={nights} onChange={n => { setNights(n); setSel(null); }} unit="nights" />
      <Text testID="live" accessibilityLabel={live ? 'Live availability on' : 'Connecting to live availability'} style={{ color: live ? C.free : C.muted, fontWeight: '700' }}>{live ? '● Live' : '○ connecting…'}</Text></View>
      <View testID="stay-times" accessibilityLabel={`${arriveText(arrive, stay)}. ${leaveText(depart, stay)}.`} style={{ backgroundColor: C.goldSoft, borderRadius: 10, padding: 10, marginTop: 8 }}>
        <Text style={[s.t, { fontWeight: '700' }]}>🕛 {arriveText(arrive, stay)}</Text><Text style={[s.t, { fontWeight: '700' }]}>🏁 {leaveText(depart, stay)}</Text></View>
      {__DEV__ && loadMs != null ? <Muted>Loaded in {loadMs} ms</Muted> : null}</Card>
    {taken ? <View testID="taken" accessibilityLiveRegion="assertive" accessibilityRole="alert" style={{ backgroundColor: C.heldBg, padding: 12, borderRadius: 12, marginBottom: 12 }}><Text style={{ color: C.held, fontWeight: '700', fontSize: 15 }}>⚡ {taken}</Text></View> : null}
    {data.lakes.map(l => { const ls = swims.filter(x => x.lake_id === l.id); const allFree = ls.every(x => state[x.id] === 'free'); return <Card key={l.id}><H2>{l.name}</H2>
      <Svg viewBox="0 0 100 60" style={{ width: '100%', height: 190, backgroundColor: '#cfe3d4', borderRadius: 10 }} accessibilityLabel="Swim map, drawn not to scale"><Ellipse cx="50" cy="30" rx="40" ry="20" fill="#8fc1d8" />
        {ls.filter(x => x.map_x != null).map(x => { const st = pending === x.id ? 'held' : state[x.id]; return <G key={x.id} accessibilityRole="button" accessibilityLabel={`${x.name.replace(' (TEST)', '')}, ${STATE_LABEL[st]}`} onPress={() => (hap.tap(), setInfo(x.id))}>
          <Circle cx={x.map_x!} cy={x.map_y! * 0.6} r="5" fill={st === 'free' ? '#1e7a46' : st === 'held' ? '#e0a100' : st === 'booked' ? C.booked : '#777'} stroke={sel === x.id ? C.gold : '#fff'} strokeWidth={sel === x.id ? 1.8 : 0.8} />
          <SText x={x.map_x!} y={x.map_y! * 0.6 + 1.4} fontSize="4" fontWeight="bold" textAnchor="middle" fill="#fff">{st === 'free' ? '✓' : st === 'held' ? '!' : '✕'}</SText>
          <SText x={x.map_x!} y={x.map_y! * 0.6 + 9} fontSize="3.8" textAnchor="middle" fill={C.text}>{x.name.replace(' (TEST)', '')}</SText></G>; })}</Svg>
      <MapKey /><Muted>Tap a swim for depth, features and recent catches. Updates live.</Muted>
      {ls.map(x => { const st = pending === x.id ? 'held' : state[x.id]; const on = sel === x.id; const tid = x.name.replace(/\W+/g, '-'); return <Pressable key={x.id} testID={'swim-' + tid} accessibilityRole={st === 'free' ? 'radio' : 'button'} accessibilityState={st === 'free' ? { selected: on } : {}} accessibilityLabel={`${x.name}, ${STATE_LABEL[st]}${x.notes ? ', ' + x.notes : ''}`} accessibilityHint={st === 'free' ? 'Opens the swim card to pick this swim' : 'Opens the swim card, where you can join the waitlist'}
        {...({ dataSet: { state: st } } as any)} onPress={() => { hap.tap(); if (st === 'free') { setSel(x.id); setErr(null); } setInfo(x.id); }} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 12, borderWidth: 2, borderColor: on ? C.green : C.line, backgroundColor: on ? C.goldSoft : '#fff', marginTop: 8, opacity: st === 'free' ? 1 : 0.75 }}>
        <View style={{ flex: 1 }}><Text style={[s.t, { fontWeight: '700' }]}>{x.name}</Text><Muted>{x.notes || `Up to ${x.capacity} anglers`}</Muted></View>
        <Status st={st} testID={'state-' + tid} text={pending === x.id ? 'Holding…' : undefined} />
        <View testID={'info-' + tid} importantForAccessibility="no" style={{ width: 28, height: MIN_TAP, marginLeft: 6, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontWeight: '900', fontSize: 26, color: C.black }}>›</Text></View></Pressable>; })}
      {l.exclusive_allowed && <Btn testID="exclusive" kind="secondary" title={`Book whole lake exclusive (${ls.length} swims)`} disabled={!allFree || !!pending} busy={pending === l.id} onPress={() => hold(l.id)} />}</Card>; })}
    {err && <Err testID="hold-error" text={err.text} onRetry={err.retry ? () => hold() : undefined} />}</ScrollView>
    <SwimSheet onHold={user === null ? undefined : () => { const id = infoSwim!.id; setSel(id); setInfo(null); hold(undefined, id); }} waitMsg={waitMsg} onWaitlist={async () => { if (!user) return router.push(`/login?next=${encodeURIComponent(`/book/${p.slug}?arrive=${arrive}&nights=${nights}`)}`); try { const { error } = await sb().rpc('join_waitlist', { p_swim_id: infoSwim!.id, p_arrive: arrive, p_depart: depart }); if (error) throw error; hap.success(); setWaitMsg("You're on the waitlist. If it frees up we offer it in joining order: the angler at the front gets 30 minutes to hold it. Check My bookings."); } catch (e: any) { setWaitMsg(friendlyError(e).text); } }} swim={infoSwim} st={infoSwim ? (pending === infoSwim.id ? 'held' : state[infoSwim.id]) : 'free'} onClose={() => { setInfo(null); setWaitMsg(''); }} onPick={() => { if (infoSwim) { hap.tap(); setSel(infoSwim.id); setErr(null); } setInfo(null); }} />
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: '#fff', borderTopWidth: 1, borderColor: C.line }}>
      <Btn testID="hold" title={user === null ? 'Sign in to hold this swim' : sel ? `Hold ${selName} for 10 minutes` : 'Pick a swim'} disabled={!sel || state[sel] !== 'free'} busy={!!pending && pending === sel} onPress={() => hold()} hint={!sel ? 'Tap a swim first' : undefined} />
      {!sel && user !== null ? <Text testID="pick-hint" style={{ textAlign: 'center', color: C.muted, fontSize: 14, marginTop: 4 }}>↑ Tap a swim first</Text> : null}</View></View>; }
