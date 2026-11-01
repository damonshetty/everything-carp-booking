import { useEffect, useState } from 'react'; import type { User } from '@supabase/supabase-js'; import { sbAsync } from './sb';
export function useUser() { const [u, setU] = useState<User | null | undefined>(undefined);
  useEffect(() => { let off = false, unsub = () => {}; sbAsync().then(c => { if (off) return; c.auth.getSession().then(({ data }) => !off && setU(data.session?.user ?? null)); const { data } = c.auth.onAuthStateChange((_e, s) => !off && setU(s?.user ?? null)); unsub = () => data.subscription.unsubscribe(); }); return () => { off = true; unsub(); }; }, []);
  return u; }
