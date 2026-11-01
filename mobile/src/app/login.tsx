import { useState } from 'react'; import { ScrollView } from 'react-native'; import { router, useLocalSearchParams } from 'expo-router'; import * as Linking from 'expo-linking';
import { Btn, Card, Err, Field, H2, Muted, Ok, s } from '@/src/components/ui'; import { sb, TEST_LOGIN_URL, withTimeout } from '@/src/lib/sb';
export default function Login() { const { next } = useLocalSearchParams<{ next?: string }>(); const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  const done = () => (next ? router.replace(next as any) : router.back());
  async function testUser(who: 'a' | 'b' | 'staff') { setErr(''); setBusy(who); try { // box-only helper: the web app on localhost signs in with the password kept server-side
      const r = await withTimeout(fetch(TEST_LOGIN_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })); const t = await r.json(); if (!r.ok) throw new Error(t.error);
      await sb().auth.setSession(t); done(); } catch (e: any) { setErr('Test login helper not reachable from this device. Use email + test password below.'); setEmail({ a: 'angler-a@example.com', b: 'angler-b@example.com', staff: 'staff-test@example.com' }[who]); } finally { setBusy(''); } }
  async function password() { setErr(''); setBusy('pw'); const { error } = await sb().auth.signInWithPassword({ email, password: pw }); setBusy(''); if (error) setErr(error.message); else done(); }
  async function magic() { setErr(''); setBusy('ml'); const { error } = await sb().auth.signInWithOtp({ email, options: { emailRedirectTo: Linking.createURL('auth'), shouldCreateUser: false } }); setBusy(''); error ? setErr(error.message) : setMsg('Check your email for a sign-in link. It opens this app.'); }
  return <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
    <Card><H2>Test users (fake)</H2><Muted>One tap. Only works while the box's test web app is reachable.</Muted>
      <Btn testID="login-a" title="Angler A (angler-a@example.com)" busy={busy === 'a'} onPress={() => testUser('a')} /><Btn testID="login-b" kind="secondary" title="Angler B" busy={busy === 'b'} onPress={() => testUser('b')} /><Btn testID="login-staff" kind="secondary" title="Venue staff (Example Lakes)" busy={busy === 'staff'} onPress={() => testUser('staff')} /></Card>
    {err ? <Err text={err} /> : null}{msg ? <Ok text={msg} /> : null}
    <Card><H2>Email</H2><Field testID="email" label="Email" placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />
      <Btn testID="magic" kind="secondary" title="Email me a magic link" busy={busy === 'ml'} disabled={!email.includes('@')} onPress={magic} />
      <Field testID="password" label="Test password" placeholder="Test password" secureTextEntry value={pw} onChangeText={setPw} style={{ marginTop: 12 }} /><Btn testID="pw-login" title="Sign in with password" busy={busy === 'pw'} disabled={!email || !pw} onPress={password} /></Card></ScrollView>; }
