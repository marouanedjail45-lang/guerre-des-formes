import { readFileSync } from 'node:fs';
import type { Page, Route } from '@playwright/test';

/** Mardi 8 décembre 2026, 20h00 à Paris : ouvert, onglet « Le soir ». */
export const NOW = new Date('2026-12-08T19:00:00Z');

/** Console de la page : toute erreur (console.error, exception) est collectée. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** Créneaux du soir (19h00 à 21h30) pour tout jour ouvert. */
export function availability(day: string) {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  if (dow === 1) return [];
  return [1140, 1170, 1200, 1230, 1260, 1290].map((m) => ({
    service: 'soir',
    slot: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`,
    remaining: 10,
  }));
}

/** Simule Supabase : la carte (vide : on garde la carte statique), les fermetures, les réglages, les disponibilités. */
export async function mockSupabase(
  page: Page,
  opts: {
    reserve?: (n: number, body: unknown) => { status: number; body: unknown };
    /** Fermetures exceptionnelles renvoyées à la lecture publique (jour, service). */
    closures?: { day: string; service: 'brunch' | 'soir' | null }[];
    /** Lignes renvoyées par la lecture publique de la carte. */
    menu?: unknown[];
  } = {},
) {
  const calls = { availability: 0, reserve: 0, reserveBodies: [] as unknown[], closureUrls: [] as string[], menuUrls: [] as string[] };
  await page.route('**/rest/v1/menu_items*', (r) => {
    calls.menuUrls.push(r.request().url());
    return json(r, opts.menu ?? []);
  });
  await page.route('**/rest/v1/closures*', (r) => {
    calls.closureUrls.push(r.request().url());
    return json(r, opts.closures ?? []);
  });
  await page.route('**/rest/v1/rpc/get_public_settings', (r) => json(r, {}));
  await page.route('**/rest/v1/rpc/get_availability', (r) => {
    calls.availability++;
    return json(r, availability(JSON.parse(r.request().postData() ?? '{}').p_day));
  });
  await page.route('**/functions/v1/reserve', (r) => {
    calls.reserve++;
    const body = JSON.parse(r.request().postData() ?? '{}');
    calls.reserveBodies.push(body);
    const res = opts.reserve?.(calls.reserve, body) ?? { status: 200, body: { ok: true, id: 'abc' } };
    return json(r, res.body, res.status);
  });
  return calls;
}

/**
 * En-têtes que Netlify ajoutera pour un chemin, lus dans netlify.toml (blocs [[headers]],
 * `for` exact ou terminé par /*). Lecture volontairement minimale : clé = "valeur".
 */
export function netlifyHeaders(path: string, toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8')): Record<string, string> {
  const out: Record<string, string> = {};
  for (const block of toml.split('[[headers]]').slice(1)) {
    const pattern = /^\s*for\s*=\s*"([^"]+)"/m.exec(block)?.[1];
    if (!pattern) continue;
    const matches = pattern.endsWith('/*') ? path.startsWith(pattern.slice(0, -1)) : path === pattern;
    if (!matches) continue;
    const values = block.split('[headers.values]')[1] ?? '';
    for (const m of values.matchAll(/^\s*([A-Za-z-]+)\s*=\s*"([^"]*)"/gm)) out[m[1]] = m[2];
  }
  return out;
}

/** Sert les pages comme Netlify : ajoute les en-têtes de netlify.toml (CSP comprise) à chaque document. */
export async function withNetlifyHeaders(page: Page) {
  await page.route(
    (url) => url.hostname === 'localhost',
    async (route) => {
      if (route.request().resourceType() !== 'document') return route.fallback();
      const res = await route.fetch();
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({ response: res, headers: { ...res.headers(), ...netlifyHeaders(path) } });
    },
  );
}
