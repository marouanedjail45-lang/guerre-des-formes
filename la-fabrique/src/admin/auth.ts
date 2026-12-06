// Connexion du gérant (Supabase Auth, e-mail + mot de passe). La session est gardée par
// supabase-js (localStorage) : le gérant reste connecté sur son téléphone.
import type { SupabaseClient } from '@supabase/supabase-js';

export type AuthState = { status: 'out' } | { status: 'in'; email: string } | { status: 'refused'; email: string };

/** Le compte connecté est-il gérant ? (fonction SQL is_admin) */
async function checkAdmin(sb: SupabaseClient): Promise<boolean> {
  const { data, error } = await sb.rpc('is_admin');
  if (error) throw error;
  return data === true;
}

export async function currentState(sb: SupabaseClient): Promise<AuthState> {
  const { data } = await sb.auth.getSession();
  const email = data.session?.user.email;
  if (!data.session) return { status: 'out' };
  return (await checkAdmin(sb)) ? { status: 'in', email: email ?? '' } : { status: 'refused', email: email ?? '' };
}

export async function login(sb: SupabaseClient, email: string, password: string): Promise<{ ok: true; state: AuthState } | { ok: false; message: string }> {
  if (!email.trim() || !password) return { ok: false, message: 'Indiquez votre e-mail et votre mot de passe.' };
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    const bad = /invalid|credentials/i.test(error.message);
    return {
      ok: false,
      message: bad ? 'E-mail ou mot de passe incorrect.' : 'Connexion impossible. Vérifiez le réseau et réessayez.',
    };
  }
  try {
    return { ok: true, state: await currentState(sb) };
  } catch {
    return { ok: false, message: 'Connexion impossible. Vérifiez le réseau et réessayez.' };
  }
}

export async function logout(sb: SupabaseClient): Promise<void> {
  await sb.auth.signOut();
}
