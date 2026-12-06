export type Category = 'boissons' | 'sucre' | 'entrees' | 'plats' | 'desserts';
export type Moment = 'brunch' | 'coffee' | 'soir';

export interface MenuItem {
  category: Category;
  name: string;
  description: string;
  price_cents: number;
  moments: Moment[];
  signature: boolean;
  vegetarian: boolean;
  homemade: boolean;
}

export const CATEGORY_ORDER: Category[] = ['boissons', 'sucre', 'entrees', 'plats', 'desserts'];

/** 1150 -> « 11,50 € » (espace insécable avant le symbole). */
export function formatPrice(cents: number): string {
  const euros = Math.floor(cents / 100);
  const rest = String(cents % 100).padStart(2, '0');
  return `${euros},${rest} €`;
}

/** Regroupe par catégorie (ordre de la carte), en gardant l’ordre des items ; filtre optionnel par moment. */
export function groupMenu<T extends MenuItem>(
  items: T[],
  moment?: Moment,
): { category: Category; items: T[] }[] {
  const kept = moment ? items.filter((i) => i.moments.includes(moment)) : items;
  return CATEGORY_ORDER.map((category) => ({
    category,
    items: kept.filter((i) => i.category === category),
  })).filter((g) => g.items.length > 0);
}
