// Web / fallback: react-native-maps has no web support. Clustered pins on a lat/lng grid (zoom by tapping a cluster) plus an accessible list.
import { useMemo, useState } from 'react'; import { Pressable, ScrollView, Text, View } from 'react-native'; import Svg, { Circle, Rect, Text as SText } from 'react-native-svg'; import { router } from 'expo-router';
import { cluster } from '@shared'; import type { PinRow } from '@/src/lib/directory'; import { Btn, Card, Muted, Tag, s, C } from './ui';
type Box = { n: number; s: number; w: number; e: number }; const UK: Box = { n: 59.5, s: 49.8, w: -8.3, e: 2 };
export default function VenueMap({ pins }: { pins: PinRow[] }) {
  const [b, setB] = useState<Box>(UK); const [sel, setSel] = useState<PinRow[] | null>(null);
  const inBox = pins.filter(p => p.lat <= b.n && p.lat >= b.s && p.lng >= b.w && p.lng <= b.e);
  const groups = useMemo(() => cluster(inBox, (b.e - b.w) / 9), [inBox.length, b]);
  const W = 100, H = 130, X = (lng: number) => ((lng - b.w) / (b.e - b.w)) * W, Y = (lat: number) => ((b.n - lat) / (b.n - b.s)) * H;
  const zoom = (lat: number, lng: number) => { const dy = (b.n - b.s) / 3.2, dx = (b.e - b.w) / 3.2; setB({ n: lat + dy / 2, s: lat - dy / 2, w: lng - dx / 2, e: lng + dx / 2 }); };
  return <ScrollView style={s.screen} contentContainerStyle={s.pad}><Card testID="map-fallback"><Muted>{pins.length.toLocaleString('en-GB')} venues · {inBox.length} in view. Tap a cluster to zoom, a pin to open. (Web preview; phones show a real map.)</Muted>
    <Svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 420, marginTop: 6 }}><Rect x="0" y="0" width={W} height={H} rx="4" fill="#cfe3ea" />
      {groups.map(g => { const one = g.count === 1, p = g.items[0], r = one ? 1.8 : Math.min(7, 2.6 + Math.sqrt(g.count) * 0.7);
        return <Circle key={g.lat + ':' + g.lng} testID={one ? 'pin-' + p.slug : undefined} cx={X(g.lng)} cy={Y(g.lat)} r={r} fill={one ? (p.is_test ? C.btn : p.commercial_first_rank === 0 ? '#2f5d8a' : C.held) : '#1f4d2b'} fillOpacity={one ? 1 : 0.85} stroke="#fff" strokeWidth=".5"
          onPress={() => one ? router.push(`/venue/${p.slug}`) : (setSel(g.items), zoom(g.lat, g.lng))} />; })}
      {groups.filter(g => g.count > 1).map(g => <SText key={'t' + g.lat + g.lng} x={X(g.lng)} y={Y(g.lat) + 1.3} fontSize="3.4" fontWeight="bold" fill="#fff" textAnchor="middle">{g.count}</SText>)}</Svg>
    <View style={s.row}><Tag title="■ TEST bookable" tone="free" /><Tag title="■ Commercial" /><Tag title="■ Club / other" tone="held" /></View>
    {b !== UK && <Btn testID="map-reset" kind="secondary" title="Show all of the UK" onPress={() => { setB(UK); setSel(null); }} />}</Card>
    {(sel || inBox.filter(p => p.is_test)).slice(0, 30).map(v => <Pressable key={v.slug} testID={'maplist-' + v.slug} accessibilityRole="button" accessibilityLabel={`${v.name}${v.town ? ', ' + v.town : ''}`} onPress={() => router.push(`/venue/${v.slug}`)}>
      <Card><Text style={[s.t, { fontWeight: '700' }]}>{v.name}</Text><Muted>{v.town || ''}</Muted>{v.is_test ? <Tag title="TEST · Book online" tone="free" /> : null}</Card></Pressable>)}</ScrollView>; }
