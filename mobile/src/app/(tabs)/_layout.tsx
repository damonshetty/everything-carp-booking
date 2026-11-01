import { Tabs } from 'expo-router'; import Svg, { Circle, Path } from 'react-native-svg'; import { C } from '@/src/components/ui'; import { HeaderLogo } from '@/src/components/HeaderLogo';
// Drawn SVG icons (the old text glyphs rendered as broken boxes on some fonts).
const P: Record<string, React.ReactNode> = {
  find: <><Circle cx="10.5" cy="10.5" r="6.5" strokeWidth="2.4" fill="none" /><Path d="M15.5 15.5 21 21" strokeWidth="2.6" strokeLinecap="round" /></>,
  map: <><Path d="M12 22s7-7.2 7-12.2A7 7 0 0 0 5 9.8C5 14.8 12 22 12 22z" strokeWidth="2.2" fill="none" /><Circle cx="12" cy="9.8" r="2.6" strokeWidth="2.2" fill="none" /></>,
  bookings: <><Path d="M3 7h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z" strokeWidth="2.2" fill="none" strokeLinejoin="round" /><Path d="M14 7v12" strokeWidth="2" strokeDasharray="2 2" /></>,
  account: <><Circle cx="12" cy="8" r="4" strokeWidth="2.2" fill="none" /><Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" strokeWidth="2.2" fill="none" strokeLinecap="round" /></> };
const I = (k: string) => ({ color }: { color: any }) => <Svg width={26} height={26} viewBox="0 0 24 24" stroke={color} accessibilityElementsHidden importantForAccessibility="no">{P[k]}</Svg>;
export default function T() {
  return <Tabs screenOptions={{ headerStyle: { backgroundColor: C.black }, headerTintColor: C.gold, headerTitleStyle: { fontWeight: '800' }, headerRight: () => <HeaderLogo />,
    tabBarActiveTintColor: C.gold, tabBarInactiveTintColor: '#d0d0d0', tabBarStyle: { backgroundColor: C.black, borderTopColor: C.gold, borderTopWidth: 2, minHeight: 64 },
    tabBarItemStyle: { minHeight: 56, paddingVertical: 4 }, tabBarLabelStyle: { fontSize: 13, fontWeight: '700' } }}>
    <Tabs.Screen name="index" options={{ title: 'Find carp venues', tabBarLabel: 'Find', tabBarIcon: I('find'), tabBarButtonTestID: 'tab-find' }} />
    <Tabs.Screen name="map" options={{ title: 'Map', tabBarIcon: I('map'), tabBarButtonTestID: 'tab-map' }} />
    <Tabs.Screen name="bookings" options={{ title: 'My bookings', tabBarLabel: 'Bookings', tabBarIcon: I('bookings'), tabBarButtonTestID: 'tab-bookings' }} />
    <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: I('account'), tabBarButtonTestID: 'tab-account' }} />
  </Tabs>; }
