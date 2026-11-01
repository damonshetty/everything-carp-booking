import { useEffect, useState } from 'react'; import { ScrollView, Text } from 'react-native'; import { router } from 'expo-router'; import { Btn, Card, H2, Muted, s } from '@/src/components/ui'; import { useUser } from '@/src/lib/useUser'; import { sb } from '@/src/lib/sb';
export default function Account() { const u = useUser(); const [staff, setStaff] = useState(false);
  useEffect(() => { if (u) sb().from('venue_staff').select('venue_id').eq('user_id', u.id).then(r => setStaff(!!r.data?.length)); else setStaff(false); }, [u]);
  return <ScrollView style={s.screen} contentContainerStyle={s.pad}>{u ? <><Card><H2>Signed in</H2><Text testID="who" style={s.t}>{u.email}</Text><Muted>Fake test account</Muted></Card>
    {staff && <Btn testID="open-dashboard" title="Open venue dashboard" onPress={() => router.push('/dashboard')} />}
    <Card style={{ marginTop: 12 }}><Muted>Payment cards: stored by Stripe later, never by us.</Muted><Muted>Privacy and data (test build).</Muted></Card>
    <Btn testID="signout" kind="secondary" title="Sign out" onPress={() => sb().auth.signOut()} /></> : <Btn testID="signin" title="Sign in" onPress={() => router.push('/login')} />}</ScrollView>; }
