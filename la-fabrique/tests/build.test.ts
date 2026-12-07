// Tests sur le site construit (dist/). `npm test` lance `astro build` avant vitest.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { windowsFor } from '../src/lib/schedule';

const dist = (p: string) => fileURLToPath(new URL(`../dist/${p}`, import.meta.url));
const html = readFileSync(dist('index.html'), 'utf8');

const meta = (attr: 'name' | 'property', key: string): string | undefined => {
  const tag = html.match(new RegExp(`<meta[^>]*${attr}="${key}"[^>]*>`))?.[0];
  return tag?.match(/content="([^"]*)"/)?.[1];
};

interface HoursSpec {
  '@type': string;
  dayOfWeek: string;
  opens: string;
  closes: string;
}

const readJsonLd = () => {
  const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  if (!raw) throw new Error('JSON-LD absent');
  return JSON.parse(raw) as Record<string, unknown> & { openingHoursSpecification: HoursSpec[] };
};

const DAY_URI = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(
  (d) => `https://schema.org/${d}`,
);

describe('page d’accueil construite', () => {
  it('est en français', () => expect(html).toMatch(/<html[^>]*lang="fr"/));

  it('a le bon titre et une description', () => {
    expect(html).toContain('<title>La Fabrique · Pancakes japonais &amp; fait maison · Saint-Étienne</title>');
    expect(meta('name', 'description')?.length).toBeGreaterThan(50);
  });

  it('a les balises Open Graph', () => {
    expect(meta('property', 'og:title')).toBeTruthy();
    expect(meta('property', 'og:description')).toBeTruthy();
    expect(meta('property', 'og:type')).toBe('website');
    expect(meta('property', 'og:locale')).toBe('fr_FR');
    expect(meta('property', 'og:image')).toBe('https://lafabrique-saintetienne.com/og.jpg');
    expect(meta('property', 'og:image:width')).toBe('1200');
    expect(meta('property', 'og:image:height')).toBe('630');
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
  });

  it('a un favicon SVG et une URL canonique', () => {
    expect(html).toMatch(/<link[^>]*rel="icon"[^>]*href="\/favicon\.svg"/);
    expect(html).toMatch(/<link[^>]*rel="canonical"[^>]*href="https:\/\/lafabrique-saintetienne\.com\/"/);
  });

  it('a l’en-tête avec la navigation et la barre Réserver mobile', () => {
    for (const href of ['#carte', '#infos', '#reserver']) expect(html).toContain(`href="/${href}"`);
    expect(html).toMatch(/class="[^"]*mobile-cta/);
  });
});

describe('JSON-LD Restaurant', () => {
  let jsonLd: ReturnType<typeof readJsonLd>;
  beforeAll(() => {
    jsonLd = readJsonLd();
  });

  it('décrit le restaurant', () => {
    expect(jsonLd['@context']).toBe('https://schema.org');
    expect(jsonLd['@type']).toBe('Restaurant');
    expect(jsonLd.name).toBe('La Fabrique');
    expect(jsonLd.acceptsReservations).toBe(true);
    expect(jsonLd.hasMenu).toBe('https://lafabrique-saintetienne.com/#carte');
    expect(jsonLd.servesCuisine).toContain('Pancakes japonais');
    expect(jsonLd.address).toMatchObject({
      '@type': 'PostalAddress',
      streetAddress: '15 rue Honoré de Balzac',
      postalCode: '42000',
      addressLocality: 'Saint-Étienne',
      addressCountry: 'FR',
    });
    expect(jsonLd.geo).toMatchObject({ '@type': 'GeoCoordinates' });
  });

  it('horaires = windowsFor sur une semaine complète', () => {
    const expected: HoursSpec[] = [];
    for (let d = 7; d <= 13; d++) {
      const date = `2026-12-${String(d).padStart(2, '0')}`;
      const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
      for (const w of windowsFor(date)) {
        expected.push({
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: DAY_URI[dow],
          opens: w.open,
          closes: w.close,
        });
      }
    }
    expect(expected).toHaveLength(11); // mar–sam × 2 services + dimanche soir
    expect(jsonLd.openingHoursSpecification).toEqual(expected);
  });
});

describe('fichiers publics', () => {
  it('favicon, logos, og, robots et sitemap présents', () => {
    for (const f of ['favicon.svg', 'logo.png', 'logo.webp', 'logo-600.webp', 'logo-900.webp', 'og.jpg', 'robots.txt', 'sitemap-index.xml'])
      expect(existsSync(dist(f)), f).toBe(true);
  });

  it('robots.txt interdit /gerant et pointe le sitemap', () => {
    const robots = readFileSync(dist('robots.txt'), 'utf8');
    expect(robots).toMatch(/^Disallow: \/gerant$/m);
    expect(robots).toContain('Sitemap: https://lafabrique-saintetienne.com/sitemap-index.xml');
  });

  it('favicon = tête du chat (SVG valide)', () => {
    const svg = readFileSync(dist('favicon.svg'), 'utf8');
    expect(svg).toMatch(/^<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toContain('#F4A26B'); // tache calico
  });
});
