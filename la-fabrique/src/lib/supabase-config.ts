// Configuration publique Supabase (inlinée au build), sans charger supabase-js :
// le formulaire de réservation et la carte n'en ont pas besoin (bundle plus léger).

/** Configuration publique, ou null si absente (build local, aperçu : site statique). */
export function supabaseConfig(): { url: string; anonKey: string } | null {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const anonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  return url && anonKey ? { url: url.replace(/\/$/, ''), anonKey } : null;
}
