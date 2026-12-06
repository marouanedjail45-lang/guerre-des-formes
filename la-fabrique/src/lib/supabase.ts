// Client Supabase du navigateur (espace gérant). La carte et la réservation passent par
// des appels REST directs (voir supabase-config.ts) pour ne pas charger supabase-js.
// Sans PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY (build local, aperçu), renvoie null :
// le site reste entièrement statique.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabaseConfig } from './supabase-config';

export { supabaseConfig };

let client: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const cfg = supabaseConfig();
  client = cfg ? createClient(cfg.url, cfg.anonKey) : null;
  return client;
}
