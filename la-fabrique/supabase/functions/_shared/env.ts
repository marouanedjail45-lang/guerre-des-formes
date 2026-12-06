// Lecture des variables d'environnement des fonctions, indépendante de Deno (testée avec vitest).

/**
 * Clé serveur Supabase : SUPABASE_SERVICE_ROLE_KEY (fournie automatiquement aux fonctions),
 * sinon SUPABASE_SECRET_KEY (nouvelles clés « sb_secret_… »).
 */
export function serviceKey(get: (k: string) => string | undefined): string {
  const v = get('SUPABASE_SERVICE_ROLE_KEY') || get('SUPABASE_SECRET_KEY');
  if (!v) throw new Error('Variable d’environnement manquante : SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_SECRET_KEY)');
  return v;
}
