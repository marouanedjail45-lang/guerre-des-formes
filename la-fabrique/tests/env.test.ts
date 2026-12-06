import { describe, it, expect } from 'vitest';
import { serviceKey } from '../supabase/functions/_shared/env.ts';

const from = (vars: Record<string, string>) => (k: string) => vars[k];

describe('serviceKey', () => {
  it('lit SUPABASE_SERVICE_ROLE_KEY en priorité', () =>
    expect(serviceKey(from({ SUPABASE_SERVICE_ROLE_KEY: 'legacy', SUPABASE_SECRET_KEY: 'sb_secret' }))).toBe('legacy'));
  it('à défaut, SUPABASE_SECRET_KEY', () => expect(serviceKey(from({ SUPABASE_SECRET_KEY: 'sb_secret' }))).toBe('sb_secret'));
  it('ignore une valeur vide', () =>
    expect(serviceKey(from({ SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_SECRET_KEY: 'sb_secret' }))).toBe('sb_secret'));
  it('aucune : erreur en français', () =>
    expect(() => serviceKey(from({}))).toThrow('Variable d’environnement manquante : SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_SECRET_KEY)'));
});
