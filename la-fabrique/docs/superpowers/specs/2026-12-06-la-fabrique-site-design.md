# La Fabrique — Site vitrine + réservations — Design

_Date : 2026-12-06_

## 1. Intention

La Fabrique est un coffee shop cosy au 15 rue Honoré de Balzac, 42000 Saint-Étienne.
Sa spécialité : les **pancakes japonais fluffy**, et une cuisine **la plus maison possible**.
L'univers visuel (logo) est **kawaii / japonais** : un chat calico qui dépasse, cerisiers en fleurs, ciel bleu.

Le site doit :
1. **Donner envie de venir** (priorité n°1 : photos, ambiance, pancakes en vedette).
2. **Montrer la carte** des trois moments de la journée.
3. **Permettre de réserver** le brunch du week-end et le dîner, sans jamais dépasser les 18 places.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Site d'une page, rapide, parfait sur téléphone (la majorité des visiteurs viendront d'Instagram / Google Maps).
- Réservation en ligne en moins d'une minute, avec confirmation e-mail immédiate.
- Espace gérant pour gérer réservations, fermetures **et la carte/prix** (la carte n'est pas finale).
- Bon référencement local (« pancakes japonais Saint-Étienne », « brunch Saint-Étienne »).

**Non-objectifs (pour cette version)**
- Commande en ligne / livraison / paiement.
- Acompte ou empreinte bancaire à la réservation.
- Site multilingue.
- Programme de fidélité, newsletter.

**Anti-objectifs (ce qui serait un échec même si ça « marche »)**
- Un site qui fait « appli pour enfants » : le kawaii doit rester chaleureux et adulte, cosy.
- Du surbooking : deux réservations qui dépassent 18 couverts au même moment.
- Un gérant qui doit appeler un développeur pour changer un prix ou fermer un jour.
- Un site lent ou lourd sur mobile (pétales animés compris).

## 3. Contraintes

- **18 places** au total.
- **Horaires** :
  | | Lundi | Mardi – Vendredi | Samedi – Dimanche |
  |---|---|---|---|
  | Brunch | fermé | — | 11h – 15h |
  | Coffee shop | fermé | 16h – 19h | — |
  | Le soir (restaurant) | fermé | 19h – 22h30 | 17h – 23h |
  _(Lundi fermé : confirmé.)_
- Coûts récurrents quasi nuls : offres gratuites (Netlify, Supabase, Resend) + un nom de domaine (~10 €/an).
- Le gérant n'est pas développeur : tout ce qui change souvent se gère depuis l'espace privé.

## 4. Approches envisagées (réservation)

| Approche | Pour | Contre |
|---|---|---|
| 1. Formulaire → e-mail, confirmation manuelle | Gratuit, simple | Aucune limite de places, travail manuel |
| **2. Système maison (retenu)** | Places comptées automatiquement, confirmation immédiate, gratuit, 100 % à l'image du lieu | Plus long à construire |
| 3. Service tiers (TheFork, Zenchef) | Fiable, visibilité | Abonnement/commission, apparence imposée |

**Choisi par le gérant : approche 2.**

_Design validé par le gérant le 2026-12-06._

## 5. Le site public (une page qui défile)

Ordre des sections :
1. **Accueil** — logo, accroche (« Pancakes japonais fluffy & fait maison »), statut en direct
   (« Ouvert · Coffee shop jusqu'à 19h » / « Fermé · Ouvre demain à 16h »), bouton **Réserver**.
   Fond ciel doux + pétales de sakura qui tombent (léger, désactivé si l'utilisateur a demandé
   moins d'animations).
2. **Nos pancakes fluffy** — mise en avant des 3 recettes signature, grande photo, ce qui les rend uniques
   (soufflés, cuits à la commande, ~20 min d'attente : à confirmer).
3. **Trois moments** — Brunch · Coffee shop · Le soir : horaires + ambiance de chacun.
4. **La carte** — onglets Boissons / Sucré / Salé (+ filtre par moment). Données venant de la base,
   modifiables depuis l'espace gérant.
5. **Le fait maison** — court texte sur la philosophie.
6. **Galerie** — photos de la salle et des plats (emplacements prévus en attendant les vraies photos).
7. **Infos pratiques** — horaires complets, adresse, carte (OpenStreetMap, pas de clé requise),
   téléphone, Instagram.
8. **Réserver** — le formulaire.
9. **Pied de page** — mentions légales, politique de confidentialité (RGPD), lien espace gérant discret.

Le bouton « Réserver » reste visible en permanence (barre en bas sur mobile).

### Direction visuelle
- **Couleurs** issues du logo : fond crème, rose sakura et orange calico en accents,
  noir doux pour les titres, bleu ciel en touche légère.
- **Typo** : titres en police ronde « dessinée main » proche du logo ; texte et carte dans une
  police très lisible.
- **Mascotte** : le chat redessiné en SVG, qui dépasse en haut des sections, sur le bouton
  Réserver et la page de confirmation.
- Logo fourni conservé tel quel pour l'accueil/les réseaux ; version vectorielle du chat + texte
  pour l'en-tête et le favicon.

## 6. Réservations — règles

- **Réservables** : brunch (sam-dim 11h-15h) et le soir (mar-ven 19h-22h30, sam-dim 17h-23h).
  Le coffee shop (16h-19h) : sans réservation.
- **Créneaux** toutes les 30 min. Durée d'occupation : **1h30 au brunch**, **2h le soir**.
- Dernier créneau réservable : le dernier dont l'arrivée est au plus tard 1h avant la fermeture
  (brunch : 14h00 ; soir semaine : 21h30 ; soir week-end : 22h00).
- **Capacité** : à tout instant, la somme des couverts présents ≤ capacité en ligne
  (18 par défaut, réglable dans l'espace gérant pour garder des places sans réservation).
- **Taille de groupe** en ligne : 1 à 8. Au-delà : « Appelez-nous ».
- **Délai** : réservable jusqu'à 2h avant, et jusqu'à 60 jours à l'avance.
- **Informations demandées** : prénom + nom, e-mail, téléphone, nombre de personnes, date, heure,
  commentaire facultatif (allergies, chaise bébé, anniversaire…), case de consentement RGPD.
- **Confirmation** automatique et immédiate par e-mail (+ e-mail de notification au restaurant),
  avec lien d'annulation sécurisé (le client annule lui-même, la place se libère).
- **Anti-surbooking** : la vérification de capacité et l'enregistrement se font en une seule
  opération atomique côté base de données (pas de course entre deux clients).
- **Anti-spam** : champ piège invisible + limite de fréquence.

## 7. Espace gérant (privé, sur téléphone)

Connexion e-mail + mot de passe.
- **Réservations** : vue du jour (par service, avec total de couverts / 18), vue des jours à venir,
  ajout manuel (réservation prise par téléphone), annulation, marquer « arrivé » / « pas venu ».
- **Fermetures** : fermer un jour entier ou un service (vacances, privatisation).
- **Réglages** : capacité en ligne, taille max de groupe.
- **La carte** : ajouter / modifier / masquer un plat, changer un prix, une description,
  marquer « fait maison », « végétarien », « signature ».

## 8. La carte de départ (exemple modifiable)

Prix calés sur un restaurant classique / coffee shop de Saint-Étienne. Les noms des recettes
signature sont des propositions à remplacer.

**Boissons**
- 4 mocktails maison — 6,50 € (ex. Sakura Spritz, Yuzu Mojito, Pêche Basilic, Fruits Rouges Gingembre)
- 4 cafés gourmands — 5,50 € (ex. Latte Caramel Beurre Salé, Matcha Latte, Mocha Noisette, Chaï Latte)
  _(Confirmé : ce sont des boissons café gourmandes, sans mignardises.)_
- Classiques : expresso 2,00 € · allongé 2,20 € · cappuccino 3,80 € · chocolat chaud 4,00 € ·
  thé 3,50 € · jus de fruits 3,50 € · sodas 3,50 € · eau plate/gazeuse 50cl 3,00 €

**Sucré**
- Pancakes japonais fluffy, 3 recettes signature — 11,50 € à 12,50 €
  (ex. Sakura Fraise & Chantilly, Caramel Beurre Salé & Banane, Matcha & Fruits Rouges)
- 3 Korean toasts signature — 9,50 € (ex. Original Œuf & Fromage, Crème Brûlée, Nutella Banane)
- Tiramisu maison — 6,50 €
- Île flottante maison — 6,00 €

**Salé — Entrées**
- Corn dog — 7,00 €
- Salade César — 8,50 € (entrée) / 14,00 € (plat)
- Velouté du chef, légume du jour — 6,50 €

**Salé — Plats**
- Tagliatelles au poulet — 15,00 €
- Tagliatelles bolognaise — 14,00 €
- Bœuf bourguignon — 18,50 €
- Risotto et son poulet pané, sauce au poivre — 17,00 €

**Quel plat à quel moment (proposition)**
- Coffee shop : boissons + sucré.
- Brunch : boissons + sucré + corn dog, salade César, velouté (+ formule brunch possible plus tard).
- Le soir : entrées, plats, desserts (tiramisu, île flottante), boissons.

## 9. Architecture technique (choix du développeur)

- **Site** : Astro (pages statiques ultra-rapides, bon SEO) + TypeScript, petits scripts côté client
  pour la carte et le formulaire. Polices auto-hébergées.
- **Données** : Supabase (Postgres) — tables `reservations`, `closures`, `settings`, `menu_items`.
  Sécurité par règles RLS : le public ne peut ni lire ni modifier les réservations ; il ne peut
  que lire la carte et les créneaux disponibles via des fonctions dédiées.
- **Logique de réservation** : fonctions Postgres (`get_availability`, `create_reservation`
  atomique avec verrou, `cancel_reservation` par jeton).
- **E-mails** : fonction serveur Supabase (Edge Function) + Resend, déclenchée à la création /
  annulation. Nécessite un nom de domaine vérifié.
- **Hébergement** : Netlify (gratuit), déploiement depuis GitHub.
- **Fuseau horaire** : tous les calculs en Europe/Paris.
- **SEO local** : données structurées `Restaurant` (horaires, adresse, menu), balises Open Graph
  pour les partages Instagram/WhatsApp, sitemap.
- **Accessibilité** : contrastes vérifiés, navigation clavier, animations réduites si demandé.
- **Tests** : tests automatisés de la logique de créneaux/capacité (le cœur du risque) et un
  parcours de réservation de bout en bout dans un navigateur.
- **Code** : dossier `la-fabrique/` de ce dépôt (peut être déplacé dans un dépôt dédié).

## 10. Ce que le gérant devra fournir (pas bloquant pour construire)

- Photos (pancakes, salle, plats) — emplacements prévus d'ici là.
- Téléphone, Instagram, e-mail de réception des réservations.
- Choix et achat du nom de domaine.
- Création des comptes gratuits Supabase / Netlify / Resend (ou accès via les connecteurs).
- Noms définitifs des recettes signature et de la carte.

## 11. Laissé au développeur

Découpage des composants, détails d'animation, textes d'accroche (proposés puis validés),
mise en page exacte de l'espace gérant.
