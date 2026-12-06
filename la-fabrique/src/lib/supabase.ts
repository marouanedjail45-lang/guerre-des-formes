// Client Supabase du navigateur, partagé par la carte, la réservation et l'espace gérant.
// Sans PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY (build local, aperçu), renvoie null :
// le site reste entièrement statique.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  client = url && key ? createClient(url, key) : null;
  return client;
}
