import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// URL provisoire : à remplacer par le vrai domaine avant la mise en ligne.
export const SITE = 'https://lafabrique-saintetienne.fr';

export default defineConfig({
  site: SITE,
  integrations: [sitemap({ filter: (page) => !page.includes('/gerant') && !page.includes('/annulation') })],
});
