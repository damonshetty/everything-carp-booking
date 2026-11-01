import { useCallback, useEffect, useState } from 'react'; import { FlatList, Pressable, Text, View } from 'react-native'; import { router, useFocusEffect } from 'expo-router';
import { fmt, parseRange, friendlyError, WAITLIST_HOW, offerLeftText, freedAgoText, queueText, waitMissText, venueClosedText } from '@shared'; import { Btn, Card, Carp, Err, Muted, Tag, s } from '@/src/components/ui'; import { useUser } from '@/src/lib/useUser'; import { useCached } from '@/src/lib/useCached'; import { sb, sbAsync } from '@/src/lib/sb'; import { ago } from '@/src/lib/cache';
export default function Bookings() { const u = useUser();
  const { data, at, err, refresh } = useCached(u ? 'bookings:' + u.id : null, async () => { const r = await sb().from('bookings').select('*, swims(name), venues(name,slug)').eq('user_id', u!.id).order('created_at', { ascending: false }); if (r.error) throw r.error;
    return (r.data || []).filter((x: any, i: number, a: any[]) => !x.group_id || a.findIndex(y => y.group_id === x.group_id) === i); });
  const [wl, setWl] = useState<any[]>([]); const [wErr, setWErr] = useState(''); const [, tick] = useState(0);
  const loadWl = async () => { if (!u) return; const r = await sb().rpc('my_waitlist'); if (!r.error) setWl(r.data || []); };
  useFocusEffect(useCallback(() => { if (u) { refresh(); loadWl(); } }, [u]));
  useEffect(() => { if (!u) return; let off = false, ch: any = null; sbAsync().then(c => { if (!off) ch = c.channel('wl-' + u.id).on('postgres_changes', { event: '*', schema: 'public', table: 'swim_availability' }, () => loadWl()).subscribe(); });
    const t = setInterval(() => { tick(x => x + 1); }, 30000); const t2 = setInterval(loadWl, 60000); return () => { off = true; if (ch) sbAsync().then(c => c.removeChannel(ch)); clearInterval(t); clearInterval(t2); }; }, [u]);
  async function claim(w: any) { setWErr(''); try { const { data, error } = await sb().rpc('claim_waitlist', { p_id: w.id }); if (error) throw error;
      if (data?.ok) return router.push(`/hold/${data.hold_id}`);
      setWErr(waitMissText(data?.reason)); loadWl(); } catch (e: any) { setWErr(friendlyError(e).text); loadWl(); } }
  async function leave(w: any) { await sb().rpc('leave_waitlist', { p_id: w.id }); loadWl(); }
  const waitHeader = wl.length ? <Card testID="waitlist"><Text style={[s.t, { fontWeight: '800' }]}>🔔 Waitlist</Text>
    <Muted testID="waitlist-how">{WAITLIST_HOW}</Muted>{wErr ? <Err text={wErr} /> : null}
    {wl.map(w => { const [a, d] = parseRange(w.nights); const offer = w.status === 'notified' && new Date(w.offer_expires_at).getTime() > Date.now(); return <View key={w.id} testID="waitlist-row" style={{ paddingVertical: 6, borderTopWidth: 1, borderColor: '#eee' }}>
      <Text style={[s.t, { fontWeight: '700' }]}>{w.venue_name} · {w.swim_name} · {fmt(a)} to {fmt(d)}</Text>
      {offer ? <><Text testID="waitlist-offer" style={[s.t, { fontWeight: '800' }]}>It's free and it's your turn. {offerLeftText(w.offer_expires_at)}</Text>
          {w.freed_at ? <Muted testID="waitlist-freed">{freedAgoText(w.freed_at)}</Muted> : null}
          <Btn testID="waitlist-claim" title="Hold it now for 10 minutes" label={`Hold ${w.swim_name} now`} onPress={() => claim(w)} /></>
        : w.status === 'passed' ? <Muted testID="waitlist-passed">Your 30 minutes ran out, so it went to the next angler. Join again from the venue page if you still want it.</Muted>
        : <>{w.cancel_reason === 'venue_closed' ? <Muted testID="waitlist-venue-closed">{venueClosedText(a, d)}</Muted> : null}<Muted testID="waitlist-pos">{queueText(w.queue_pos)}{w.missed_at ? ' Someone else got there first last time; you kept your place.' : ''}</Muted></>}
      {w.status !== 'passed' ? <Btn testID="waitlist-leave" kind="secondary" title="Leave waitlist" onPress={() => leave(w)} /> : null}</View>; })}</Card> : null;
  if (u === null) return <View style={[s.screen, s.pad]}><Carp kind="empty" text="Sign in to see your tickets." /><Btn testID="signin" title="Sign in to see your bookings" onPress={() => router.push('/login?next=/bookings')} /></View>;
  return <FlatList style={s.screen} contentContainerStyle={s.pad} data={data || []} keyExtractor={x => x.id} ListHeaderComponent={<>{err ? <Err text={data ? `Offline: saved ${at ? ago(at) : ''}` : err} onRetry={refresh} /> : null}{waitHeader}</>}
    ListEmptyComponent={<Card>{data ? <Carp kind="empty" testID="bookings-empty" text="No bookings yet. Find a swim and get the rods out!"><Btn title="Find a venue" onPress={() => router.push('/')} /></Carp> : <Carp kind="loading" text="Loading your bookings…" />}</Card>}
    renderItem={({ item: x }) => { const [a, d] = parseRange(x.nights); return <Pressable testID="booking-card" accessibilityRole="button" accessibilityLabel={`${x.venues.name}, ${fmt(a)} to ${fmt(d)}, ${x.status}`} onPress={() => router.push(`/booking/${x.id}`)}>
      <Card><Text style={[s.t, { fontWeight: '800' }]}>{x.venues.name}</Text><Text style={s.t}>{x.is_exclusive ? 'Whole lake exclusive' : x.swims.name} · {fmt(a)} to {fmt(d)}</Text>
        <View style={s.row}><Tag title={x.status} tone={x.status === 'confirmed' ? 'free' : 'booked'} /><Muted>Ref {x.ref}</Muted></View></Card></Pressable>; }} />; }
