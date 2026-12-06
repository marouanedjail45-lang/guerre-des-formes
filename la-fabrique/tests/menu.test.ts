import { describe, it, expect } from 'vitest';
import menu from '../src/data/menu.json';
import { formatPrice, groupMenu, type MenuItem } from '../src/lib/menu';
import { buildSeedSql } from '../scripts/gen-seed';
import { makeDb } from './pg';

const items = menu as MenuItem[];
const byName = (n: string) => items.find((i) => i.name === n);

describe('carte de départ', () => {
  it('4 mocktails à 6,50 €', () => {
    const m = items.filter((i) => i.category === 'boissons' && i.price_cents === 650);
    expect(m).toHaveLength(4);
    expect(m.every((i) => i.signature && i.homemade)).toBe(true);
  });
  it('4 cafés gourmands à 5,50 €', () => {
    expect(items.filter((i) => i.category === 'boissons' && i.price_cents === 550)).toHaveLength(4);
  });
  it('3 pancakes signature entre 11,50 € et 12,50 €', () => {
    const p = items.filter((i) => i.category === 'sucre' && i.price_cents >= 1150);
    expect(p.map((i) => i.price_cents)).toEqual([1150, 1200, 1250]);
    expect(p.every((i) => i.signature)).toBe(true);
  });
  it('3 Korean toasts à 9,50 €', () => {
    const t = items.filter((i) => i.category === 'sucre' && i.price_cents === 950);
    expect(t).toHaveLength(3);
    expect(t.every((i) => i.signature)).toBe(true);
  });
  it('prix clés', () => {
    expect(byName('Bœuf bourguignon')?.price_cents).toBe(1850);
    expect(byName('Salade César')?.price_cents).toBe(850);
    expect(byName('Salade César (plat)')?.category).toBe('plats');
  });
  it('chaque plat a au moins un moment et une description courte', () => {
    for (const i of items) {
      expect(i.moments.length, i.name).toBeGreaterThan(0);
      expect(i.description.length, i.name).toBeLessThanOrEqual(90);
      expect(i.description.length, i.name).toBeGreaterThan(0);
    }
  });
});

describe('formatPrice / groupMenu', () => {
  it('formate en euros avec espace insécable', () => {
    expect(formatPrice(1150)).toBe('11,50 €');
    expect(formatPrice(1150)).toBe('11,50 €'.replace(' ', ' '));
    expect(formatPrice(200)).toBe('2,00 €');
  });
  it('groupe par catégorie et filtre par moment', () => {
    const soir = groupMenu(items, 'soir');
    expect(soir.map((g) => g.category)).toEqual(['boissons', 'entrees', 'plats', 'desserts']);
    const coffee = groupMenu(items, 'coffee');
    expect(coffee.find((g) => g.category === 'plats')).toBeUndefined();
    expect(groupMenu(items).length).toBe(5);
  });
});

describe('seed', () => {
  it('chargé dans PGlite donne le même nombre de lignes, et est idempotent', async () => {
    const db = await makeDb();
    const sql = buildSeedSql(items);
    await db.exec(sql);
    await db.exec(sql);
    const r = await db.query<{ n: number }>('select count(*)::int n from public.menu_items');
    expect(r.rows[0].n).toBe(items.length);
    const q = await db.query<{ name: string }>(
      "select name from public.menu_items where name like 'Velouté%'",
    );
    expect(q.rows[0].name).toBe('Velouté du chef, légume du jour');
  });
});
