import { Stack } from 'expo-router'; import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'; import { StatusBar } from 'expo-status-bar'; import { Banner } from '@/src/components/Banner'; import { C } from '@/src/components/ui'; import { HeaderLogo } from '@/src/components/HeaderLogo';
// Start fetching the supabase-js chunk straight after the entry runs (in parallel with first paint), so data pages do not wait for it.
import { sbAsync } from "@/src/lib/sb"; if (typeof window !== "undefined") void sbAsync();
export default function Root() {
  return <SafeAreaProvider><SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.black }}><StatusBar style="light" /><Banner />
    <Stack screenOptions={{ headerStyle: { backgroundColor: C.black }, headerTintColor: C.gold, headerTitleStyle: { fontWeight: '800' }, headerRight: () => <HeaderLogo />, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="venue/[slug]" options={{ title: 'Venue' }} /><Stack.Screen name="book/[slug]" options={{ title: 'Pick a swim' }} />
      <Stack.Screen name="hold/[id]" options={{ title: 'Your hold' }} /><Stack.Screen name="booking/[id]" options={{ title: 'Your ticket' }} />
      <Stack.Screen name="login" options={{ title: 'Sign in' }} /><Stack.Screen name="auth" options={{ title: 'Signing in…' }} /><Stack.Screen name="dashboard" options={{ title: 'Venue dashboard' }} />
    </Stack></SafeAreaView></SafeAreaProvider>; }
