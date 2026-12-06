// Client Supabase du navigateur, partagé par la carte, la réservation et l'espace gérant.
// Sans PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY (build local, aperçu), renvoie null :
// le site reste entièrement statique.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** Configuration publique (inlinée au build), ou null si absente. */
export function supabaseConfig(): { url: string; anonKey: string } | null {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const anonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  return url && anonKey ? { url: url.replace(/\/$/, ''), anonKey } : null;
}

let client: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const cfg = supabaseConfig();
  client = cfg ? createClient(cfg.url, cfg.anonKey) : null;
  return client;
}
