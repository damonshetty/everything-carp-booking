import { useState } from 'react'; import { Modal, Pressable, Text, View } from 'react-native'; import { addDays, todayISO } from '@shared'; import { Btn, C, H2, Muted } from './ui'; import { tap } from '@/src/lib/haptics';
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');
/** Month calendar sheet: jump to any month (up to 12 ahead). Past days are disabled. */
export function CalendarSheet({ open, value, onPick, onClose, min = addDays(todayISO(), 1) }: { open: boolean; value: string; onPick: (d: string) => void; onClose: () => void; min?: string }) {
  const start = value || min; const [ym, setYm] = useState<[number, number]>([+start.slice(0, 4), +start.slice(5, 7) - 1]);
  if (!open) return null; const [y, m] = ym; const first = new Date(Date.UTC(y, m, 1)); const lead = (first.getUTCDay() + 6) % 7; const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => `${y}-${pad(m + 1)}-${pad(i + 1)}`)];
  const minYm = [+min.slice(0, 4), +min.slice(5, 7) - 1]; const canBack = y > minYm[0] || (y === minYm[0] && m > minYm[1]); const canFwd = (y - minYm[0]) * 12 + (m - minYm[1]) < 12;
  const go = (d: number) => { tap(); const n = new Date(Date.UTC(y, m + d, 1)); setYm([n.getUTCFullYear(), n.getUTCMonth()]); };
  const Nav = ({ d, on, l }: { d: number; on: boolean; l: string }) => <Pressable testID={d < 0 ? 'cal-prev' : 'cal-next'} accessibilityRole="button" accessibilityLabel={l} disabled={!on} onPress={() => go(d)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.3 }}><Text style={{ fontSize: 24, fontWeight: '800', color: C.black }}>{d < 0 ? '‹' : '›'}</Text></Pressable>;
  return <Modal visible transparent animationType="slide" onRequestClose={onClose}>
    <Pressable accessibilityLabel="Close calendar" onPress={onClose} style={{ flex: 1, backgroundColor: '#0008' }} />
    <View testID="calendar-sheet" accessibilityViewIsModal style={{ backgroundColor: '#fff', padding: 16, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 4, borderColor: C.gold }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Nav d={-1} on={canBack} l="Previous month" /><H2>{MON[m]} {y}</H2><Nav d={1} on={canFwd} l="Next month" /></View>
      <View style={{ flexDirection: 'row' }}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Text key={i} style={{ width: `${100 / 7}%`, textAlign: 'center', color: C.muted, fontWeight: '700' }}>{d}</Text>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{cells.map((d, i) => { if (!d) return <View key={i} style={{ width: `${100 / 7}%`, height: 46 }} />; const off = d < min; const on = d === value;
        return <Pressable key={d} testID={'cal-' + d} accessibilityRole="button" accessibilityLabel={`Arrive ${d}`} accessibilityState={{ disabled: off, selected: on }} disabled={off} onPress={() => { tap(); onPick(d); onClose(); }}
          style={{ width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: on ? C.black : 'transparent' }}><Text style={{ fontSize: 16, fontWeight: '700', color: on ? C.gold : off ? '#b5bbb7' : C.text }}>{+d.slice(8)}</Text></Pressable>; })}</View>
      <Muted>Live swim availability shows after you pick a date.</Muted><Btn testID="cal-close" kind="secondary" title="Close" onPress={onClose} /></View></Modal>; }
