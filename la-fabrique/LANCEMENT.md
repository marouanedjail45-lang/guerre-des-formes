# Mettre La Fabrique en ligne — guide pas à pas

Ce guide s’adresse au gérant ou à la gérante, sans connaissances techniques. Comptez une demi-journée,
plus le temps que le nom de domaine soit actif (quelques heures).

Trois services en ligne travaillent ensemble :

- **Netlify** affiche le site (gratuit pour un site comme celui-ci) ;
- **Supabase** garde les réservations, la carte et les fermetures (gratuit au départ) ;
- **Resend** envoie les e-mails de confirmation et d’annulation (gratuit jusqu’à 3 000 e-mails par mois).

Notez au fur et à mesure, dans un endroit sûr (gestionnaire de mots de passe), les identifiants et clés
marqués **(à noter)**. Ne les envoyez jamais par e-mail ni dans une conversation.

## Ce que Claude peut faire pour vous, et ce que vous seul pouvez faire

| Étape | Claude (si le connecteur est branché) | Vous |
| --- | --- | --- |
| Créer les comptes, payer le domaine | — | Oui (carte bancaire, e-mails de validation) |
| Base Supabase : migrations, seed, compte gérant dans `admins`, vérifications | Oui, avec le connecteur **Supabase** (exécuter du SQL, appliquer des migrations, déployer les fonctions) | Créer le projet, désactiver les inscriptions, choisir le mot de passe du gérant |
| Clés secrètes des fonctions (Resend…) | Non : les clés ne passent jamais par la conversation | Oui, dans le tableau de bord Supabase |
| Site Netlify, variables d’environnement, déploiement | Oui, avec le connecteur **Netlify** | Relier GitHub à Netlify (autorisation à donner une fois) |
| DNS du domaine, vérification Resend | Peut vous dicter les enregistrements | Oui, chez le bureau d’enregistrement |
| Textes légaux, coordonnées, photos | Oui, modifie les fichiers si vous lui donnez les informations | Fournir les informations exactes et les photos |
| Test final (réserver, annuler) | Peut vérifier en base que tout est arrivé | Oui, sur votre téléphone, avec votre vraie boîte e-mail |

---

## 1. Acheter le nom de domaine

1. Chez un bureau d’enregistrement (OVH, Gandi, Infomaniak…), achetez le domaine, par exemple
   `lafabrique-saintetienne.fr`.
2. Décidez de l’**adresse officielle** du site : avec `www` (`https://www.mon-domaine.fr`) ou sans
   (`https://mon-domaine.fr`). Elle servira plusieurs fois plus bas, **écrite exactement pareil**
   (en `https://`, sans `/` à la fin). **(À noter)** Notez-la : c’est votre « adresse du site ».

## 2. Créer la base Supabase

