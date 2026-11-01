// Loaded on demand (its own JS chunk): supabase-js + URL polyfill are not in the first-load bundle.
import 'react-native-url-polyfill/auto'; import { createClient } from '@supabase/supabase-js'; import AsyncStorage from '@react-native-async-storage/async-storage'; import { Platform } from 'react-native';
export const make = (url: string, key: string) => createClient(url, key, {
  auth: { storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce' } });
