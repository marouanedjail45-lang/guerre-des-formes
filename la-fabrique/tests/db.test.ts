import { describe, it, expect, beforeEach } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { makeDb } from './pg';
import { slotsFor } from '../src/lib/schedule';

const SAT = '2026-12-12';
const SUN = '2026-12-13';
const MON = '2026-12-14';
const TUE = '2026-12-15';

let db: PGlite;

async function setNow(ts: string) {
  await db.exec(`set test.now = '${ts}'`);
}

function book(day: string, slot: string, party: number, opts: { checkWindow?: boolean } = {}) {
  return db.query<{ id: string; cancel_token: string }>(
    `select * from create_reservation($1, $2, $3, $4, $5, $6, $7, 'web', $8)`,
    [day, slot, party, 'Camille', 'camille@example.fr', '0600000000', null, opts.checkWindow ?? true],
  );
}

/** Remplit `total` couverts au même créneau, par tables de 8 au plus (max_party = 8). */
async function fill(day: string, slot: string, total: number, opts: { checkWindow?: boolean } = {}) {
  const ids: { id: string; cancel_token: string }[] = [];
  for (let left = total; left > 0; left -= 8) ids.push((await book(day, slot, Math.min(8, left), opts)).rows[0]);
  return ids;
}

async function expectRefused(p: Promise<unknown>, message: string) {
  await expect(p).rejects.toMatchObject({ message, code: 'P0001' });
}

async function availability(day: string, party: number) {
  const r = await db.query<{ service: string; slot: string; remaining: number }>(
    `select service, to_char(slot, 'HH24:MI') as slot, remaining from get_availability($1, $2)`,
    [day, party],
  );
  return r.rows;
}

beforeEach(async () => {
  db = await makeDb();
  await setNow('2026-12-06 10:00');
});

describe('service_slots', () => {
  it('matches slotsFor() for 14 consecutive days', async () => {
    for (let i = 0; i < 14; i++) {
      const d = new Date(Date.UTC(2026, 11, 7 + i)).toISOString().slice(0, 10);
      for (const service of ['brunch', 'soir'] as const) {
        const r = await db.query<{ s: string }>(
          `select to_char(s, 'HH24:MI') as s from service_slots($1, $2) as s order by 1`,
          [d, service],
        );
        expect(r.rows.map((x) => x.s), `${d} ${service}`).toEqual(slotsFor(d, service));
      }
    }
  });

  it('no slots for coffee', async () => {
    const r = await db.query(`select * from service_slots($1, 'coffee')`, [TUE]);
    expect(r.rows).toEqual([]);
  });
});

