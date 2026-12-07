// Adresse publique du site : une seule source (PUBLIC_SITE_URL, sinon l'adresse provisoire)
// pour astro.config.mjs (canonical, sitemap), seo.ts (JSON-LD) et robots.txt.
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLACEHOLDER_SITE_URL, siteUrl } from '../src/lib/site-url';

describe('siteUrl', () => {
  it('adresse provisoire par défaut', () => {
    expect(PLACEHOLDER_SITE_URL).toBe('https://lafabrique-saintetienne.com');
    expect(siteUrl(undefined)).toBe(PLACEHOLDER_SITE_URL);
    expect(siteUrl('  ')).toBe(PLACEHOLDER_SITE_URL);
  });
  it('garde seulement l’origine (sans / final)', () => {
    expect(siteUrl('https://www.lafabrique.fr/')).toBe('https://www.lafabrique.fr');
    expect(siteUrl(' https://lafabrique.fr ')).toBe('https://lafabrique.fr');
  });
  it('refuse une adresse invalide ou non https, en français', () => {
    expect(() => siteUrl('lafabrique.fr')).toThrow('PUBLIC_SITE_URL invalide');
    expect(() => siteUrl('http://lafabrique.fr')).toThrow('PUBLIC_SITE_URL invalide');
    expect(() => siteUrl('https://lafabrique.fr/menu')).toThrow('PUBLIC_SITE_URL invalide');
  });
});

describe('build avec PUBLIC_SITE_URL', () => {
  it('canonical, og:image, JSON-LD, sitemap et robots.txt suivent la même adresse', { timeout: 120_000 }, () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const out = mkdtempSync(join(tmpdir(), 'fabrique-site-'));
    try {
      const r = spawnSync('npx', ['astro', 'build', '--outDir', out], {
        cwd: root,
        env: { ...process.env, PUBLIC_SITE_URL: 'https://www.exemple-fabrique.fr' },
        encoding: 'utf8',
      });
      expect(r.status, r.stderr).toBe(0);
      const html = readFileSync(join(out, 'index.html'), 'utf8');
      expect(html).toContain('<link rel="canonical" href="https://www.exemple-fabrique.fr/">');
      expect(html).toContain('content="https://www.exemple-fabrique.fr/og.jpg"');
      expect(html).toContain('"hasMenu":"https://www.exemple-fabrique.fr/#carte"');
      expect(html).not.toContain('lafabrique-saintetienne.fr');
      expect(readFileSync(join(out, 'robots.txt'), 'utf8')).toContain('Sitemap: https://www.exemple-fabrique.fr/sitemap-index.xml');
      expect(readFileSync(join(out, 'sitemap-0.xml'), 'utf8')).toContain('<loc>https://www.exemple-fabrique.fr/</loc>');
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
