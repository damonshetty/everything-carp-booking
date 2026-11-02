import { useEffect, useMemo, useState } from 'react'; import { FlatList, Linking, Modal, Pressable, Text, View } from 'react-native'; import { router } from 'expo-router';
import { addDays, gbp, todayISO, hitPrice, type Hit, type SearchFilters, type Where } from '@shared'; import { Card, Carp, Chip, Err, Field, Muted, Tag, Btn, s } from '@/src/components/ui'; import { DateStrip, Stepper } from '@/src/components/DateStrip';
import { useCached } from '@/src/lib/useCached'; import { fetchVenues, nightPrice } from '@/src/lib/venues'; import { ago, getCache } from '@/src/lib/cache'; import { sb, withTimeout } from '@/src/lib/sb';
import { useDirectory, locateMe } from '@/src/lib/directory'; import { tap } from '@/src/lib/haptics';
export default function Find() {
  const t0 = useMemo(() => Date.now(), []); const { data, at, err, refresh } = useCached('venues', fetchVenues); const [firstPaint, setFirstPaint] = useState<number | null>(null);
  const [q, setQ] = useState(''); const [mode, setMode] = useState<'all' | 'day_ticket' | 'members_only'>('all'); const [night, setNight] = useState<SearchFilters['night']>(null); const [online, setOnline] = useState(false); const [bk, setBk] = useState(false);
  const [near, setNear] = useState<Where | null>(null); const [locMsg, setLocMsg] = useState(''); const [dates, setDates] = useState(false); const [fOpen, setFOpen] = useState(false); const nF = (mode !== 'all' ? 1 : 0) + (night && night !== 'yes' ? 1 : 0);
  const [arrive, setArrive] = useState(addDays(todayISO(), 1)); const [nights, setNights] = useState(2); const [party, setParty] = useState(1); const [free, setFree] = useState<Record<number, number> | null>(null); const [sErr, setSErr] = useState('');
  const [recent, setRecent] = useState<string[]>([]); useEffect(() => { getCache<string[]>('recent').then(r => setRecent(r?.data || [])); }, [data]);
  const dir = useDirectory(q, { mode, night, bookOnline: online }, near);
  useEffect(() => { if (data && dir.ms != null && firstPaint == null) setFirstPaint(Date.now() - t0); }, [data, dir.ms]);
  async function search() { setSErr(''); try { const { data: d, error } = await withTimeout(sb().rpc('search_free', { p_arrive: arrive, p_depart: addDays(arrive, nights), p_party: party })); if (error) throw error;
    setFree(Object.fromEntries((d || []).map((x: any) => [x.venue_id, x.free_swims]))); } catch (e: any) { setSErr('No signal for live search. Showing all venues. Retry when you have signal.'); } }
  async function nearMe() { tap(); if (near) { setNear(null); return; } setLocMsg('Finding you…'); const w = await locateMe(); setLocMsg(w ? '' : 'Location is off. Type a postcode instead (e.g. WA1).'); setNear(w); }
  const vs = data?.venues || []; const tests = vs.filter(v => (mode === 'all' || v.booking_mode === mode) && (!q || `${v.name} ${v.town} ${v.county} test`.toLowerCase().includes(q.toLowerCase())) && (!free || free[v.id]) && (!bk || v.bookable) && !online && !near && !night); const nBk = vs.filter(v => v.bookable).length;
  const header = <View>
    <Field testID="search" label="Search venue, town, county or postcode" placeholder="Venue, town, county or postcode" value={q} onChangeText={setQ} returnKeyType="search" />
    <View style={[s.row, { marginTop: 8 }]} testID="quick-chips"><Chip testID="near-me" title={near ? '✓ Near me' : 'Near me'} on={!!near} onPress={nearMe} label={near ? "✓ Near me, sorted by distance" : "Near me, sort by distance"} />
      <Chip testID="night-yes" title="Night fishing" on={night === 'yes'} onPress={() => setNight(night === 'yes' ? null : 'yes')} />
      <Chip testID="filter-bookable" title={bk ? `✓ Bookable (${nBk})` : `Bookable (${nBk})`} on={bk} onPress={() => setBk(!bk)} label={`Only venues you can book here, ${nBk}`} />
      <Chip testID="book-online" title="Own booking website" on={online} onPress={() => setOnline(!online)} />
      <Chip testID="filters" title={nF ? `Filters (${nF})` : 'Filters'} on={nF > 0} onPress={() => setFOpen(true)} label="More filters" /></View>
    <Modal visible={fOpen} transparent animationType="slide" onRequestClose={() => setFOpen(false)}><Pressable accessibilityLabel="Close filters" onPress={() => setFOpen(false)} style={{ flex: 1, backgroundColor: '#0008' }} />
      <View testID="filters-sheet" accessibilityViewIsModal style={{ backgroundColor: '#fff', padding: 16, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 4, borderColor: '#f2b632' }}>
        <Text style={[s.t, { fontWeight: '800', fontSize: 18 }]}>Filters</Text>
        <Text style={[s.t, { fontWeight: '700', marginTop: 10 }]}>Type of water</Text>
        <View style={s.row}>{([['all', 'Any'], ['day_ticket', 'Day ticket'], ['members_only', 'Members only']] as const).map(([k, l]) => <Chip key={k} testID={'mode-' + k} title={l} on={mode === k} onPress={() => setMode(k)} />)}</View>
        <Text style={[s.t, { fontWeight: '700', marginTop: 10 }]}>Night fishing</Text>
        <View style={s.row}>{([[null, 'Any'], ['yes', 'Allowed'], ['no', 'Day only'], ['unknown', 'Not stated yet']] as const).map(([k, l]) => <Chip key={String(k)} testID={'night-' + (k || 'any') + '-sheet'} title={l} on={night === k} onPress={() => setNight(k)} />)}</View>
        <Btn testID="filters-done" title={dir.busy ? 'Show results' : `Show ${dir.total.toLocaleString('en-GB')} venue${dir.total !== 1 ? 's' : ''}`} onPress={() => setFOpen(false)} />
        {nF > 0 || night ? <Btn testID="filters-clear" kind="secondary" title="Clear filters" onPress={() => { setMode('all'); setNight(null); }} /> : null}</View></Modal>
    {locMsg ? <Muted>{locMsg}</Muted> : null}
    <Card><Pressable accessibilityRole="button" testID="dates-toggle" onPress={() => { setDates(!dates); if (dates) setFree(null); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={[s.t, { fontWeight: '700' }]}>{dates ? '▾' : '▸'} Available swims for your dates (TEST venues)</Text></Pressable>
      {dates && <><DateStrip value={arrive} onChange={setArrive} /><View style={[s.row, { justifyContent: 'space-between' }]}><Stepper testID="nights" value={nights} onChange={setNights} unit="nights" /><Stepper testID="party" value={party} onChange={setParty} max={6} unit="anglers" /></View>
        <Btn testID="search-go" title="Search available swims" kind="secondary" onPress={search} />{free && <Btn title="Clear dates" kind="secondary" onPress={() => setFree(null)} />}</>}</Card>
    {sErr ? <Err text={sErr} onRetry={search} /> : null}{err && <Err text={data ? `Offline: showing venues saved ${at ? ago(at) : ''}.` : err} onRetry={refresh} testID="list-error" />}
    {recent.length > 0 && !q && <View style={{ marginBottom: 8 }}><Muted>Recent</Muted><View style={s.row}>{recent.map(r => { const v = vs.find(x => x.slug === r); return v ? <Chip key={r} testID={'recent-' + r} title={v.name.replace(/ \(TEST.*\)/, '')} onPress={() => router.push(`/venue/${r}`)} /> : null; })}</View></View>}
    {bk && tests.length === 0 && <Muted testID="count">0 bookable TEST venues</Muted>}
    {tests.length > 0 && <><Muted testID="count">{tests.length} {bk ? 'bookable ' : ''}TEST venue{tests.length !== 1 ? 's' : ''} (fake data){__DEV__ && firstPaint != null ? ` · shown in ${firstPaint} ms` : ''}</Muted>
      {tests.map(v => <View key={v.slug}><Pressable testID={'venue-' + v.slug} accessibilityRole="button" onPress={() => router.push(`/venue/${v.slug}${free ? `?arrive=${arrive}&nights=${nights}` : ''}`)}>
        <Card style={{ marginTop: 4, borderColor: '#b26b00', borderWidth: 1 }}><Text style={[s.t, { fontWeight: '800' }]}>{v.name}</Text><Muted>{v.town}, {v.county}</Muted><Text style={s.t}>Night {gbp(nightPrice(data!.prices, v.id))}</Text>
          <View style={s.row}><Tag title="TEST" /><Tag title={v.booking_mode === 'members_only' ? 'Members only' : 'Day ticket'} /><Tag testID={v.bookable ? 'label-bookable' : 'label-phone'} title={v.bookable ? 'Bookable' : 'Book by phone/email'} tone={v.bookable ? 'free' : 'plain'} />{free && <Tag tone="free" title={`${free[v.id]} swim${free[v.id] > 1 ? 's' : ''} free`} />}</View></Card></Pressable>
        {!v.bookable ? (v.phone_display ? <Btn testID="contact-link" kind="secondary" title={`Call ${v.phone_display}`} onPress={() => Linking.openURL('tel:' + String(v.phone_display).replace(/\s/g, ''))} /> : <Muted testID="contact-none">No phone or email listed yet</Muted>) : null}</View>)}</>}
    {bk ? <Muted testID="bk-note">Directory venues aren't bookable here yet. Turn off "Bookable" to see them with their booking or contact link.</Muted> : <View style={{ marginTop: 10 }}><Text style={[s.t, { fontWeight: '800' }]}>Venue directory</Text>
      {dir.dym ? <Muted testID="did-you-mean">Showing results for “{dir.dym.replace(/\b\w/g, c => c.toUpperCase())}”</Muted> : null}
      <Muted testID="dir-count">{dir.busy && dir.ms == null ? 'Searching…' : `${dir.total.toLocaleString('en-GB')} venue${dir.total !== 1 ? 's' : ''}${dir.where ? ` near ${dir.where.label}` : ''}${__DEV__ && dir.ms != null ? ` · ${dir.ms} ms` : ''}`}</Muted>
      {dir.err ? <Err text={dir.err} onRetry={dir.retry} testID="dir-error" /> : null}
      {!dir.busy && dir.total === 0 && !dir.err ? <Carp kind="empty" testID="dir-empty" text="No venues match. Try a nearby town or a postcode like WA1." /> : null}</View>}</View>;
  return <FlatList style={s.screen} contentContainerStyle={s.pad} data={bk ? [] : dir.hits} keyExtractor={h => h.slug} ListHeaderComponent={header} initialNumToRender={8} onEndReached={dir.more} onEndReachedThreshold={0.5}
    renderItem={({ item: h }) => <DirCard h={h} />} />; }
function DirCard({ h }: { h: Hit }) { const act = h.online_url ? 'Book on official site' : 'Book by phone/email'; const link = h.online_url || (h as any).url;
  return <View><Pressable testID={'dir-' + h.slug} accessibilityRole="button" accessibilityLabel={`${h.name}, ${h.town || ''} ${h.county || ''}. ${h.badge_label || ''}. ${hitPrice(h)}. ${act}${h.distance_km != null ? `. ${h.distance_km} km away` : ''}`} onPress={() => router.push(`/venue/${h.slug}`)}>
    <Card style={{ marginTop: 4 }}><Text style={[s.t, { fontWeight: '800' }]}>{h.name}</Text><Muted>{[h.town, h.county].filter(Boolean).join(', ')}{h.distance_km != null ? ` · ${h.distance_km} km` : ''}</Muted><Text style={s.t}>{hitPrice(h)}</Text>
      <View style={s.row}>{h.badge_label ? <Tag title={h.badge_label} tone={h.badge === 'closed' || h.badge === 'partial' ? 'held' : 'free'} /> : null}{h.night === 'Yes' ? <Tag title="Night fishing" /> : null}<Tag title={act} /></View></Card></Pressable>
    {link ? <Btn testID="site-link" kind="secondary" title={h.online_url ? 'Book on their site' : 'Contact details on their site'} onPress={() => Linking.openURL(link)} /> : null}</View>; }
