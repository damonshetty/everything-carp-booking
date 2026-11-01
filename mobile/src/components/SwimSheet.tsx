import { useState } from 'react'; import { Image, Modal, Pressable, ScrollView, Text, View } from 'react-native'; import { fmt, swimDetail, todayISO, type Swim, type SwimState } from '@shared';
import { Btn, C, H2, Muted, Status, s } from './ui'; import { TEST_MODE } from '@/src/lib/sb';
/** Bottom sheet with swim details. All details are EXAMPLE data until venues add their own, and the sheet says so. */
export function SwimSheet({ swim, st, onClose, onPick, onWaitlist, waitMsg, onHold }: { onHold?: () => void; swim: Swim | null; st: SwimState; onClose: () => void; onPick: () => void; onWaitlist?: () => void; waitMsg?: string }) {
  const [showEx, setShowEx] = useState(false); if (!swim) return null; const d = swimDetail(swim as any, todayISO()); const hide = d.example && !showEx; const name = swim.name.replace(' (TEST)', '');
  return <Modal visible transparent animationType="slide" onRequestClose={onClose}>
    <Pressable accessibilityLabel="Close swim details" onPress={onClose} style={{ flex: 1, backgroundColor: '#0008' }} />
    <View testID="swim-sheet" accessibilityViewIsModal style={{ maxHeight: '85%', backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 4, borderColor: C.gold }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28 }}>
        <View style={[s.row, { justifyContent: 'space-between' }]}><H2>{name}</H2><Status st={st} testID="sheet-status" /></View>
        {hide ? <View testID="no-details" style={{ backgroundColor: '#f3f5f3', borderRadius: 8, padding: 10, marginVertical: 6 }}><Text style={s.t}>The venue hasn't added details for this swim yet.</Text>
          {TEST_MODE ? <Btn testID="show-example" kind="secondary" title="Show example details (test build only)" onPress={() => setShowEx(true)} /> : null}</View> : null}
        {!hide && d.example ? <View testID="example-flag" style={{ backgroundColor: C.heldBg, borderRadius: 8, padding: 8, marginVertical: 6 }}><Text style={{ color: C.held, fontWeight: '800', fontSize: 13 }}>EXAMPLE DATA: made up for this test build. The venue will add the real details.</Text></View> : null}
        {!hide && <><View style={{ height: 150, borderRadius: 12, overflow: 'hidden', backgroundColor: '#ddd', marginVertical: 6 }}>
          <Image source={d.photo ? { uri: d.photo } : require('../../assets/brand/example-swim.jpg')} accessibilityLabel={d.photo ? `Photo of ${name}` : 'Example photo, not this swim'} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          {!d.photo && <Text style={{ position: 'absolute', left: 8, bottom: 8, backgroundColor: '#000a', color: '#fff', paddingHorizontal: 6, borderRadius: 4, fontSize: 12, fontWeight: '700' }}>Example photo</Text>}</View>
        <Fact k="Depth" v={d.depth} testID="sheet-depth" /><Fact k="Swim size" v={d.size} /><Fact k="Car park" v={d.carPark} testID="sheet-carpark" />
        <Fact k="Features" v={d.features.join(' · ')} />{swim.notes ? <Fact k="Venue notes" v={swim.notes} /> : null}
        <Text style={[s.t, { fontWeight: '800', marginTop: 10 }]}>Recent catches</Text>
        <View testID="sheet-catches">{d.catches.map((c, i) => <Muted key={i}>{fmt(c.date)} · {c.fish} · {c.weight}</Muted>)}</View></>}{hide && swim.notes ? <Fact k="Venue notes" v={swim.notes} /> : null}
        {st === 'free' ? <>{onHold ? <Btn testID="sheet-hold" title={`Hold ${name} for 10 minutes`} onPress={onHold} /> : null}<Btn testID="sheet-pick" kind={onHold ? 'secondary' : undefined} title={`Pick ${name}`} onPress={onPick} /></> : <><Muted>This swim isn't available for your dates.</Muted>
          {onWaitlist && (st === 'booked' || st === 'held') ? (waitMsg ? <Text testID="wait-msg" accessibilityLiveRegion="polite" style={[s.t, { fontWeight: '700', color: C.text, marginVertical: 6 }]}>🔔 {waitMsg}</Text> : <Btn testID="sheet-waitlist" kind="secondary" title={`🔔 Tell me if ${name} frees up`} label={`Join the waitlist for ${name}`} onPress={onWaitlist} />) : null}</>}
        <Btn testID="sheet-close" kind="secondary" title="Close" onPress={onClose} /></ScrollView></View></Modal>; }
const Fact = ({ k, v, testID }: { k: string; v: string; testID?: string }) => <View style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: '#eee' }}><Text style={[s.t, { width: 100, fontWeight: '700' }]}>{k}</Text><Text testID={testID} style={[s.t, { flex: 1 }]}>{v}</Text></View>;
/** Map key: colour + icon + word. */
export function MapKey() { return <View testID="map-key" style={[s.row, { marginTop: 6 }]} accessibilityLabel="Key: tick available, hourglass held, cross booked, no-entry closed">
  {(['free', 'held', 'booked', 'closed'] as const).map(k => <View key={k} style={{ marginRight: 6, marginTop: 4 }}><Status st={k} /></View>)}</View>; }
