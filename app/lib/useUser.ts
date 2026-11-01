'use client';
import { useEffect, useState } from 'react'; import { sb } from './sb';
export function useUser() {
  const [u, setU] = useState<any>(undefined);
  useEffect(() => { sb().auth.getUser().then(r => setU(r.data.user ?? null)); const { data } = sb().auth.onAuthStateChange((_e, s) => setU(s?.user ?? null)); return () => data.subscription.unsubscribe(); }, []);
  return u;
}
