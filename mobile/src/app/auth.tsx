import { useEffect, useState } from 'react'; import { View } from 'react-native'; import { router, useLocalSearchParams } from 'expo-router'; import { Err, Muted, s } from '@/src/components/ui'; import { sb } from '@/src/lib/sb';
// Deep link target: ecbookingtest://auth?code=... (magic link, PKCE)
export default function Auth() { const { code, error_description } = useLocalSearchParams<{ code?: string; error_description?: string }>(); const [err, setErr] = useState(error_description || '');
  useEffect(() => { if (code) sb().auth.exchangeCodeForSession(code).then(({ error }) => error ? setErr(error.message) : router.replace('/')); }, [code]);
  return <View style={[s.screen, s.pad]}>{err ? <Err text={err} /> : <Muted>Signing you in…</Muted>}</View>; }
