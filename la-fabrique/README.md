# La Fabrique — site et réservations

Site du coffee shop La Fabrique (Saint-Étienne) : Astro 7 (statique), réservations en ligne et
espace gérant sur Supabase (Postgres + fonctions edge Deno), e-mails via Resend.
Mise en ligne pas à pas : voir [LANCEMENT.md](./LANCEMENT.md).

## Commandes

Node ≥ 22.23.4.

```sh
npm install
npm run dev        # site en local (http://localhost:4321)
npm test           # astro build puis vitest (unitaires, migrations SQL sur PGlite, site construit)
npx tsc --noEmit   # types (TypeScript strict)
npm run e2e        # Playwright (build + preview sur le port 4331, Supabase simulé)
npm run seed       # régénère supabase/seed.sql depuis src/data/menu.json
```

Variables publiques (fichier `.env` en local, Netlify en production) : `PUBLIC_SUPABASE_URL`,
`PUBLIC_SUPABASE_ANON_KEY` (sans elles : site statique, sans réservation ni espace gérant),
`PUBLIC_SITE_URL` (adresse officielle ; par défaut l’adresse provisoire de `src/lib/site-url.ts`).

## Organisation

- `src/` — pages et composants Astro ; `src/lib/schedule.ts` (horaires, fermetures, statut),
  `src/lib/booking-client.ts` (appels publics), `src/scripts/` (formulaire, statut, annulation),
  `src/admin/` (espace gérant `/gerant`).
- `supabase/migrations/` — schéma, règles de réservation, droits ; à appliquer dans l’ordre
  (`0004_production.sql` : purge RGPD par pg_cron et droits explicites des rôles).
- `supabase/functions/` — `reserve` et `cancel` ; toute la logique est dans `_shared/` (sans API Deno,
  testée par vitest), `deno.ts` et les `index.ts` ne font que brancher. `config.toml` :
  `verify_jwt = false` pour ces deux fonctions.
- `tests/` — vitest ; `tests/pg.ts` crée une base PGlite avec les rôles Supabase et applique les
  migrations, **sans** privilèges par défaut (les droits viennent des migrations).
- `e2e/` — Playwright ; `e2e/securite.spec.ts` applique les en-têtes de `netlify.toml` (CSP comprise).
- `netlify.toml` — build, Node 22, en-têtes de sécurité de `/gerant` et `/annulation`. Dans Netlify,
  le *Base directory* doit être `la-fabrique`.
