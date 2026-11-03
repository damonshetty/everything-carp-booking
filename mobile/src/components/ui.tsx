import React from 'react'; import { Image, Pressable, StyleSheet, Text, View, ActivityIndicator, TextInput, TextInputProps, ViewStyle } from 'react-native'; import { tap } from '@/src/lib/haptics';
// Everything Carp brand (ukfd-child theme: --ec-black #0d0d0d, gold #f2b632). Gold is only used behind black text or on black (contrast > 9:1).
export const C = { black: '#0d0d0d', gold: '#f2b632', goldSoft: '#fff4d6', green: '#0d0d0d', btn: '#0d0d0d', bg: '#f3f5f3', card: '#ffffff', text: '#1b1f1c', muted: '#4f5b53', free: '#1e6b42', freeBg: '#dcefe2', held: '#7a5300', heldBg: '#fff1cc', booked: '#9b2c22', bookedBg: '#fbe1de', red: '#b3261e', line: '#d5ddd7' };
export const MIN_TAP = 48;
export function Card({ children, style, testID }: { children: React.ReactNode; style?: ViewStyle; testID?: string }) { return <View testID={testID} style={[s.card, style]}>{children}</View>; }
export function Btn({ title, onPress, kind = 'primary', disabled, busy, testID, label, hint }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; busy?: boolean; testID?: string; label?: string; hint?: string }) {
  const bg = kind === 'primary' ? C.gold : kind === 'danger' ? C.red : '#fff'; const fg = kind === 'primary' ? C.black : kind === 'danger' ? '#fff' : C.black;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label || title} accessibilityHint={hint} accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
    disabled={disabled || busy} onPress={() => { tap(); onPress(); }} hitSlop={6}
    style={({ pressed }) => [s.btn, disabled ? { backgroundColor: '#e6e6e6', borderColor: '#9a9a9a' } : { backgroundColor: bg, borderColor: kind === 'secondary' ? C.black : bg, opacity: pressed ? 0.8 : 1 }]}>
    {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnT, { color: disabled ? '#3d3d3d' : fg }]}>{title}</Text>}</Pressable>; }
export function Chip({ title, on, onPress, testID, label, style, radio }: { title: string; on?: boolean; onPress: () => void; testID?: string; label?: string; style?: ViewStyle; radio?: boolean }) {
  return <Pressable testID={testID} accessibilityRole={radio ? 'radio' : 'button'} accessibilityLabel={label || title} accessibilityState={radio ? { checked: !!on } : { selected: !!on }} onPress={() => { tap(); onPress(); }} hitSlop={4}
    style={[s.chip, style, on && { backgroundColor: C.black }]}><Text style={[s.chipT, on && { color: C.gold }]}>{title}</Text></Pressable>; }
export function Tag({ title, tone = 'plain', testID }: { title: string; tone?: 'plain' | 'free' | 'held' | 'booked'; testID?: string }) {
  const m = { plain: ['#efece4', C.black], free: [C.freeBg, C.free], held: [C.heldBg, C.held], booked: [C.bookedBg, C.booked] }[tone];
  return <View testID={testID} style={[s.tag, { backgroundColor: m[0] }]}><Text style={{ color: m[1], fontWeight: '700', fontSize: 13 }}>{title}</Text></View>; }
export const Muted = ({ children, testID }: { children: React.ReactNode; testID?: string }) => <Text testID={testID} style={s.muted}>{children}</Text>;
export const H2 = ({ children }: { children: React.ReactNode }) => <Text accessibilityRole="header" style={s.h2}>{children}</Text>;
export const Err = ({ text, onRetry, testID }: { text: string; onRetry?: () => void; testID?: string }) => <View testID={testID} accessibilityLiveRegion="assertive" accessibilityRole="alert" style={s.err}>
  <Text style={{ color: C.red, fontWeight: '600', fontSize: 15 }}>{text}</Text>{onRetry && <Btn title="Retry" kind="secondary" onPress={onRetry} testID="retry" />}</View>;
