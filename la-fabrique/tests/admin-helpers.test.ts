import { describe, it, expect } from 'vitest';
import { parseEuros, eurosField } from '../src/admin/price';
import {
  addDays,
  coversTotal,
  coversLabel,
  byService,
  groupByDay,
  validatePhoneBooking,
  closureLabel,
  type Booking,
} from '../src/admin/bookings';
import { reorder, sortMenu } from '../src/admin/menu-order';

const b = (o: Partial<Booking>): Booking => ({
  id: Math.random().toString(36).slice(2),
  day: '2026-12-12',
  slot: '12:00:00',
  service: 'brunch',
  party: 2,
  name: 'Camille',
  email: 'c@x.fr',
  phone: null,
  note: null,
  status: 'confirmed',
  source: 'web',
  ...o,
});

describe('parseEuros', () => {
  it.each([
    ['11,50', 1150],
    ['11.50', 1150],
    ['11,5', 1150],
    ['11', 1100],
    [' 4,20 € ', 420],
    ['0', 0],
    ['0,05', 5],
    ['1 200,00', 120000],
  ])('%s → %i', (s, cents) => expect(parseEuros(s)).toBe(cents));

  it.each(['', 'abc', '11,505', '-2', '11,50,2', '1e3', ',5x', '100000'])('refuse « %s »', (s) =>
    expect(parseEuros(s)).toBeNull(),
  );

  it('eurosField : 1150 → « 11,50 », 400 → « 4,00 »', () => {
    expect(eurosField(1150)).toBe('11,50');
    expect(eurosField(400)).toBe('4,00');
    expect(eurosField(5)).toBe('0,05');
  });

  it('aller-retour', () => {
    for (const c of [0, 5, 99, 450, 1150, 2390]) expect(parseEuros(eurosField(c))).toBe(c);
  });
});

describe('couverts', () => {
  const rows = [
    b({ party: 4 }),
    b({ party: 3, status: 'arrived' }),
    b({ party: 6, status: 'cancelled' }),
    b({ party: 2, status: 'no_show' }),
  ];
  it('compte confirmées et arrivées seulement', () => expect(coversTotal(rows)).toBe(7));
  it('libellé', () => {
    expect(coversLabel(12, 18)).toBe('12 / 18 couverts');
    expect(coversLabel(1, 18)).toBe('1 / 18 couvert');
    expect(coversLabel(0, 18)).toBe('0 / 18 couvert');
  });
});

describe('byService', () => {
  it('services ouverts ce jour + ceux qui ont des réservations, triés par heure', () => {
    const rows = [b({ slot: '13:00:00', name: 'B' }), b({ slot: '11:30:00', name: 'A' })];
    const g = byService('2026-12-12', rows); // samedi : brunch + soir
    expect(g.map((s) => s.service)).toEqual(['brunch', 'soir']);
    expect(g[0].label).toBe('Brunch');
    expect(g[0].rows.map((r) => r.name)).toEqual(['A', 'B']);
    expect(g[0].covers).toBe(4);
    expect(g[1].rows).toEqual([]);
  });
  it('mardi : le soir seulement ; lundi : rien', () => {
    expect(byService('2026-12-15', []).map((s) => s.service)).toEqual(['soir']);
    expect(byService('2026-12-14', [])).toEqual([]);
  });
  it('annulées et absents en fin de liste', () => {
    const rows = [b({ slot: '11:00:00', name: 'X', status: 'cancelled' }), b({ slot: '12:00:00', name: 'Y' })];
    expect(byService('2026-12-12', rows)[0].rows.map((r) => r.name)).toEqual(['Y', 'X']);
  });
});

describe('groupByDay', () => {
  it('groupe et trie par jour puis heure', () => {
    const rows = [b({ day: '2026-12-13', slot: '19:00:00', name: 'C' }), b({ day: '2026-12-12', name: 'A' }), b({ day: '2026-12-13', slot: '12:00:00', name: 'B' })];
    const g = groupByDay(rows);
    expect(g.map((d) => d.day)).toEqual(['2026-12-12', '2026-12-13']);
    expect(g[1].rows.map((r) => r.name)).toEqual(['B', 'C']);
  });
  it('addDays', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-29', 14)).toBe('2026-04-12');
  });
});

describe('validatePhoneBooking', () => {
  const ok = { day: '2026-12-12', slot: '12:00', party: 3, name: ' Dominique ', phone: '06 11 22 33 44', email: '', note: '' };
  it('accepte sans e-mail et nettoie', () => {
    const v = validatePhoneBooking(ok, 8);
    expect(v).toEqual({ ok: true, value: { ...ok, name: 'Dominique' } });
  });
  it.each([
    [{ slot: '' }, 'slot'],
    [{ name: 'D' }, 'name'],
    [{ party: 0 }, 'party'],
    [{ party: 9 }, 'party'],
    [{ email: 'pas-un-mail' }, 'email'],
    [{ phone: '12' }, 'phone'],
    [{ day: '' }, 'day'],
  ])('refuse %o', (patch, field) => {
    const v = validatePhoneBooking({ ...ok, ...patch }, 8);
    expect(v).toMatchObject({ ok: false, field });
  });
});

describe('closureLabel', () => {
  it('jour entier ou service', () => {
    expect(closureLabel({ day: '2026-12-24', service: null })).toBe('Jeudi 24 décembre, toute la journée');
    expect(closureLabel({ day: '2026-12-12', service: 'soir' })).toBe('Samedi 12 décembre, le soir');
    expect(closureLabel({ day: '2026-12-12', service: 'brunch' })).toBe('Samedi 12 décembre, le brunch');
  });
});

describe('carte : ordre', () => {
  const items = [
    { id: 3, category: 'plats' as const, position: 0 },
    { id: 1, category: 'boissons' as const, position: 2 },
    { id: 2, category: 'boissons' as const, position: 2 },
    { id: 4, category: 'boissons' as const, position: 1 },
  ];
  it('sortMenu : ordre de la carte, puis position, puis id', () => {
    expect(sortMenu(items).map((i) => i.id)).toEqual([4, 1, 2, 3]);
  });
  it('reorder : renumérote la catégorie et échange avec le voisin', () => {
    // boissons : 4 (1), 1 (2), 2 (2) -> 1, 4, 2 = 0, 1, 2 : seul 1 change.
    expect(reorder(items, 1, -1)).toEqual([{ id: 1, position: 0 }]);
    // 4, 1, 2 -> 4, 2, 1 = 0, 1, 2
    expect(reorder(items, 2, -1)).toEqual([
      { id: 4, position: 0 },
      { id: 2, position: 1 },
    ]);
    expect(reorder(items, 2, 1)).toEqual([]); // déjà le dernier
    expect(reorder(items, 4, -1)).toEqual([]); // déjà le premier
    expect(reorder(items, 3, 1)).toEqual([]); // seul de sa catégorie
  });
  it('reorder ne renvoie que les positions qui changent', () => {
    const clean = [
      { id: 1, category: 'boissons' as const, position: 0 },
      { id: 2, category: 'boissons' as const, position: 1 },
      { id: 3, category: 'boissons' as const, position: 2 },
    ];
    expect(reorder(clean, 3, -1)).toEqual([
      { id: 3, position: 1 },
      { id: 2, position: 2 },
    ]);
  });
});
