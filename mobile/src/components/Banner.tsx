import { Text, View } from 'react-native'; import { useOnline } from '@/src/lib/net';
export function Banner() { const on = useOnline(); return <View>
  <View testID="test-banner" style={{ backgroundColor: '#b3261e', paddingVertical: 4 }}><Text style={{ color: '#fff', textAlign: 'center', fontWeight: '700', fontSize: 12 }}>TEST VERSION: fake venues, no real payments</Text></View>
  {!on && <View testID="offline" accessibilityLiveRegion="polite" style={{ backgroundColor: '#3a3a3a', padding: 6 }}><Text style={{ color: '#fff', textAlign: 'center', fontSize: 13 }}>No signal: showing saved venues. Booking needs signal.</Text></View>}</View>; }
