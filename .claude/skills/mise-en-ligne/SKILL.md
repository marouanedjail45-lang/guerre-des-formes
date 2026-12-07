---
name: mise-en-ligne
description: Déployer La Fabrique (fonctions Supabase reserve/cancel, site Netlify) puis vérifier en ligne. À utiliser pour « mets en ligne », « déploie », « publie la modif », ou après tout changement de la-fabrique/.
---

# Mise en ligne de La Fabrique

Identifiants (non secrets) : Supabase ref `uienuktmndpcawvhmxgl` ; Netlify site id
`ea48b517-39ff-4877-aafb-05a5ce4244c5` ; site https://la-fabrique-saint-etienne.netlify.app

## 0. Avant

Dans `la-fabrique/`, suite complète (c'est le seul moment où elle est obligatoire) :
```bash
npm test 2>&1 | grep -E "Tests|Test Files|FAIL|error" | tail -n 8
npx tsc --noEmit 2>&1 | tail -n 5
npm run e2e 2>&1 | grep -E "passed|failed|skipped|Error" | tail -n 8
```
Tout doit passer. En cas d'échec, relance seulement le test en cause, sortie complète. Commit + push.

## 1. Base de données (si `supabase/migrations/` a changé)

`mcp__Supabase__apply_migration` avec le nouveau fichier uniquement (`list_migrations` pour voir
ce qui est déjà appliqué). Puis `get_advisors` (security) : les avertissements sur
`get_availability`, `get_public_settings`, `is_admin`, `admin_*` et la RLS de `admins` sont voulus.

## 2. Fonctions (si `supabase/functions/` a changé)

`mcp__Supabase__deploy_edge_function`, `verify_jwt: false`, `entrypoint_path: "index.ts"`.
Fichiers : `index.ts` (copie de `<fonction>/index.ts` avec les imports réécrits
`../_shared/` → `./_shared/`) + chaque `_shared/*.ts` sous le nom `_shared/<fichier>.ts`.
Contenu copié tel quel depuis le dépôt (lis les fichiers avant). Redéploie `reserve` ET `cancel`
si `_shared/` a changé.

## 3. Site

1. `rm -rf la-fabrique/dist`
2. `mcp__Netlify__netlify-deploy-services-updater` → opération `deploy-site` avec le site id :
   la réponse donne une commande `npx -y @netlify/mcp@latest --site-id … --proxy-path "…"`.
3. Lance-la depuis `la-fabrique/` (timeout 600000) en filtrant :
   `<commande> 2>&1 | grep -iE "deploy is ready|error|failed|https://" | tail -n 6`.
   Attendre « Deploy is ready! ».
   Le jeton `--proxy-path` est à usage court : redemande-le à chaque déploiement.

Variables Netlify déjà posées : `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `PUBLIC_SITE_URL`.

## 4. Vérifier en ligne

Skill `test-en-ligne`. Puis rends compte : ce qui est en ligne, la preuve, ce qui reste.