describe('create_reservation — capacité', () => {
  it('soir samedi : 18 à 19:00, refuse 20:30, accepte 21:00', async () => {
    const r = await book(SAT, '19:00', 8);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(r.rows[0].cancel_token).toMatch(/^[0-9a-f-]{36}$/);
    await fill(SAT, '19:00', 10); // 18 couverts à 19:00
    await expectRefused(book(SAT, '19:00', 1), 'Plus assez de places à cette heure.');
    await expectRefused(book(SAT, '20:30', 1), 'Plus assez de places à cette heure.');
    await expect(book(SAT, '21:00', 1)).resolves.toBeTruthy();
  });

  it('refuse une table qui chevaucherait une réservation plus tardive', async () => {
    await fill(SAT, '21:00', 18);
    await expectRefused(book(SAT, '19:30', 1), 'Plus assez de places à cette heure.');
    await expect(book(SAT, '19:00', 1)).resolves.toBeTruthy();
  });

  it('soir: 10 à 19:00, refuse 10 à 20:30, accepte 10 à 21:00', async () => {
    await fill(TUE, '19:00', 10);
    await expectRefused(fill(TUE, '20:30', 10), 'Plus assez de places à cette heure.');
    await expect(fill(TUE, '21:00', 10)).resolves.toBeTruthy();
  });

  it('online_capacity=14 refuse 15', async () => {
    await db.exec(`update settings set online_capacity = 14`);
    await fill(SAT, '20:00', 14);
    await expectRefused(book(SAT, '20:00', 1), 'Plus assez de places à cette heure.');
  });

  it('online_capacity=14 avec max_party=20 : une table de 15 refusée', async () => {
    await db.exec(`update settings set online_capacity = 14, max_party = 20`);
    await expectRefused(book(SAT, '20:00', 15), 'Plus assez de places à cette heure.');
    await expect(book(SAT, '20:00', 14)).resolves.toBeTruthy();
  });

  it('max_party suit settings', async () => {
    await db.exec(`update settings set max_party = 6`);
    await expectRefused(book(SAT, '20:00', 7), 'Au-delà de 6 personnes, appelez-nous.');
  });

  it('ignore les réservations annulées', async () => {
    await fill(SAT, '20:00', 18);
    await db.exec(`update reservations set status = 'cancelled'`);
    await expect(fill(SAT, '20:00', 18)).resolves.toBeTruthy();
  });

  it('enregistre la réservation', async () => {
    const { rows } = await book(SAT, '20:00', 4);
    const r = await db.query<Record<string, unknown>>(
      `select service, party, status, source, to_char(slot, 'HH24:MI') as slot from reservations where id = $1`,
      [rows[0].id],
    );
    expect(r.rows[0]).toEqual({ service: 'soir', party: 4, status: 'confirmed', source: 'web', slot: '20:00' });
  });
});

describe('create_reservation — règles', () => {
  it('party 9', () => expectRefused(book(SAT, '20:00', 9), 'Au-delà de 8 personnes, appelez-nous.'));
  it('party 8 ok', () => expect(book(SAT, '20:00', 8)).resolves.toBeTruthy());
  it('Monday', () => expectRefused(book(MON, '19:00', 2), 'Nous sommes fermés ce jour-là.'));
  it('15:30 Saturday', () => expectRefused(book(SAT, '15:30', 2), 'Créneau indisponible.'));
  it('22:30 Saturday (après le dernier créneau du soir)', () =>
    expectRefused(book(SAT, '22:30', 2), 'Créneau indisponible.'));
  it('plus de brunch (retiré jusqu’à janvier) : samedi midi refusé', () =>
    expectRefused(book(SAT, '12:00', 2), 'Créneau indisponible.'));
  it('dimanche : 18:00 ouvert, 17:30 refusé', async () => {
    await expect(book(SUN, '18:00', 2)).resolves.toBeTruthy();
    await expectRefused(book(SUN, '17:30', 2), 'Créneau indisponible.');
  });

  it('closure for that day+service', async () => {
    await db.exec(`insert into closures (day, service, reason) values ('${SAT}', 'soir', 'Privatisation')`);
    await expectRefused(book(SAT, '19:00', 2), 'Nous sommes fermés ce jour-là.');
    await expect(book(SUN, '19:00', 2)).resolves.toBeTruthy();
  });

  it('closure for the whole day', async () => {
    await db.exec(`insert into closures (day, service, reason) values ('${SAT}', null, 'Congés')`);
    await expectRefused(book(SAT, '19:00', 2), 'Nous sommes fermés ce jour-là.');
  });

  it('within 2 h of now', async () => {
    await setNow(`${SAT} 18:30`);
    await expectRefused(book(SAT, '20:00', 2), 'Réservation possible jusqu’à 2h avant.');
    await expect(book(SAT, '20:30', 2)).resolves.toBeTruthy();
  });

  it('61 days ahead', async () => {
    // 2026-12-06 + 61 = 2027-02-05 (vendredi) ; + 60 = 2027-02-04 (jeudi)
    await expectRefused(book('2027-02-05', '19:00', 2), 'Réservation possible jusqu’à 60 jours à l’avance.');
    await expect(book('2027-02-04', '19:00', 2)).resolves.toBeTruthy();
  });

  it('p_check_window=false skips only the window rules', async () => {
    await setNow(`${SAT} 19:45`);
    await expect(book(SAT, '20:00', 2, { checkWindow: false })).resolves.toBeTruthy();
    await expect(book('2027-03-05', '19:00', 2, { checkWindow: false })).resolves.toBeTruthy();
    await expectRefused(book(SAT, '20:00', 9, { checkWindow: false }), 'Au-delà de 8 personnes, appelez-nous.');
    await expectRefused(book(MON, '19:00', 2, { checkWindow: false }), 'Nous sommes fermés ce jour-là.');
    await expectRefused(book(SAT, '15:30', 2, { checkWindow: false }), 'Créneau indisponible.');
    await fill(SAT, '20:30', 16, { checkWindow: false });
    await expectRefused(book(SAT, '20:30', 1, { checkWindow: false }), 'Plus assez de places à cette heure.');
  });
});

