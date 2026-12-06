import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { MenuItem } from '../src/lib/menu';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

export function buildSeedSql(items: MenuItem[]): string {
  const counters: Record<string, number> = {};
  const rows = items.map((i) => {
    const position = (counters[i.category] = (counters[i.category] ?? 0) + 1);
    const moments = `array[${i.moments.map(q).join(', ')}]::text[]`;
    return `  (${q(i.category)}, ${q(i.name)}, ${q(i.description)}, ${i.price_cents}, ${moments}, ${i.signature}, ${i.vegetarian}, ${i.homemade}, true, ${position})`;
  });
  return [
    '-- Généré par scripts/gen-seed.ts depuis src/data/menu.json — ne pas éditer à la main.',
    'delete from menu_items;',
    'insert into menu_items (category, name, description, price_cents, moments, signature, vegetarian, homemade, visible, position) values',
    rows.join(',\n') + ';',
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const items = JSON.parse(
    readFileSync(new URL('../src/data/menu.json', import.meta.url), 'utf8'),
  ) as MenuItem[];
  writeFileSync(new URL('../supabase/seed.sql', import.meta.url), buildSeedSql(items));
  console.log(`seed.sql : ${items.length} lignes`);
}
