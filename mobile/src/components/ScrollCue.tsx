import React, { useState } from 'react'; import { ScrollView, View, Text, type ScrollViewProps } from 'react-native';
/** Horizontal scroller with a right-edge fade + arrow so people see there are more dates. The cue hides at the end. */
export function ScrollCue({ children, testID, ...p }: ScrollViewProps & { children: React.ReactNode; testID?: string }) {
  const [end, setEnd] = useState(false);
  return <View style={{ position: 'relative' }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={32} {...p}
      onScroll={e => { const { contentOffset: o, layoutMeasurement: l, contentSize: c } = e.nativeEvent; setEnd(o.x + l.width >= c.width - 8); }}>{children}</ScrollView>
    {end ? null : <View testID={testID ? testID + '-cue' : 'scroll-cue'} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 44, flexDirection: 'row' }}>
      {[0.15, 0.4, 0.65, 0.85].map((o, i) => <View key={i} style={{ flex: 1, backgroundColor: `rgba(255,255,255,${o})` }} />)}
      <View style={{ position: 'absolute', right: 2, top: '50%', marginTop: -14, width: 28, height: 28, borderRadius: 14, backgroundColor: '#0d0d0d', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#f2b632', fontSize: 18, fontWeight: '900', lineHeight: 20 }}>›</Text></View></View>}
  </View>; }
