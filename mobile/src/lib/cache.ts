import AsyncStorage from '@react-native-async-storage/async-storage';
// Offline-first cache: venue list, prices and the last 5 venues opened (with lakes + swims), so the app opens instantly with no signal.
const K = 'ec-cache-v1:';
export async function getCache<T>(key: string): Promise<{ at: number; data: T } | null> { try { const s = await AsyncStorage.getItem(K + key); return s ? JSON.parse(s) : null; } catch { return null; } }
export async function setCache(key: string, data: unknown) { try { await AsyncStorage.setItem(K + key, JSON.stringify({ at: Date.now(), data })); } catch {} }
export async function pushRecent(slug: string) { const r = (await getCache<string[]>('recent'))?.data || []; await setCache('recent', [slug, ...r.filter(x => x !== slug)].slice(0, 5)); }
export const ago = (at: number) => { const m = Math.round((Date.now() - at) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