1. Créez un compte sur [supabase.com](https://supabase.com), puis **New project** :
   - nom : `la-fabrique` ;
   - **région : Europe** (par exemple *Paris* ou *Frankfurt*), obligatoire pour le RGPD ;
   - mot de passe de la base : générez-le et notez-le **(à noter)**.
2. Appliquez les migrations **dans l’ordre, une seule fois chacune** : menu **SQL Editor**, collez le
   contenu du fichier, **Run**.
   1. `supabase/migrations/0001_schema.sql`
   2. `supabase/migrations/0002_booking.sql`
   3. `supabase/migrations/0003_admin.sql`
   4. `supabase/migrations/0004_production.sql` (purge automatique des réservations au bout de 12 mois,
      droits d’accès)
3. Chargez la carte : collez et lancez `supabase/seed.sql` **une seule fois**.
   **Attention :** ce fichier **efface toute la carte** avant de la recréer : le relancer plus tard ferait perdre les
   modifications faites depuis l’espace gérant.
4. Vérifiez la purge automatique : menu **Integrations → Cron** (ou **Database → Cron**), une tâche
   `purge-resa` doit exister (tous les jours à 3h17, heure UTC). Si elle n’y est pas, activez
   l’extension *pg_cron* (**Database → Extensions**) puis relancez seulement le bloc `do $$ … $$;`
   de `0004_production.sql`.

> Avec le connecteur Supabase, Claude peut faire les étapes 2 à 4 pour vous (« applique les migrations
> 0001 à 0004 puis le seed sur le projet la-fabrique »).

## 3. Le compte du gérant

1. **Inscriptions** : elles sont déjà fermées par la base de données (migration
   `0005_signups_closed.sql`) : toute création de compte par le service Auth est refusée, même si
   *Allow new users to sign up* reste coché. Décocher l’option reste une bonne habitude.
2. **Authentication → URL Configuration** : *Site URL* = votre adresse du site.
3. **Créer le compte** : « Add user » du tableau de bord est bloqué par la fermeture des inscriptions.
   Créez-le en SQL (**SQL Editor**, ou Claude avec le connecteur), en remplaçant e-mail et mot de passe :

   ```sql
   with u as (
     insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
       raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
       confirmation_token, email_change, email_change_token_new, recovery_token)
     values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
       'gerant@mon-domaine.fr', extensions.crypt('mot-de-passe-solide', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
     returning id, email
   )
   insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
   select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
     'email', now(), now(), now() from u;
   ```

4. Donnez-lui les droits de gérant : **SQL Editor**, en remplaçant l’e-mail :

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'gerant@mon-domaine.fr';
   ```

5. **Mot de passe oublié** : le site n’a pas de page « mot de passe oublié » (c’est voulu). La personne
   qui s’occupe du site le remplace depuis le tableau de bord : **SQL Editor** (ou Claude, avec le
   connecteur) :

   ```sql
   update auth.users set encrypted_password = extensions.crypt('nouveau-mot-de-passe', extensions.gen_salt('bf'))
   where email = 'gerant@mon-domaine.fr';
   ```

## 4. Les e-mails (Resend)

1. Créez un compte sur [resend.com](https://resend.com), **Domains → Add domain** avec votre domaine.
2. Ajoutez chez votre bureau d’enregistrement les enregistrements DNS indiqués par Resend (SPF, DKIM),
   attendez que le domaine soit **Verified**.
3. **API Keys → Create** (droit *Sending access*) : notez la clé **(à noter)** `re_…`.

## 5. Les fonctions de réservation (Supabase)

Deux fonctions tournent chez Supabase : `reserve` (enregistre une réservation et envoie les e-mails) et
`cancel` (annulation par le lien reçu). Le fichier `supabase/config.toml` indique déjà qu’elles sont
appelables depuis le site public.

1. Les secrets : **Edge Functions → Secrets** (ou **Project Settings → Edge Functions**), ajoutez :

   | Nom | Valeur |
   | --- | --- |
   | `RESEND_API_KEY` | la clé `re_…` de Resend |
   | `MAIL_FROM` | l’expéditeur, sur le domaine vérifié chez Resend : `La Fabrique <reservations@mon-domaine.fr>` |
   | `RESTAURANT_EMAIL` | l’adresse qui reçoit les nouvelles réservations et les annulations |
   | `SITE_URL` | votre adresse du site, **exactement** (`https://www.mon-domaine.fr`, sans `/` final) : sinon le site sera refusé par les fonctions et les liens d’annulation seront faux |

   `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont fournis automatiquement par Supabase : rien à faire
   (le code accepte aussi `SUPABASE_SECRET_KEY` si Supabase la fournit à la place).
2. Déployez les deux fonctions. Avec le connecteur Supabase, Claude le fait. Sinon, sur un ordinateur
   avec la [Supabase CLI](https://supabase.com/docs/guides/cli), dans le dossier `la-fabrique` :

   ```sh
   supabase login
   supabase link --project-ref <identifiant-du-projet>
   supabase functions deploy reserve
   supabase functions deploy cancel
   ```

3. **(À noter)** Notez, dans **Project Settings → API** : l’**URL du projet** (`https://xxxx.supabase.co`) et la clé
   **anon** (onglet *Legacy API keys*, longue clé commençant par `eyJ…`). Cette clé est publique (elle
   sera visible dans le site), c’est normal : la base est protégée par ses règles d’accès.
   N’utilisez **jamais** la clé `service_role` / `secret` dans le site.

## 6. Le site (Netlify)

1. Créez un compte sur [netlify.com](https://netlify.com) avec votre compte GitHub.
2. **Add new project → Import an existing project → GitHub**, choisissez le dépôt.
3. **Base directory : `la-fabrique`** (le dépôt contient d’autres dossiers ; ce réglage ne peut pas être
   mis dans le code). Le reste (commande `npm run build`, dossier `dist`, Node 22, en-têtes de sécurité)
   est lu dans `la-fabrique/netlify.toml`.
4. **Environment variables** (avant le premier déploiement, sinon relancez-le après) :

   | Nom | Valeur |
   | --- | --- |
   | `PUBLIC_SUPABASE_URL` | l’URL du projet Supabase |
   | `PUBLIC_SUPABASE_ANON_KEY` | la clé anon |
   | `PUBLIC_SITE_URL` | votre adresse du site (la même que `SITE_URL`) |

   `PUBLIC_SITE_URL` règle d’un coup l’adresse officielle utilisée par Google (balise canonique, plan du
   site, `robots.txt`, données du restaurant). Sans elle, le site utilise l’adresse provisoire
   `https://lafabrique-saintetienne.fr`.
5. **Deploy**. Sans les variables Supabase, le site s’affiche quand même mais sans réservation en ligne
   ni espace gérant.

## 7. Le domaine (DNS)

1. Dans Netlify : **Domain management → Add a domain**, saisissez votre domaine.
2. Suivez les indications de Netlify chez votre bureau d’enregistrement : soit confier le DNS à Netlify
   (le plus simple), soit ajouter un enregistrement `CNAME` pour `www` vers `<votre-site>.netlify.app`
   et un `A` / `ALIAS` pour le domaine nu.
3. Le certificat HTTPS est créé automatiquement (quelques minutes à quelques heures).
4. Vérifiez que l’adresse sans `www` renvoie bien vers l’adresse officielle choisie (ou l’inverse).

## 8. Compléter le contenu

Claude peut faire chacune de ces modifications si vous lui donnez les informations.

- **Coordonnées** : `src/data/contact.json` — téléphone (`phone` au format `+33…`, `phoneDisplay` tel qu’il
  s’affiche), compte Instagram, e-mail. Tant qu’une valeur vaut `TODO_GERANT`, le lien correspondant
  n’apparaît pas sur le site.
- **Pages légales** : remplacez chaque `[à compléter]` dans `src/pages/mentions-legales.astro` (forme
  juridique, capital, SIRET, RCS, TVA, directeur de la publication, contact, adresse de Netlify, région
  Supabase) et `src/pages/confidentialite.astro` (contact, droits, date de mise à jour).
- **Position sur la carte** : déjà réglée sur l’adresse officielle (Base Adresse Nationale). Pour
  l’affiner, modifiez `latitude` et `longitude` dans `src/lib/seo.ts` (clic droit sur
  la devanture dans OpenStreetMap ou Google Maps, « Afficher les coordonnées »). Si l’adresse change,
  modifiez-la aussi dans `supabase/functions/_shared/restaurant.ts` (adresse des e-mails ; un test vérifie
  que les deux concordent).
- **Photos** : déposez les photos (format `.webp` ou `.jpg`, environ 1 200 px de large) dans
  `public/photos/`. Les illustrations sont des emplacements `<Visuel … />` :
  - galerie : `src/components/Galerie.astro`, ajoutez `src: '/photos/salle.webp'` à la ligne voulue de
    `TUILES` ;
  - pancakes : `src/components/Pancakes.astro`, ajoutez `src="/photos/…"` au `<Visuel kind="pancakes" …>` ;
  - fait maison : `src/components/FaitMaison.astro`, ajoutez `src="/photos/…"` au `<Visuel kind="bourguignon" …>`.

  Pensez à mettre à jour le texte `alt` (description de la photo pour les personnes malvoyantes).
  L’image de partage sur les réseaux est `public/og.jpg` (1 200 × 630).

Chaque modification envoyée sur GitHub redéploie le site automatiquement.

## 9. Test final, en vrai

1. Sur votre téléphone, ouvrez le site : la pastille du haut indique « Ouvert » ou « Fermé » selon
   l’heure.
2. Réservez une table pour demain avec votre propre e-mail. Vérifiez :
   - l’e-mail de confirmation arrive (regardez aussi dans les indésirables) ;
   - `RESTAURANT_EMAIL` reçoit « Nouvelle réservation… » ;
   - la réservation apparaît dans l’espace gérant (`/gerant`, connexion avec le compte du gérant).
3. Cliquez sur « Annuler ma réservation » dans l’e-mail : la page confirme, un e-mail d’annulation arrive,
   `RESTAURANT_EMAIL` reçoit « Annulation · … », et la réservation passe en « annulée » dans l’espace
   gérant.
4. Dans l’espace gérant, ajoutez une fermeture pour un jour prochain : ce jour apparaît grisé « fermé »
   dans le formulaire de réservation (et la pastille indique « Fermé aujourd’hui » le jour même).
   Supprimez-la ensuite.

En cas de souci, les journaux des fonctions sont dans Supabase : **Edge Functions → reserve / cancel →
Logs** (ils ne contiennent jamais les noms ni les e-mails des clients, seulement les numéros de réservation).
