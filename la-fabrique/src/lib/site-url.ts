// Adresse publique du site, lue une seule fois pour tout le build : astro.config.mjs
// (canonical, sitemap), seo.ts (JSON-LD) et robots.txt. À la mise en ligne, définir
// PUBLIC_SITE_URL (ex. https://www.mon-domaine.fr) dans Netlify ; sinon adresse provisoire.

export const PLACEHOLDER_SITE_URL = 'https://lafabrique-saintetienne.com';

/** Origine https exacte (sans / final), ou l'adresse provisoire si rien n'est fourni. */
export function siteUrl(raw: string | undefined): string {
  const v = raw?.trim();
  if (!v) return PLACEHOLDER_SITE_URL;
  let u: URL | undefined;
  try {
    u = new URL(v);
  } catch {
    /* traité ci-dessous */
  }
  if (!u || u.protocol !== 'https:' || u.pathname !== '/' || u.search || u.hash) {
    throw new Error(`PUBLIC_SITE_URL invalide : « ${v} ». Attendu : https://www.mon-domaine.fr (sans chemin).`);
  }
  return u.origin;
}
