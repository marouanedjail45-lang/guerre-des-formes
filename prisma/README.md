# PRISMA — La dernière lumière

Roguelite néon à une main, pensé pour le mobile et le partage.
Le Néant a avalé le monde. Tu incarnes le dernier Phare, un cristal qui renvoie des orbes de lumière sur les ombres qui descendent du ciel.

## Boucle de jeu (30 secondes pour comprendre, des heures pour maîtriser)

- **Une seule commande** : glisse le doigt (ou la souris, ou les flèches) pour déplacer le Phare. Les orbes partent seuls vers l'ombre la plus menaçante.
- **Ricochets** : les orbes rebondissent sur les murs, le plafond et les ennemis. Plus un orbe rebondit derrière la ligne ennemie, plus il fait de dégâts.
- **Capture** : rattrape les orbes quand ils redescendent pour les relancer aussitôt et faire monter le **combo**. Une capture au centre vaut un **PARFAIT** (double combo).
- **Réactions élémentaires** : Braise, Givre, Foudre et Venin marquent les ennemis. Frapper un ennemi marqué avec un autre élément déclenche une réaction (Fonte, Surcharge, Supraconduction, Combustion, Catalyse, Nécrose). Les six sont à découvrir dans le Codex.
- **Montées de niveau** : les ombres lâchent des éclats. À chaque niveau, tu choisis une carte parmi 3, de rareté commune à légendaire (nouveaux orbes, satellites, rayon du Phare, étincelles autoguidées, Prisme absolu…).
- **10 vagues, 2 boss** : l'Œil Abyssal (vague 5) et la Couronne du Néant (vague 10), puis la Nuit éternelle en mode infini.

## Histoire et contenu

- **Histoire** : cinématique d'introduction, un fragment de récit à chaque vague, dialogues des boss (entrée, rage, mort) et fin illustrée quand l'aube revient.
- **Éveils** : chaque Phare a une attaque ultime qui se charge en jouant (Aube éclatante, Pluie de météores, Hiver éternel, Tempête, Nuit sans fin, Arc-en-ciel).
- **6 Phares**, dont Solène, secrète, débloquée en ramenant l'aube.
- **Événements de nuit** : Éclipse, Étoile filante, Pluie d'éclats, La Nuée, Bénédiction de l'aube et le Marchand d'ombres, qui propose des pactes puissants mais risqués.
- **3 boss** avec attaques signalées et phase de rage : l'Œil Abyssal (laser), la Couronne du Néant (colonnes, spirale, éclats protecteurs), le Tisserand des Abysses (toiles qui bloquent les orbes, aiguilles chercheuses) dans la Nuit éternelle.
- **11 ennemis**, dont la Phalène qui se téléporte et le Pilier d'obsidienne, idéal pour les ricochets ; élites avec affixes (Rapide, Régénérant, Géant).
- **Lunes du défi du jour** : un modificateur différent chaque jour (Lune rouge, Lune de verre, Lune noire…).
- **15 succès** récompensés en Éclats, visibles dans le Codex.

## Mécaniques virales

- **Défi du jour** : même graine et même Phare pour tout le monde, chaque jour.
- **Défier un ami** : le lien contient la graine de ta partie et ton score (`#defi-<graine>-<phare>-<score>`). Ton ami rejoue exactement la même nuit et voit le score à battre.
- **Carte de score** : une image de 1080 × 1350 générée en jeu, prête pour les stories, partageable en un geste (Web Share API).
- **Méta-progression** : les Éclats d'aube débloquent 4 Phares supplémentaires et 7 améliorations permanentes dans le Sanctuaire.

## Technique

- HTML, CSS et JavaScript (modules ES), sans dépendance ni étape de build. Canvas 2D avec lueurs additives pré-rendues.
- Musique générative et effets sonores synthétisés en direct (Web Audio).
- PWA installable, jouable hors ligne (service worker).
- Qualité graphique adaptative : la résolution baisse automatiquement si l'appareil n'atteint pas 40 images par seconde.
- Sauvegarde locale (`localStorage`).

Pour jouer en local, sers le dossier avec n'importe quel serveur statique (les modules ES ne se chargent pas en `file://`).
