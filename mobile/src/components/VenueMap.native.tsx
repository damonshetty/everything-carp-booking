import { useMemo, useState } from 'react'; import MapView, { Marker, Region } from 'react-native-maps'; import { router } from 'expo-router'; import { Text, View } from 'react-native'; import { cluster } from '@shared'; import type { PinRow } from '@/src/lib/directory';
export default function VenueMap({ pins }: { pins: PinRow[] }) {
  const [r, setR] = useState<Region>({ latitude: 54.2, longitude: -3, latitudeDelta: 10, longitudeDelta: 10 });
  const groups = useMemo(() => cluster(pins.filter(p => p.lat >= r.latitude - r.latitudeDelta && p.lat <= r.latitude + r.latitudeDelta && p.lng >= r.longitude - r.longitudeDelta && p.lng <= r.longitude + r.longitudeDelta), r.longitudeDelta / 7), [pins, r]);
  let map: MapView | null = null;
  return <MapView ref={m => { map = m; }} style={{ flex: 1 }} initialRegion={r} onRegionChangeComplete={setR} accessibilityLabel={`Map of ${pins.length} venues`}>
    {groups.map(g => g.count === 1 ? <Marker key={g.items[0].slug} coordinate={{ latitude: g.lat, longitude: g.lng }} pinColor={g.items[0].is_test ? '#1e6b42' : g.items[0].commercial_first_rank === 0 ? '#2f5d8a' : '#7a5300'} title={g.items[0].name} description={g.items[0].is_test ? 'TEST · book online' : 'Tap to open'} onCalloutPress={() => router.push(`/venue/${g.items[0].slug}`)} />
      : <Marker key={`c${g.lat.toFixed(3)}${g.lng.toFixed(3)}`} coordinate={{ latitude: g.lat, longitude: g.lng }} accessibilityLabel={`${g.count} venues here, tap to zoom`} onPress={() => map?.animateToRegion({ latitude: g.lat, longitude: g.lng, latitudeDelta: r.latitudeDelta / 3, longitudeDelta: r.longitudeDelta / 3 })}>
        <View style={{ minWidth: 36, height: 36, borderRadius: 18, backgroundColor: '#1f4d2b', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff', paddingHorizontal: 4 }}><Text style={{ color: '#fff', fontWeight: '800' }}>{g.count}</Text></View></Marker>)}
  </MapView>; }