describe('get_availability', () => {
  it('omits 19:00…20:30 after 18 at 19:00, shows 21:00', async () => {
    await fill(SAT, '19:00', 18);
    const rows = await availability(SAT, 1);
    expect(rows.map((r) => r.slot)).toEqual(['21:00', '21:30', '22:00']);
    expect(rows.every((r) => r.service === 'soir')).toBe(true);
    expect(rows.find((r) => r.slot === '21:00')?.remaining).toBe(18);
  });

  it('remaining reflects partial occupancy and party filter', async () => {
    await fill(SAT, '20:00', 10);
    const rows = await availability(SAT, 8);
    expect(rows.find((r) => r.slot === '20:00')?.remaining).toBe(8);
    expect(rows.find((r) => r.slot === '19:00')?.remaining).toBe(8);
    expect(rows.find((r) => r.slot === '22:00')?.remaining).toBe(18);
    expect(rows.some((r) => r.slot === '20:30')).toBe(true);
    await book(SAT, '20:30', 1);
    const after = await availability(SAT, 8);
    expect(after.some((r) => r.slot === '20:00' || r.slot === '20:30')).toBe(false);
  });

  it('only bookable services, nothing on Monday', async () => {
    expect(await availability(MON, 2)).toEqual([]);
    const tue = await availability(TUE, 2);
    expect(new Set(tue.map((r) => r.service))).toEqual(new Set(['soir']));
    expect(tue.map((r) => r.slot)).toEqual(slotsFor(TUE, 'soir'));
  });

  it('applies closures', async () => {
    await db.exec(`insert into closures (day, service) values ('${SAT}', 'soir')`);
    const rows = await availability(SAT, 2);
    expect(rows).toEqual([]);
    expect((await availability(SUN, 2)).map((r) => r.slot)).toEqual(slotsFor(SUN, 'soir'));
  });

  it('applies window rules', async () => {
    await setNow(`${SAT} 17:30`);
    const rows = await availability(SAT, 2);
    expect(rows[0].slot).toBe('19:30');
    await setNow('2026-12-06 10:00');
    expect(await availability('2027-02-05', 2)).toEqual([]);
    expect((await availability('2027-02-04', 2)).length).toBeGreaterThan(0);
  });

  it('empty for party above max or below 1', async () => {
    expect(await availability(SAT, 9)).toEqual([]);
    expect(await availability(SAT, 0)).toEqual([]);
  });
});

describe('cancel_reservation', () => {
  it('cancels, frees seats, is idempotent, rejects unknown tokens', async () => {
    await fill(SAT, '20:00', 10);
    const { rows } = await book(SAT, '20:00', 8);
    await expectRefused(book(SAT, '20:30', 8), 'Plus assez de places à cette heure.');
    const c = await db.query<{ id: string; day: string; slot: string; already: boolean }>(
      `select id, day::text as day, to_char(slot, 'HH24:MI') as slot, already from cancel_reservation($1)`,
      [rows[0].cancel_token],
    );
    expect(c.rows).toEqual([{ id: rows[0].id, day: SAT, slot: '20:00', already: false }]);
    const st = await db.query<{ status: string }>(`select status from reservations where id = $1`, [rows[0].id]);
    expect(st.rows[0].status).toBe('cancelled');
    await expect(book(SAT, '20:30', 8)).resolves.toBeTruthy();

    const again = await db.query<{ already: boolean }>(`select already from cancel_reservation($1)`, [
      rows[0].cancel_token,
    ]);
    expect(again.rows).toEqual([{ already: true }]);

    await expectRefused(
      db.query(`select * from cancel_reservation(gen_random_uuid())`),
      'Lien d’annulation invalide.',
    );
  });
});

