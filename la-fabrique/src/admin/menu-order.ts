// Ordre de la carte dans l'éditeur : catégorie (ordre de la carte), puis position, puis id.
import { CATEGORY_ORDER, type Category } from '../lib/menu';

interface Ordered {
  id: number;
  category: Category;
  position: number;
}

export function sortMenu<T extends Ordered>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.position - b.position || a.id - b.id,
  );
}

/**
 * Monte (-1) ou descend (+1) un plat dans sa catégorie : renumérote la catégorie 0, 1, 2…
 * (les positions de départ peuvent être égales), échange avec le voisin, et renvoie
 * seulement les positions qui changent. [] si le plat est déjà au bout.
 */
export function reorder(items: Ordered[], id: number, dir: -1 | 1): { id: number; position: number }[] {
  const item = items.find((i) => i.id === id);
  if (!item) return [];
  const list = sortMenu(items.filter((i) => i.category === item.category));
  const from = list.findIndex((i) => i.id === id);
  const to = from + dir;
  if (to < 0 || to >= list.length) return [];
  [list[from], list[to]] = [list[to], list[from]];
  return list.flatMap((i, position) => (i.position === position ? [] : [{ id: i.id, position }]));
}
