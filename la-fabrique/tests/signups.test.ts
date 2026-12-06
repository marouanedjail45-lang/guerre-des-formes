// Inscriptions fermées (0005) : le service Auth ne peut plus créer de compte, l'administrateur (SQL) si.
import { describe, expect, it } from 'vitest';
import { makeDb } from './pg';

describe('inscriptions fermées', () => {
  it('refuse une création de compte par le service Auth (inscription, invitation)', async () => {
    const db = await makeDb();
    await db.exec('set role supabase_auth_admin');
    await expect(db.query(`insert into auth.users (email) values ('intrus@example.com')`)).rejects.toThrow('Inscriptions fermées.');
    await db.exec('reset role');
    expect((await db.query<{ n: number }>('select count(*)::int n from auth.users')).rows[0].n).toBe(0);
  });

  it('laisse l’administrateur créer un compte gérant en SQL', async () => {
    const db = await makeDb();
    await db.query(`insert into auth.users (email) values ('gerant@example.com')`);
    expect((await db.query<{ n: number }>('select count(*)::int n from auth.users')).rows[0].n).toBe(1);
  });

  it('la fonction n’est pas appelable par le public', async () => {
    const db = await makeDb();
    const r = await db.query<{ ok: boolean }>(`select has_function_privilege('anon', 'public.block_signups()', 'execute') as ok`);
    expect(r.rows[0].ok).toBe(false);
  });
});
