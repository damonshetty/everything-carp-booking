import { useCallback, useState } from 'react'; import { FlatList, Pressable, Text, View } from 'react-native'; import { router, useFocusEffect } from 'expo-router';
import { fmt, parseRange } from '@shared'; import { Btn, Card, Carp, Err, Muted, Tag, s } from '@/src/components/ui'; import { useUser } from '@/src/lib/useUser'; import { useCached } from '@/src/lib/useCached'; import { sb } from '@/src/lib/sb'; import { ago } from '@/src/lib/cache';
export default function Bookings() { const u = useUser();
  const { data, at, err, refresh } = useCached(u ? 'bookings:' + u.id : null, async () => { const r = await sb().from('bookings').select('*, swims(name), venues(name,slug)').eq('user_id', u!.id).order('created_at', { ascending: false }); if (r.error) throw r.error;
    return (r.data || []).filter((x: any, i: number, a: any[]) => !x.group_id || a.findIndex(y => y.group_id === x.group_id) === i); });
  useFocusEffect(useCallback(() => { if (u) refresh(); }, [u]));
  if (u === null) return <View style={[s.screen, s.pad]}><Carp kind="empty" text="Sign in to see your tickets." /><Btn testID="signin" title="Sign in to see your bookings" onPress={() => router.push('/login?next=/bookings')} /></View>;
  return <FlatList style={s.screen} contentContainerStyle={s.pad} data={data || []} keyExtractor={x => x.id} ListHeaderComponent={err ? <Err text={data ? `Offline: saved ${at ? ago(at) : ''}` : err} onRetry={refresh} /> : undefined}
    ListEmptyComponent={<Card>{data ? <Carp kind="empty" testID="bookings-empty" text="No bookings yet. Find a swim and get the rods out!"><Btn title="Find a venue" onPress={() => router.push('/')} /></Carp> : <Carp kind="loading" text="Loading your bookings…" />}</Card>}
    renderItem={({ item: x }) => { const [a, d] = parseRange(x.nights); return <Pressable testID="booking-card" accessibilityRole="button" accessibilityLabel={`${x.venues.name}, ${fmt(a)} to ${fmt(d)}, ${x.status}`} onPress={() => router.push(`/booking/${x.id}`)}>
      <Card><Text style={[s.t, { fontWeight: '800' }]}>{x.venues.name}</Text><Text style={s.t}>{x.is_exclusive ? 'Whole lake exclusive' : x.swims.name} · {fmt(a)} to {fmt(d)}</Text>
        <View style={s.row}><Tag title={x.status} tone={x.status === 'confirmed' ? 'free' : 'booked'} /><Muted>Ref {x.ref}</Muted></View></Card></Pressable>; }} />; }
