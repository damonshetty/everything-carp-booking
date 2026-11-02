import { useEffect, useState } from 'react'; import { ScrollView, Text, Switch, View } from 'react-native'; import { MARKETING_LABEL, MARKETING_SUBLINE } from '@shared'; import { router } from 'expo-router'; import { Btn, Card, H2, Muted, s } from '@/src/components/ui'; import { useUser } from '@/src/lib/useUser'; import { sb } from '@/src/lib/sb';
export default function Account() { const u = useUser(); const [staff, setStaff] = useState(false); const [mk, setMk] = useState<boolean | null>(null);
  useEffect(() => { if (u) sb().from('marketing_consent').select('opted_in').maybeSingle().then(r => setMk(!!r.data?.opted_in)); }, [u]);
  async function toggle(v: boolean) { const prev = mk; setMk(v); const { error } = await sb().rpc('set_marketing_consent', { p_opt_in: v, p_source: 'account' }); if (error) setMk(prev); }
  useEffect(() => { if (u) sb().from('venue_staff').select('venue_id').eq('user_id', u.id).then(r => setStaff(!!r.data?.length)); else setStaff(false); }, [u]);
  return <ScrollView style={s.screen} contentContainerStyle={s.pad}>{u ? <><Card><H2>Signed in</H2><Text testID="who" style={s.t}>{u.email}</Text><Muted>Fake test account</Muted></Card>
    {staff && <Btn testID="open-dashboard" title="Open venue dashboard" onPress={() => router.push('/dashboard')} />}
    <Card style={{ marginTop: 12 }}><Muted>Payment cards: stored by Stripe later, never by us.</Muted><Muted>Privacy and data (test build): booking names, phone numbers and notes are removed 12 months after your fishing date.</Muted></Card>
    <Card style={{ marginTop: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}><View style={{ flex: 1 }}><Text style={[s.t, { fontWeight: '700' }]}>{MARKETING_LABEL}</Text><Muted>{MARKETING_SUBLINE}</Muted></View>
      <Switch testID="account-marketing" accessibilityLabel={MARKETING_LABEL} value={!!mk} disabled={mk === null} onValueChange={toggle} /></View></Card>
    <Btn testID="signout" kind="secondary" title="Sign out" onPress={() => sb().auth.signOut()} /></> : <Btn testID="signin" title="Sign in" onPress={() => router.push('/login')} />}</ScrollView>; }
