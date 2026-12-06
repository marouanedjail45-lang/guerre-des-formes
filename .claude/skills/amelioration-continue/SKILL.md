---
name: amelioration-continue
description: Boucle d'amélioration de Mochi, l'agent de La Fabrique. À utiliser à la fin de toute tâche notable, quand une procédure se répète, quand un outil manque (connecteur, plugin, skill), ou quand le gérant demande que l'agent devienne plus performant.
---

# Amélioration continue

Objectif : chaque session laisse l'agent meilleur que la précédente. La mémoire durable, c'est le
dépôt : `CLAUDE.md` (identité, état, leçons) et `.claude/skills/` (procédures).

## 1. Fin de tâche — 2 minutes, toujours

1. Qu'est-ce qui a coûté du temps ou échoué ? Écris la leçon dans `CLAUDE.md` > « Leçons apprises »
   (date, 1–2 lignes, actionnable). Supprime les leçons devenues fausses.
2. Mets à jour « À faire » dans `CLAUDE.md` (cocher, ajouter).
3. Commit + push avec le reste du travail.

## 2. Procédure répétée → skill

Si une suite d'étapes a été faite 2 fois (ou sera clairement refaite) : crée
`.claude/skills/<nom-en-kebab>/SKILL.md` avec un frontmatter `name` + `description` (quand
l'utiliser, mots que le gérant dirait) et les étapes exactes, commandes comprises.
Préfère compléter un skill existant plutôt que d'en créer un voisin.

## 3. Outil manquant → chercher, puis proposer

- Skills déjà disponibles : `ListSkills` / `SearchSkills` ; plugins : `SearchPlugins` puis
  `SuggestPluginInstall` ; connecteurs (Gmail, Agenda, Drive, Canva, Stripe…) : `SuggestConnectors`.
  (Ces outils sont différés : charge-les avec `ToolSearch` avant l'appel.)
- Tu ne peux pas connecter un compte toi-même : la connexion (OAuth) se fait par le gérant sur
  https://claude.ai/customize/connectors, puis dans une **nouvelle** session.
- Propose en une ligne : quel outil, pour quoi faire, ce que ça débloque.
- Exemples utiles pour La Fabrique : Gmail (répondre aux clients), Google Agenda (événements,
  privatisations), Canva (affiches, posts Instagram), Google Drive (photos, menus).

## 4. Moins de demandes d'autorisation

Une commande sûre et fréquente (tests, build, lecture git) qui déclenche une demande → propose
au gérant la règle exacte à ajouter dans `.claude/settings.json` > `permissions.allow` ; c'est lui
qui l'ajoute (un agent ne s'accorde pas d'autorisations). Jamais : suppression, `git push --force`,
SQL destructif, envoi externe.

## Garde-fous

Jamais de secret dans le dépôt. Jamais d'auto-modification qui retire un garde-fou de `CLAUDE.md`.
Le gérant garde la main sur ce qui touche les clients, l'argent et les publications.
