import { describe, it, expect } from 'vitest';
import menu from '../src/data/menu.json';
import { renderMenu, escapeHtml, fromRow } from '../src/lib/menu-render';
import type { MenuItem } from '../src/lib/menu';

const items = menu as MenuItem[];

describe('rendu de la carte', () => {
  it('échappe le HTML', () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
  });

  it('filtre par moment et groupe par catégorie', () => {
    const soir = renderMenu(items, 'soir');
    expect(soir).toContain('Bœuf bourguignon');
    expect(soir).not.toContain('Korean Toast');
    expect(soir).toContain('>Plats</h3>');
    expect(soir.indexOf('>Boissons</h3>')).toBeLessThan(soir.indexOf('>Entrées</h3>'));
    const coffee = renderMenu(items, 'coffee');
    expect(coffee).toContain('Korean Toast Crème Brûlée');
    expect(coffee).not.toContain('Bœuf bourguignon');
  });

  it('prix et badges', () => {
    const html = renderMenu(items, 'brunch');
    expect(html).toContain('11,50\u00a0€');
    expect(html).toContain('Signature');
    expect(html).toContain('Végé');
    expect(html).toContain('Maison');
    expect(html).toContain('Pancakes Caramel Beurre Salé &amp; Banane');
  });

  it('carte vide : message', () => {
    expect(renderMenu([], 'soir')).toContain('La carte de ce moment arrive');
  });

  it('convertit une ligne Supabase', () => {
    expect(
      fromRow({ category: 'plats', name: 'X', description: null, price_cents: 100, moments: ['soir'], signature: false, vegetarian: true, homemade: false }),
    ).toEqual({ category: 'plats', name: 'X', description: '', price_cents: 100, moments: ['soir'], signature: false, vegetarian: true, homemade: false });
  });
});
