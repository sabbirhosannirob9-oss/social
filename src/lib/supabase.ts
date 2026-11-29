
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://rimuhzvawufdptutalhh.supabase.co';

const SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_3zOGIvOlVskEuxgGDWhelQ_ygKY16kw';

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      storage: localStorage
    },
    realtime: {
      params: {
        eventsPerSecond: 10
      }
    }
  }
);
