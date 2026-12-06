// Rendu HTML de la carte, partagé entre le build (Menu.astro) et le rafraîchissement
// côté navigateur depuis Supabase (scripts/menu.ts) : un seul gabarit, pas de divergence.
import { formatPrice, groupMenu, type Category, type MenuItem, type Moment } from './menu';

export const CATEGORY_LABELS: Record<Category, string> = {
  boissons: 'Boissons',
  sucre: 'Sucré',
  entrees: 'Entrées',
  plats: 'Plats',
  desserts: 'Desserts',
};

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ENTITIES[c]);

/** Ligne de la table `menu_items` (description peut être nulle). */
export interface MenuRow extends Omit<MenuItem, 'description'> {
  description: string | null;
}

export const fromRow = (r: MenuRow): MenuItem => ({
  category: r.category,
  name: r.name,
  description: r.description ?? '',
  price_cents: r.price_cents,
  moments: r.moments,
  signature: r.signature,
  vegetarian: r.vegetarian,
  homemade: r.homemade,
});

function badges(i: MenuItem): string {
  const b = [
    i.signature && '<span class="badge badge--signature">Signature</span>',
    i.vegetarian && '<span class="badge badge--vege">Végé</span>',
    i.homemade && '<span class="badge badge--maison">Maison</span>',
  ].filter(Boolean);
  return b.length ? `<span class="plat__badges">${b.join('')}</span>` : '';
}

function item(i: MenuItem): string {
  const desc = i.description ? `<p class="plat__desc">${escapeHtml(i.description)}</p>` : '';
  return `<li class="plat"><p class="plat__ligne"><span class="plat__nom">${escapeHtml(i.name)}</span><span class="plat__points" aria-hidden="true"></span><span class="plat__prix">${formatPrice(i.price_cents)}</span></p>${desc}${badges(i)}</li>`;
}

/** Les plats d'un moment, groupés par catégorie dans l'ordre de la carte. */
export function renderMenu(items: MenuItem[], moment: Moment): string {
  const groups = groupMenu(items, moment);
  if (!groups.length) return '<p class="carte__vide">La carte de ce moment arrive très vite.</p>';
  return groups
    .map(
      (g) =>
        `<section class="carte-groupe carte-groupe--${g.category}"><h3 class="carte-groupe__titre">${CATEGORY_LABELS[g.category]}</h3><ul class="plats">${g.items.map(item).join('')}</ul></section>`,
    )
    .join('');
}
