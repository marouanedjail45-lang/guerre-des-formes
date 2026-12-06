// Espace gérant : droits (RLS) et fonctions d'administration (0003_admin.sql).
import { describe, it, expect, beforeEach } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { makeDb } from './pg';

const SAT = '2026-12-12';
const ADMIN = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

let db: PGlite;

/** Exécute fn sous un rôle Supabase, avec auth.uid() = uid (ou null). */
async function as<T>(role: 'anon' | 'authenticated', uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set test.uid = '${uid ?? ''}'; set role ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; set test.uid = ''`);
  }
}
const asAdmin = <T>(fn: () => Promise<T>) => as('authenticated', ADMIN, fn);
const asUser = <T>(fn: () => Promise<T>) => as('authenticated', OTHER, fn);

function book(day: string, slot: string, party: number, email = 'camille@example.fr', source = 'web') {
  return db.query<{ id: string }>(
    `select * from create_reservation($1, $2, $3, 'Camille', $4, '0600000000', null, $5, true)`,
    [day, slot, party, email, source],
  );
}

function adminAdd(day: string, slot: string, party: number, email: string | null = '') {
  return db.query<{ id: string }>(
    `select admin_add_reservation($1, $2, $3, 'Dominique', $4, '06 11 22 33 44', 'Au téléphone') as id`,
    [day, slot, party, email],
  );
}

async function expectRefused(p: Promise<unknown>, message: string | RegExp) {
  await expect(p).rejects.toMatchObject({ message: typeof message === 'string' ? message : expect.stringMatching(message) });
}

const count = async (sql: string) => (await db.query(sql)).rows.length;

beforeEach(async () => {
  db = await makeDb();
  await db.exec(`
    set test.now = '2026-12-06 10:00';
    insert into admins (user_id) values ('${ADMIN}');
    insert into menu_items (category, name, price_cents, visible, position)
    values ('boissons', 'Latte', 450, true, 1), ('plats', 'Secret', 1200, false, 2);
  `);
  await book(SAT, '12:00', 2);
  await book(SAT, '13:00', 4);
  await db.exec(`update reservations set status = 'cancelled' where party = 4`);
});

describe('is_admin()', () => {
  it('vrai pour un gérant, faux pour un autre compte, refusé à anon', async () => {
    expect(await asAdmin(async () => (await db.query<{ a: boolean }>(`select is_admin() as a`)).rows[0].a)).toBe(true);
    expect(await asUser(async () => (await db.query<{ a: boolean }>(`select is_admin() as a`)).rows[0].a)).toBe(false);
    await as('anon', null, () => expect(db.query(`select is_admin()`)).rejects.toThrow(/permission denied/));
  });
});

describe('compte connecté non gérant', () => {
  it('ne voit aucune réservation et ne peut rien modifier', async () => {
    await asUser(async () => {
      expect(await count(`select * from reservations`)).toBe(0);
      expect((await db.query(`update reservations set status = 'arrived'`)).affectedRows).toBe(0);
      await expect(
        db.query(`insert into reservations (day, slot, service, party, name, email) values ('${SAT}', '12:00', 'brunch', 2, 'x', 'x@x.fr')`),
      ).rejects.toThrow(/row-level security/);
    });
    expect(await count(`select * from reservations where status = 'arrived'`)).toBe(0);
  });

  it('carte : ne voit pas les plats masqués, modification refusée', async () => {
    await asUser(async () => {
      expect(await count(`select * from menu_items`)).toBe(1);
      expect((await db.query(`update menu_items set price_cents = 1`)).affectedRows).toBe(0);
      expect((await db.query(`delete from menu_items`)).affectedRows).toBe(0);
      await expect(db.query(`insert into menu_items (category, name, price_cents) values ('plats', 'x', 1)`)).rejects.toThrow(
        /row-level security/,
      );
    });
    expect((await db.query<{ p: number }>(`select price_cents as p from menu_items where name = 'Latte'`)).rows[0].p).toBe(450);
  });

  it('fermetures et réglages : refusés', async () => {
    await asUser(async () => {
      await expect(db.query(`insert into closures (day) values ('${SAT}')`)).rejects.toThrow(/row-level security/);
      expect((await db.query(`update settings set online_capacity = 99`)).affectedRows).toBe(0);
    });
    expect((await db.query<{ c: number }>(`select online_capacity as c from settings`)).rows[0].c).toBe(18);
  });

  it('admin_add_reservation : « Accès réservé au gérant. »', async () => {
    await asUser(() => expectRefused(adminAdd(SAT, '14:00', 2), 'Accès réservé au gérant.'));
    expect(await count(`select * from reservations`)).toBe(2);
  });

  it('anon ne peut pas appeler admin_add_reservation', async () => {
    await as('anon', null, () => expect(adminAdd(SAT, '14:00', 2)).rejects.toThrow(/permission denied/));
  });
});

describe('gérant', () => {
  it('voit toutes les réservations, annulées comprises', async () => {
    await asAdmin(async () => expect(await count(`select * from reservations`)).toBe(2));
  });

  it('change le statut : arrivé, pas venu, annulé', async () => {
    await asAdmin(async () => {
      const r = await db.query<{ status: string }>(
        `update reservations set status = 'arrived' where party = 2 returning status`,
      );
      expect(r.rows).toEqual([{ status: 'arrived' }]);
      await db.query(`update reservations set status = 'no_show' where party = 2`);
      await db.query(`update reservations set status = 'cancelled' where party = 2`);
    });
    expect(await count(`select * from reservations where status = 'cancelled'`)).toBe(2);
  });

  it('ne peut pas supprimer une réservation (historique conservé)', async () => {
    await asAdmin(() => expect(db.query(`delete from reservations`)).rejects.toThrow(/permission denied/));
    expect(await count(`select * from reservations`)).toBe(2);
  });

  it('ajoute et retire une fermeture', async () => {
    await asAdmin(async () => {
      await db.query(`insert into closures (day, service, reason) values ('${SAT}', 'soir', 'Privatisation')`);
      await db.query(`insert into closures (day) values ('2026-12-24')`);
      expect(await count(`select * from closures`)).toBe(2);
      expect((await db.query(`delete from closures where day = '2026-12-24'`)).affectedRows).toBe(1);
    });
    expect(await count(`select * from closures`)).toBe(1);
  });

  it('carte : voit tout, change un prix, ajoute, masque, supprime', async () => {
    await asAdmin(async () => {
      expect(await count(`select * from menu_items`)).toBe(2);
      expect((await db.query(`update menu_items set price_cents = 480 where name = 'Latte'`)).affectedRows).toBe(1);
      await db.query(`insert into menu_items (category, name, price_cents, moments) values ('desserts', 'Cookie', 350, '{coffee}')`);
      await db.query(`update menu_items set visible = false where name = 'Cookie'`);
      expect((await db.query(`delete from menu_items where name = 'Secret'`)).affectedRows).toBe(1);
    });
    const r = await db.query<{ name: string; price_cents: number; visible: boolean }>(
      `select name, price_cents, visible from menu_items order by id`,
    );
    expect(r.rows).toEqual([
      { name: 'Latte', price_cents: 480, visible: true },
      { name: 'Cookie', price_cents: 350, visible: false },
    ]);
  });

  it('modifie les réglages', async () => {
    await asAdmin(async () => {
      expect((await db.query(`update settings set online_capacity = 16, max_party = 10 where id = 1`)).affectedRows).toBe(1);
    });
    expect((await db.query(`select online_capacity, max_party from settings`)).rows).toEqual([{ online_capacity: 16, max_party: 10 }]);
  });

  it('ne voit pas la table admins et ne peut pas s’y ajouter un collègue', async () => {
    await asAdmin(async () => {
      await expect(db.query(`select * from admins`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`insert into admins (user_id) values ('${OTHER}')`)).rejects.toThrow(/permission denied/);
    });
  });
});

describe('admin_add_reservation', () => {
  it('enregistre une réservation téléphone, sans e-mail, même dans moins de 2 h', async () => {
    await db.exec(`set test.now = '2026-12-12 11:30'`);
    const { rows } = await asAdmin(() => adminAdd(SAT, '12:30', 3, ''));
    const r = await db.query(
      `select source, email, phone, note, status, party, service from reservations where id = $1`,
      [rows[0].id],
    );
    expect(r.rows[0]).toEqual({
      source: 'telephone', email: '', phone: '06 11 22 33 44', note: 'Au téléphone', status: 'confirmed', party: 3, service: 'brunch',
    });
  });

  it('accepte un e-mail null', async () => {
    const { rows } = await asAdmin(() => adminAdd(SAT, '19:00', 2, null));
    expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('refuse toujours la surcapacité', async () => {
    await asAdmin(async () => {
      await adminAdd(SAT, '12:00', 8);
      await adminAdd(SAT, '12:00', 8);
      await expectRefused(adminAdd(SAT, '12:00', 1), 'Plus assez de places à cette heure.');
    });
  });

  it('refuse un jour fermé et un créneau hors service', async () => {
    await db.exec(`insert into closures (day, service) values ('${SAT}', 'soir')`);
    await asAdmin(async () => {
      await expectRefused(adminAdd(SAT, '19:00', 2), 'Nous sommes fermés ce jour-là.');
      await expectRefused(adminAdd(SAT, '16:00', 2), 'Créneau indisponible.');
    });
  });

  it('au-delà de la taille max de groupe : message pour le gérant', async () => {
    await asAdmin(() => expectRefused(adminAdd(SAT, '19:00', 9), /taille max/));
  });
});

describe('create_reservation : e-mail obligatoire en ligne seulement', () => {
  it('web sans e-mail : refusé', async () => {
    await expectRefused(book(SAT, '19:00', 2, '  '), 'Merci d’indiquer votre e-mail.');
  });
  it('téléphone sans e-mail : accepté', async () => {
    const { rows } = await book(SAT, '19:00', 2, '', 'telephone');
    expect(rows).toHaveLength(1);
  });
});

describe('get_public_settings()', () => {
  it('donne la taille max de groupe à anon et suit les réglages', async () => {
    const read = () => as('anon', null, async () => (await db.query<{ max_party: number }>(`select * from get_public_settings()`)).rows);
    expect(await read()).toEqual([{ max_party: 8 }]);
    await db.exec(`update settings set max_party = 6`);
    expect(await read()).toEqual([{ max_party: 6 }]);
  });
});
