import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { siteUrl } from './src/lib/site-url.ts';

// Adresse publique : variable PUBLIC_SITE_URL (Netlify), sinon adresse provisoire.
// Même source que seo.ts et robots.txt (src/lib/site-url.ts).
export const SITE = siteUrl(process.env.PUBLIC_SITE_URL);

export default defineConfig({
  site: SITE,
  integrations: [sitemap({ filter: (page) => !page.includes('/gerant') && !page.includes('/annulation') })],
});
