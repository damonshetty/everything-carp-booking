import { useEffect, useState } from 'react'; import type { User } from '@supabase/supabase-js'; import { sb } from './sb';
export function useUser() { const [u, setU] = useState<User | null | undefined>(undefined);
  useEffect(() => { sb().auth.getSession().then(({ data }) => setU(data.session?.user ?? null)); const { data } = sb().auth.onAuthStateChange((_e, s) => setU(s?.user ?? null)); return () => data.subscription.unsubscribe(); }, []);
  return u; }
