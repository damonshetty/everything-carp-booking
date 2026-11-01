import 'react-native-url-polyfill/auto'; import { createClient, SupabaseClient } from '@supabase/supabase-js'; import AsyncStorage from '@react-native-async-storage/async-storage'; import Constants from 'expo-constants'; import { Platform } from 'react-native';
const extra: any = Constants.expoConfig?.extra || {};
export const TEST_MODE = !!extra.testMode; export const TEST_LOGIN_URL: string = extra.testLoginUrl;
let c: SupabaseClient | null = null;
export const sb = () => (c ??= createClient(extra.supabaseUrl, extra.supabaseKey, {
  auth: { storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce' } }));
/** Run a query with a timeout so bad lake signal fails fast with a retry, instead of hanging. */
export async function withTimeout<T>(p: PromiseLike<T>, ms = 8000): Promise<T> {
  let t: any; const to = new Promise<never>((_, rej) => { t = setTimeout(() => rej(new Error('Network timeout')), ms); });
  try { return await Promise.race([Promise.resolve(p), to]); } finally { clearTimeout(t); } }
