---
name: outils-publics
description: Sources officielles gratuites pour vérifier une info réelle de La Fabrique (adresse et GPS, entreprise/SIRET/TVA, disponibilité d'un nom de domaine .fr, mise en place de Resend). À utiliser avant d'écrire une donnée légale ou géographique, ou quand le gérant parle de domaine ou d'e-mails.
---

# Sources publiques (vérifier, ne rien inventer)

| Besoin | Commande / source | Lecture du résultat |
|---|---|---|
| GPS d'une adresse | `curl -s "https://api-adresse.data.gouv.fr/search/?q=<adresse>&limit=1"` | `features[0].geometry.coordinates` = [longitude, latitude] |
| Entreprise | `curl -s "https://recherche-entreprises.api.gouv.fr/search?q=<SIREN>"` | forme, SIRET du siège, dirigeants |
| TVA intracom. | calcul : `FR` + ((12 + 3 × (SIREN mod 97)) mod 97) sur 2 chiffres + SIREN | ex. FR73 999 608 268 |
| Domaine .fr libre ? | `curl -s -o /dev/null -w "%{http_code}" https://rdap.nic.fr/domain/<nom>` | 404 = libre, 200 = pris |
| Resend (e-mails) | guide agent : https://resend.com/setup.md | voir ci-dessous |

Filtre toujours la sortie (`| head -c 800` ou `node -e`) : pas de JSON entier dans la conversation.

## Resend, une fois le domaine acheté

1. Accès : connecteur Resend (OAuth, le gérant clique) ou clé via le formulaire sécurisé
   (`request_credential`, hôte `api.resend.com`). Jamais de clé dans le chat ni dans le dépôt.
2. Domaine d'envoi `mail.lafabrique-saintetienne.fr` → enregistrements DNS (+ DMARC) → vérifier.
3. Clé « sending only » → secrets Supabase `RESEND_API_KEY`, `MAIL_FROM`
   (`La Fabrique <reservations@mail.lafabrique-saintetienne.fr>`), `RESTAURANT_EMAIL`.
   Prévenir le gérant AVANT : il doit valider dans l'app (sinon ça expire).
4. Test : une réservation `test@example.com` (skill `test-en-ligne`), `[data-mail-ok]` visible,
   puis annulation + suppression.