describe('RLS et droits', () => {
  beforeEach(async () => {
    await db.exec(`
      insert into menu_items (category, name, price_cents, visible, position)
      values ('boissons', 'Latte', 450, true, 1), ('plats', 'Secret', 1200, false, 2);
    `);
    await book(SAT, '20:00', 2);
  });

  async function asRole<T>(role: string, fn: () => Promise<T>): Promise<T> {
    await db.exec(`set role ${role}`);
    try {
      return await fn();
    } finally {
      await db.exec(`reset role`);
    }
  }

  it('anon: no reservations, visible menu only, insert denied', async () => {
    await asRole('anon', async () => {
      await expect(db.query(`select * from reservations`)).rejects.toThrow(/permission denied/);
      const menu = await db.query<{ name: string }>(`select name from menu_items`);
      expect(menu.rows.map((r) => r.name)).toEqual(['Latte']);
      await expect(
        db.query(
          `insert into reservations (day, slot, service, party, name, email) values ('${SAT}', '20:00', 'soir', 2, 'x', 'x@x.fr')`,
        ),
      ).rejects.toThrow();
      await expect(db.query(`update settings set online_capacity = 99`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select * from admins`)).rejects.toThrow(/permission denied/);
    });
    const s = await db.query<{ online_capacity: number }>(`select online_capacity from settings`);
    expect(s.rows[0].online_capacity).toBe(18);
  });

  it('avec les privilèges par défaut de Supabase (tout accordé), la RLS protège encore', async () => {
    await db.exec(`grant all on all tables in schema public to anon, authenticated`);
    await asRole('anon', async () => {
      expect((await db.query(`select * from reservations`)).rows).toHaveLength(0);
      expect((await db.query(`select * from admins`)).rows).toHaveLength(0);
      expect((await db.query(`update settings set online_capacity = 99`)).affectedRows).toBe(0);
      await expect(
        db.query(
          `insert into reservations (day, slot, service, party, name, email) values ('${SAT}', '20:00', 'soir', 2, 'x', 'x@x.fr')`,
        ),
      ).rejects.toThrow(/row-level security/);
    });
    await asRole('authenticated', async () => {
      expect((await db.query(`select * from reservations`)).rows).toHaveLength(0);
      expect((await db.query(`delete from closures`)).affectedRows).toBe(0);
    });
    const s = await db.query<{ online_capacity: number }>(`select online_capacity from settings`);
    expect(s.rows[0].online_capacity).toBe(18);
  });

  it('authenticated sees no reservations yet', async () => {
    await asRole('authenticated', async () => {
      expect((await db.query(`select * from reservations`)).rows).toHaveLength(0);
    });
  });

  it('anon can call get_availability but not create/cancel', async () => {
    await asRole('anon', async () => {
      expect((await availability(SAT, 2)).length).toBeGreaterThan(0);
      await expect(book(SAT, '21:00', 2)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select * from cancel_reservation(gen_random_uuid())`)).rejects.toThrow(
        /permission denied/,
      );
    });
  });

  it('authenticated cannot call create_reservation', async () => {
    await asRole('authenticated', async () => {
      await expect(book(SAT, '21:00', 2)).rejects.toThrow(/permission denied/);
    });
  });

  it('service_role can create and cancel', async () => {
    await asRole('service_role', async () => {
      const { rows } = await book(SAT, '21:00', 2);
      const c = await db.query<{ already: boolean }>(`select already from cancel_reservation($1)`, [
        rows[0].cancel_token,
      ]);
      expect(c.rows[0].already).toBe(false);
    });
  });
});
