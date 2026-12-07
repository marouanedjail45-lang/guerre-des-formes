---
name: test-en-ligne
description: Tester le vrai site de La Fabrique (pages, réservation, annulation) dans Chromium et nettoyer les réservations de test. À utiliser après un déploiement ou quand le gérant signale un souci sur le site.
---

# Test du site en ligne

Site : https://la-fabrique-saint-etienne.netlify.app — fonctions :
https://uienuktmndpcawvhmxgl.supabase.co/functions/v1/{reserve,cancel}

## 1. Pages et API (rapide)

```bash
for p in / /annulation/ /gerant/ /mentions-legales/ /confidentialite/; do
  curl -s -o /dev/null -w "$p %{http_code}\n" https://la-fabrique-saint-etienne.netlify.app$p; done
curl -s -i -X OPTIONS https://uienuktmndpcawvhmxgl.supabase.co/functions/v1/reserve \
  -H "Origin: https://la-fabrique-saint-etienne.netlify.app" | grep -iE "^HTTP|allow-origin"
```
Attendu : 200 partout, 204 + `access-control-allow-origin` = l'adresse du site.

## 2. Parcours client dans un navigateur

Script Node (Playwright est préinstallé, `require('playwright')`) à écrire dans le scratchpad :
ouvrir `/#reserver` en 390×844, attendre `.creneau`, cliquer le premier, remplir
`input[name=name]` (« Test Navigateur »), `input[name=email]` (**test@example.com**, toujours),
`input[name=phone]`, `[name=note]` (« TEST - à supprimer »), cocher `input[name=consent]`,
cliquer `[data-envoyer]`, attendre `[data-succes]` visible. Collecter `pageerror` : doit être vide.
Le script n'imprime qu'un résumé d'une ligne par contrôle (OK/KO), pas le HTML ni les réponses JSON.
`[data-mail-ko]` visible tant que Resend n'est pas configuré, `[data-mail-ok]` ensuite.

## 3. Nettoyage — tout de suite

Le test crée une VRAIE réservation qui bloque des places.
1. `execute_sql` : `select cancel_token from reservations where email='test@example.com' and status='confirmed'`
2. Annuler chaque jeton : `POST /functions/v1/cancel` avec `{"token":"…"}` (ou la page
   `/annulation/?t=…` + clic `[data-annuler]`, ce qui teste aussi l'annulation).
3. Supprimer : `delete from reservations where email='test@example.com'` (Supabase demande
   l'accord du gérant : préviens-le avant l'appel).
