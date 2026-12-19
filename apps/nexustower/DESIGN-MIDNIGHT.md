# NexusTower — Midnight Glass

## Intention

Faire évoluer NexusTower vers un campus de supervision immersif, haut de gamme et lisible, sans transformer la tour en dashboard conventionnel. La tour 3D reste l'élément central : un étage représente un projet, le Hall reste l'entrée, la Direction pilote l'ensemble et le laboratoire Neron conserve sa personnalité R&D.

## Direction artistique

- Fond général : bleu nuit presque noir (#070D17 / #080F1B).
- Surfaces : verre fumé bleu pétrole, translucide, avec liserés froids.
- Accent principal : cyan électrique (#22D3EE).
- États : cyan (travail), ambre (attente), violet (pause), rouge (erreur), bronze (Direction).
- Matériaux 3D : façades bleu profond, ossature anthracite, espaces intérieurs sombres, bois noyer et métal brossé.
- Typographie claire, hiérarchie compacte, panneaux translucides à contraste élevé.

## Architecture des pages

- **Tour** : expérience immersive 3D du campus, du Hall, des étages projets, de la Direction et du laboratoire.
- **Dashboard** : page indépendante de supervision avec indicateurs, état de connexion, coût mensuel et liste des étages/projets ouvrant directement la scène correspondante.
- Navigation persistante entre Tour et Dashboard, avec état actif explicite et prise en charge du paramètre `?page=dashboard`.
- Les données du Dashboard proviennent exclusivement du même objet `Tower` alimenté par l'API ; aucun statut ni chiffre fictif n'est ajouté.

## Principes UX

1. La scène 3D est la scène principale ; les panneaux HTML servent à lire et agir.
2. Survol : mise en évidence discrète et feedback immédiat, sans déplacer la caméra automatiquement.
3. Clic : navigation ou ouverture d'une fiche, avec conservation des URLs et interactions existantes.
4. Les statuts affichés restent exclusivement issus des données réelles de l'API.
5. Les animations sont courtes, cohérentes et désactivées/réduites via prefers-reduced-motion.
6. Sur mobile, préserver les zones tactiles, les safe areas, le tiroir d'ascenseur et la fiche agent.

## Périmètre appliqué sur newDesign

- Système de variables CSS Midnight Glass et surfaces sombres pour les panneaux.
- Refonte des boutons, barres de navigation, ascenseur, fenêtres, badges, timeline/états, fiches agents et graphiques existants.
- Palette de la tour, de la ville et des façades adaptée au thème nocturne.
- Intérieurs projet, Direction, laboratoire Neron et Hall assombris avec éclairage froid.
- Couleurs de navigateur et PWA alignées sur le fond nocturne.
- Aucun changement des API, de la logique des agents, du parsing Claude Code, des actions HomeboxServer ou des règles de sécurité du launcher.

## Références de conception

- Awesmos : composition modulaire et blocs.
- OrbUI : états des agents et feedback IA.
- Hover.dev : survols et états interactifs.
- Paper Shaders : inspiration matière, reflets et lumière (sans imposer un shader coûteux à chaque surface).
- Bencho : micro-interactions.
- Transitions.dev : transitions de panneaux et de navigation.
- EvilCharts : inspiration pour les graphiques de coûts déjà présents.
- BoardUI : ergonomie des vues de supervision.
- OriginKit : animations et détails visuels.

Les références sont des inspirations de conception, pas des dépendances obligatoires. Préférer les composants et dépendances déjà présents (React, Three.js, React Three Fiber, Drei).

## Validation locale requise

Depuis le dépôt sur Homebox :

```bash
git fetch origin
git switch newDesign
git pull --ff-only origin newDesign
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

Puis vérifier manuellement :
- Vue tour : lisibilité de l'enseigne, niveaux, façades et ville dans la palette nocturne Midnight Glass.
- Navigation : bascule Tour / Dashboard, URL `?page=dashboard`, retour direct à un étage depuis une carte projet.
- Dashboard : indicateurs, coûts, connexion, état serveur, liste des étages et affichage responsive.
- Survol/clic d'étage : synchronisation et navigation inchangées.
- Hall : salle serveur, accueil, salle de repos, vestiaire et plan des étages.
- Étage projet : 6 postes, écrans d'agents, bulles d'activité, coût et actions Homebox.
- Direction : mobilier bronze/noyer et écran de pilotage.
- Laboratoire Neron : noyau cyan et équipements lisibles.
- Fiche agent : prompts, réponses, reprise de session et états bloquants.
- Mobile/PWA : portrait, paysage, safe areas, ascenseur et réduction des animations.

## Hors périmètre volontaire

- Remplacer la scène Three.js par une illustration statique.
- Ajouter neuf bibliothèques d'animation en dépendances.
- Inventer des données ou simuler des états d'agents.
- Modifier les permissions ou les mécanismes de lancement d'agents.
- Déployer ou fusionner cette branche automatiquement.
