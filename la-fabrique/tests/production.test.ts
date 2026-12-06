// Mise en production (0004_production.sql) : purge RGPD et droits explicites sur les tables.
// tests/pg.ts n'accorde plus rien par défaut : ces tests prouvent que les migrations suffisent.
import { describe, it, expect, beforeEach } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { makeDb } from './pg';

let db: PGlite;

async function as<T>(role: 'anon' | 'authenticated' | 'service_role', fn: () => Promise<T>, uid = ''): Promise<T> {
  await db.exec(`set test.uid = '${uid}'; set role ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; set test.uid = ''`);
  }
}

/** Réservation insérée directement (dates passées : create_reservation les refuserait). */
const insert = (day: string) =>
  db.query(`insert into reservations (day, slot, service, party, name, email) values ($1, '19:00', 'soir', 2, 'Camille', 'c@example.fr')`, [day]);
const days = async () =>
  (await db.query<{ d: string }>(`select to_char(day, 'YYYY-MM-DD') as d from reservations order by day`)).rows.map((r) => r.d);

beforeEach(async () => {
  db = await makeDb();
  await db.exec(`set test.now = '2026-12-06 10:00'`);
});

describe('purge_old_reservations()', () => {
  it('supprime les réservations de plus de 12 mois après la visite, renvoie leur nombre', async () => {
    for (const d of ['2025-11-30', '2025-12-05', '2025-12-06', '2026-06-01', '2026-12-12']) await insert(d);
    const r = await db.query<{ n: number }>(`select public.purge_old_reservations() as n`);
    expect(r.rows[0].n).toBe(2);
    expect(await days()).toEqual(['2025-12-06', '2026-06-01', '2026-12-12']);
    expect((await db.query<{ n: number }>(`select public.purge_old_reservations() as n`)).rows[0].n).toBe(0);
  });

  it('suit l’heure de Paris (now_paris)', async () => {
    await insert('2025-12-06');
    await db.exec(`set test.now = '2026-12-07 00:30'`);
    expect((await db.query<{ n: number }>(`select public.purge_old_reservations() as n`)).rows[0].n).toBe(1);
  });

  it('interdite à anon et authenticated, même gérant', async () => {
    await db.exec(`insert into admins (user_id) values ('11111111-1111-4111-8111-111111111111')`);
    await as('anon', () => expect(db.query(`select public.purge_old_reservations()`)).rejects.toThrow(/permission denied/));
    await as(
      'authenticated',
      () => expect(db.query(`select public.purge_old_reservations()`)).rejects.toThrow(/permission denied/),
      '11111111-1111-4111-8111-111111111111',
    );
  });

  it('security definer, search_path figé', async () => {
    const r = await db.query<{ secdef: boolean; config: string[] | null }>(
      `select prosecdef as secdef, proconfig as config from pg_proc where proname = 'purge_old_reservations'`,
    );
    expect(r.rows).toEqual([{ secdef: true, config: ['search_path=public'] }]);
  });
});

describe('droits explicites sur les tables', () => {
  beforeEach(async () => {
    await db.exec(`
      insert into closures (day, service, reason) values ('2026-12-24', null, 'Vacances de la cheffe');
      insert into menu_items (category, name, price_cents) values ('boissons', 'Latte', 450);
    `);
  });

  it('anon lit le jour et le service des fermetures, pas leur motif', async () => {
    await as('anon', async () => {
      const r = await db.query<{ id: number; day: string; service: string | null }>(
        `select id, to_char(day, 'YYYY-MM-DD') as day, service from closures`,
      );
      expect(r.rows).toEqual([{ id: 1, day: '2026-12-24', service: null }]);
      await expect(db.query(`select reason from closures`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select * from closures`)).rejects.toThrow(/permission denied/);
    });
  });

  it('anon lit la carte et les réglages, rien d’autre', async () => {
    await as('anon', async () => {
      expect((await db.query(`select name from menu_items`)).rows).toEqual([{ name: 'Latte' }]);
      expect((await db.query(`select max_party from settings`)).rows).toEqual([{ max_party: 8 }]);
      await expect(db.query(`select * from reservations`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select * from admins`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`insert into closures (day) values ('2026-12-25')`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`update settings set max_party = 2`)).rejects.toThrow(/permission denied/);
    });
  });

  it('authenticated lit le motif des fermetures (la RLS filtre le reste)', async () => {
    await as('authenticated', async () => {
      expect((await db.query(`select reason from closures`)).rows).toEqual([{ reason: 'Vacances de la cheffe' }]);
      await expect(db.query(`delete from reservations`)).rejects.toThrow(/permission denied/);
    });
  });

  it('service_role lit les réservations (e-mail d’annulation)', async () => {
    await insert('2026-12-12');
    await as('service_role', async () => {
      expect((await db.query(`select name from reservations`)).rows).toEqual([{ name: 'Camille' }]);
    });
  });
});