export const Ok = ({ text, testID }: { text: string; testID?: string }) => <View testID={testID} accessibilityLiveRegion="polite" style={s.ok}><Text style={{ color: C.free, fontWeight: '700', fontSize: 15 }}>{text}</Text></View>;
export const Field = (p: TextInputProps & { label: string }) => <TextInput accessibilityLabel={p.label} placeholderTextColor="#6b756e" {...p} style={[s.input, p.style]} />;
export const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  btn: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 8, borderWidth: 2 },
  btnT: { fontSize: 17, fontWeight: '700' }, chip: { minHeight: MIN_TAP, paddingHorizontal: 14, borderRadius: 24, backgroundColor: '#efece4', justifyContent: 'center', marginRight: 8, marginBottom: 8 },
  chipT: { color: C.green, fontWeight: '700', fontSize: 15 }, tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginRight: 6, marginTop: 6, alignSelf: 'flex-start' },
  muted: { color: C.muted, fontSize: 14, marginTop: 4, lineHeight: 20 }, h2: { fontSize: 18, fontWeight: '800', color: C.text, marginBottom: 4 }, t: { fontSize: 16, color: C.text, lineHeight: 22 },
  err: { backgroundColor: '#fdecea', borderRadius: 12, padding: 12, marginBottom: 12 }, ok: { backgroundColor: C.freeBg, borderRadius: 12, padding: 12, marginBottom: 12 },
  input: { minHeight: MIN_TAP, borderWidth: 1, borderColor: '#b9c4bc', borderRadius: 10, paddingHorizontal: 12, fontSize: 16, backgroundColor: '#fff', color: C.text },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }, screen: { flex: 1, backgroundColor: C.bg }, pad: { padding: 14, paddingBottom: 40 },
});

// Bobble-hat carp (brand mascot, copied read-only from the theme assets) for empty, loading and success states.
const CARP = { empty: require('../../assets/brand/carp-empty.png'), loading: require('../../assets/brand/carp-happy.png'), success: require('../../assets/brand/carp-happy.png') };
export function Carp({ kind, text, testID, children }: { kind: 'empty' | 'loading' | 'success'; text: string; testID?: string; children?: React.ReactNode }) {
  const big = kind === 'empty'; return <View testID={testID || 'carp-' + kind} accessibilityLiveRegion={kind === 'loading' ? 'polite' : undefined} style={{ alignItems: 'center', paddingVertical: big ? 18 : 12 }}>
    <Image source={CARP[kind]} accessibilityIgnoresInvertColors accessible={false} style={{ width: big ? 120 : 72, height: big ? 135 : 72, borderRadius: big ? 0 : 36 }} resizeMode="contain" />
    {kind === 'loading' ? <ActivityIndicator color={C.black} style={{ marginTop: 8 }} /> : null}
    <Text style={{ marginTop: 8, fontSize: 16, fontWeight: '700', color: C.text, textAlign: 'center' }}>{text}</Text>{children}</View>; }
export const Loading = ({ text = 'Loading…' }: { text?: string }) => <View style={[s.screen, s.pad]}><Carp kind="loading" text={text} /></View>;
/** Status pill: colour + icon + word (never colour alone, never "Free"). */
export function Status({ st, testID, text }: { st: 'free' | 'held' | 'booked' | 'blocked' | 'closed' | 'checking'; testID?: string; text?: string }) {
  const m = { free: [C.freeBg, '#14532d', '✓', 'Available'], held: [C.heldBg, C.held, '⏳', 'Held'], booked: [C.bookedBg, C.booked, '✕', 'Booked'], blocked: ['#e6e6e6', '#333', '⛔', 'Closed'], closed: ['#e6e6e6', '#333', '⛔', 'Closed'], checking: ['#eef0f2', '#555', '…', 'Checking'] }[st];
  return <View style={{ backgroundColor: m[0], paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: m[1], fontWeight: '800' }} accessible={false}>{m[2]} </Text><Text testID={testID} style={{ color: m[1], fontWeight: '800' }}>{text || m[3]}</Text></View>; }
