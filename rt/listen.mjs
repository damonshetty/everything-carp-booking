import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import ws from 'ws';
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, { realtime: { transport: ws } });
const t0 = Date.now(); let n = 0;
sb.channel('venue:900001:availability')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'swim_availability', filter: 'venue_id=eq.900001' },
      p => { n++; console.log(`EVENT ${p.eventType} state=${p.new?.state ?? '-'} nights=${p.new?.nights ?? p.old?.nights} swim=${(p.new?.swim_id ?? p.old?.swim_id ?? '').slice(-4)} +${Date.now()-t0}ms`); })
  .subscribe(s => console.log('STATUS', s, `+${Date.now()-t0}ms`));
setTimeout(() => { console.log('DONE events=' + n); process.exit(0); }, 60000);
