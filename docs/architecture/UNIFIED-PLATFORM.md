# Plateforme unifiée Devstream Solutions — plan de convergence

> Branche de travail : `integration/unified-platform`
> Base : `HomeboxServer/newStructure`
> Statut : cadrage et migration progressive — aucune bascule de production.

## Décision

Le dépôt canonique devient **HomeboxServer**. Il porte le monorepo et le cycle de vie de la plateforme complète. Les dépôts `neronOS-Dashboard` et `NexusTower` deviennent des dépôts sources historiques pendant la migration ; ils ne sont ni supprimés ni archivés avant validation de la parité fonctionnelle et de la restauration.

Le résultat utilisateur est une seule application et une seule navigation, avec deux espaces clairement distincts :
- **Dashboard** : pilotage et administration, données, projets, agents, infrastructure et sécurité.
- **Tour** : expérience 3D immersive du campus, étages, agents et navigation visuelle.

Ce sont deux vues de la même plateforme, pas deux applications concurrentes.

## Direction UX : minimaliste, simple et Glass

Le style de référence est **Glass / Midnight Glass** déjà travaillé sur NexusTower. Il doit être conservé et harmonisé, sans réinventer une nouvelle identité visuelle.

Principes obligatoires :
- Une seule barre de navigation principale, compacte et persistante.
- Deux entrées de premier niveau seulement : **Dashboard** et **Tour**.
- Le passage Dashboard ↔ Tour doit être évident, sans menus concurrents ni navigation dupliquée.
- Fond sombre sobre, surfaces translucides, flou maîtrisé, bordures fines, contrastes lisibles et accents lumineux limités.
- Typographie, espacements, rayons, icônes, boutons, cartes, états et animations partagés via un seul système de design.
- Animations discrètes et respectueuses de `prefers-reduced-motion`; pas d'effets décoratifs qui ralentissent l'administration.
- Responsive mobile et desktop ; sur mobile, navigation compacte et actions principales accessibles.
- Éviter les tableaux de bord surchargés : afficher d'abord l'état essentiel, puis révéler les détails à la demande.
- Les états `loading`, `empty`, `error`, `offline` et `unknown` doivent être cohérents partout.
- La Tour 3D est une vue de navigation/visualisation, pas un deuxième dashboard métier. Les opérations se font dans les vues métier du Dashboard.

## Règles strictes anti-doublons

Chaque fonctionnalité métier doit avoir **une seule page canonique, un seul composant propriétaire et une seule source de données**.

Avant de créer une page, un menu, un composant, une route API ou un modèle :
1. Rechercher si une fonction équivalente existe déjà dans HomeboxServer, NÉRONOS Dashboard ou NexusTower.
2. Identifier la page et l'API qui font autorité.
3. Étendre cette page ou ce composant au lieu de créer un second exemplaire.
4. Si deux fonctions se recouvrent, les fusionner en conservant toutes les capacités utiles et leurs permissions.
5. Supprimer l'ancien accès uniquement après migration, tests et vérification des liens entrants.

Exemples de regroupements attendus :
- **Vue d'ensemble** : santé du serveur, services, alertes et état des projets dans une seule page synthétique ; pas plusieurs pages de statut concurrentes.
- **Projets** : une seule liste et une seule fiche projet regroupant dépôt, environnement, URL, état, commandes autorisées et liens vers les ressources.
- **Agents** : un seul registre pour les profils, disponibilité, runtime, affectations et sessions ; différencier clairement les agents NÉRONOS et Claude Code sans créer deux annuaires.
- **Missions et sessions** : les missions sont consultables depuis l'espace Agents/Activité ; ne pas créer plusieurs historiques parallèles.
- **Infrastructure** : regrouper Docker, services système, ressources machine et réseau sous une entrée Infrastructure avec des onglets ou sections cohérents, plutôt que multiplier les entrées de menu.
- **Protection** : regrouper pare-feu, sécurité, certificats et contrôles d'accès sous une entrée Sécurité.
- **Sauvegardes** : une page dédiée réunissant état, historique, politique, exécution et restauration ; ne pas disperser ces fonctions dans plusieurs menus.
- **Tour** : conserver la visualisation 3D, les étages et les points d'intérêt ; les détails opérationnels ouvrent la fiche canonique correspondante du Dashboard.

Une information peut apparaître dans plusieurs contextes uniquement comme **résumé ou raccourci** vers sa page canonique. Ne jamais dupliquer ses formulaires, ses règles métier, son état local persistant ou ses appels d'écriture.

## Navigation cible

La navigation doit rester courte. Proposition de regroupement, à confirmer avec l'inventaire réel des routes avant implémentation :

**Dashboard**
- **Vue d'ensemble** — santé générale, alertes et raccourcis utiles.
- **Projets** — liste, fiches, dépôts, environnements et publications.
- **Agents** — registre, disponibilité, affectations, missions et sessions.
- **Infrastructure** — système, Docker, services, ressources et réseau.
- **Sécurité** — pare-feu, Caddy/TLS, accès et contrôles.
- **Sauvegardes** — sauvegarde, historique et restauration.
- **Activité** — événements et journaux transversaux, avec filtres.

**Tour**
- Campus 3D, bâtiments/étages, agents et points d'intérêt.
- Une sélection d'agent ou de projet renvoie vers sa fiche canonique Dashboard ; elle ne crée pas une seconde fiche.

Les entrées peuvent devenir des onglets internes lorsque cela réduit le nombre de pages sans rendre l'écran trop dense. Ne pas créer de sous-menu profond. La navigation définitive sera issue de la matrice de parité et de l'analyse des routes existantes, pas d'une simple copie des anciens menus.

## Responsabilités à préserver

| Domaine | Autorité / responsabilité |
|---|---|
| Infrastructure Homebox | `infra/` : installation, Docker, réseau, pare-feu, sauvegardes, restauration, services système |
| Backend central | `dashboard/` : FastAPI, authentification, autorisations, registre, opérations autorisées, journal et métriques |
| Interface unifiée | futur `apps/web/` : React, navigation, Dashboard et Tour |
| Rendu 3D | code NexusTower migré dans l'application unifiée, isolé comme module de rendu |
| Contrats partagés | futur `packages/contracts/` : types API et modèles communs |
| Runtime NÉRONOS | reste un service externe consommé via une API explicite ; ne pas déplacer son runtime dans HomeboxServer |

HomeboxServer reste la source de vérité pour les données d'exploitation et le registre des projets. Le runtime NÉRONOS reste la source de vérité de ses agents et sessions réelles. Les interfaces ne doivent pas inventer d'état ou de métriques.

## Structure cible

```text
HomeboxServer/
├── infra/                    # infrastructure et outils système
├── dashboard/                # API FastAPI, auth, registre, actions et journal
├── apps/
│   ├── web/                  # application React unique
│   │   ├── dashboard/        # vues d'administration
│   │   ├── tower/            # navigation et scènes 3D
│   │   └── shared/           # shell, navigation, composants
│   └── nexustower/           # zone de transition, supprimée après migration
├── packages/
│   └── contracts/            # contrats TypeScript partagés
├── docs/
└── Makefile
```

La structure exacte pourra être ajustée après comparaison des imports et des dépendances. Ne pas déplacer massivement les dossiers avant cette vérification.

## Constat d'audit initial (20 décembre 2026)

- `HomeboxServer/newStructure` contient déjà `infra/`, le backend central, le registre Agents/Projets/Missions/Sessions et une copie de NexusTower sous `apps/nexustower/`.
- La documentation de `newStructure` indique explicitement que l'intégration du code NexusTower est faite, mais que l'unification des runtimes et le raccordement complet au registre restent à terminer.
- `HomeboxServer/feat/homeboxserver-frontend-shell` contient un premier shell React indépendant, mais cette branche diverge de `newStructure` et son frontend est encore minimal.
- `neronOS-Dashboard/develop` est un socle React/Vite distinct (Hall, Direction, Projets) et non une application complète à fusionner telle quelle. Son modèle de données et ses appels API doivent être comparés au backend HomeboxServer avant migration.
- `NexusTower/newDesign` contient la Tour et sa propre vue Dashboard. Ses dépendances sont React 19, React Three Fiber 9 et Three 0.187 ; le socle `neronOS-Dashboard/develop` utilise React 18 et React Three Fiber 8. Il ne faut donc pas copier des composants sans aligner les versions et vérifier les APIs.
- La branche `HomeboxServer/develop` contient cinq commits spécifiques absents de `newStructure` ; ils doivent être examinés et réconciliés avant toute promotion. Les branches de fonctionnalités plus anciennes ne doivent pas être fusionnées à l'aveugle.

## Règles de migration

1. Travailler exclusivement sur des branches d'intégration ; ne pas modifier `main`, `master`, `develop` ni les services de production pendant la migration.
2. Préserver les historiques Git des dépôts sources aussi longtemps que possible. La migration des fichiers et la préservation des historiques sont deux sujets distincts.
3. Ne jamais copier les données runtime, les bases SQLite, les fichiers `.env`, jetons, certificats, clés ou sauvegardes dans Git.
4. Ne jamais exposer de jeton privilégié dans React, les variables `VITE_*`, le stockage navigateur, les logs ou le cache PWA.
5. Conserver les routes et contrats API existants jusqu'à ce que tous les consommateurs soient migrés et testés.
6. Les actions d'administration passent exclusivement par le backend HomeboxServer et ses listes blanches ; pas d'exécution de commandes depuis le navigateur.
7. Si une API ou un runtime est indisponible, afficher explicitement `unavailable` / `unknown`, jamais un état sain simulé.
8. Ne pas supprimer l'ancienne interface FastAPI/Jinja avant que toutes ses fonctions d'administration soient disponibles et validées dans la nouvelle interface.
9. Chaque étape doit avoir des tests, une procédure de retour arrière et une validation mobile/desktop.
10. Aucun changement de service systemd, port, Caddy ou pare-feu ne doit être appliqué automatiquement par cette migration.
11. Pas de nouvelle page, route, table, composant ou endpoint sans justification démontrant qu'une fonction existante ne peut pas être étendue.
12. Toute fonction regroupée doit garder ses contrôles d'accès, validations, confirmations et traces d'audit.

## Ordre de réalisation

### Phase 0 — sécurisation et inventaire
- Capturer les SHA des branches et comparer les changements spécifiques.
- Vérifier les sauvegardes et l'état des services avant intervention locale.
- Comparer les routes, les permissions et les modèles du backend.
- Produire la matrice de parité des fonctions existantes et la matrice anti-doublons (fonction, implémentation actuelle, propriétaire cible, anciennes routes à retirer).

### Phase 1 — convergence Git
- Réconcilier les cinq commits spécifiques de `HomeboxServer/develop` avec `newStructure`.
- Réexaminer les modifications de `feat/nexustower-agent-registry-integration` et vérifier qu'elles ne sont pas déjà intégrées.
- Récupérer le shell React HomeboxServer et les fonctions utiles de `neronOS-Dashboard/develop` sans remplacer les pages existantes.
- Comparer `NexusTower/newDesign` avec `apps/nexustower/` et reporter uniquement les changements manquants.

### Phase 2 — une application frontend
- Établir une seule version de React, Vite, TypeScript, Three.js et React Three Fiber.
- Unifier le shell, la navigation, le thème, les états de chargement/erreur et les contrats.
- Créer deux destinations de premier niveau : **Dashboard** et **Tour**.
- Regrouper les fonctions par domaine selon la navigation cible et la matrice anti-doublons.
- Conserver les pages infrastructure (Docker, pare-feu, sauvegardes, Caddy, services, système), projets, agents, missions, sessions et journal, mais fusionner les vues redondantes.
- Intégrer le rendu 3D comme module lazy-loaded afin qu'une erreur WebGL ne bloque pas le Dashboard.
- Appliquer le système Glass commun sans multiplier les variantes de cartes, menus ou composants.

### Phase 3 — backend et données
- Garder FastAPI comme façade centrale pour les données HomeboxServer.
- Raccorder le runtime NÉRONOS via un adaptateur authentifié et documenté.
- Éviter les registres concurrents : un identifiant stable par projet, profil agent, affectation, mission et session.
- Garder les actions système, les secrets et les journaux côté serveur.

### Phase 4 — validation et bascule
- Tests unitaires et d'intégration, typecheck, build et tests de sécurité.
- Vérification de toutes les pages et actions existantes.
- Test de restauration et test de retour arrière.
- Déploiement progressif sur un port de préproduction distinct.
- Bascule des services seulement après validation explicite et observation stable.

### Phase 5 — nettoyage
- Mettre à jour les scripts, services systemd, Caddy et documentation.
- Retirer les anciens frontends et services uniquement après preuve qu'ils ne sont plus utilisés.
- Archiver les dépôts sources après vérification de leur historique et de leurs tags ; ne pas les supprimer.

## Critères d'acceptation

- Un seul dépôt canonique et un seul point d'entrée utilisateur.
- Une navigation persistante entre **Dashboard** et **Tour**.
- Une seule page canonique par fonction métier ; les résumés et raccourcis renvoient vers cette page.
- Une seule source de vérité par donnée et aucun endpoint d'écriture concurrent.
- Une interface minimaliste, responsive et cohérente basée sur Glass / Midnight Glass.
- Toutes les fonctions d'administration HomeboxServer restent disponibles.
- Les agents, projets, missions, sessions et événements affichent des données réelles.
- La Tour 3D ne duplique pas la logique métier ni les autorisations du backend.
- Aucun secret dans le bundle frontend ou le cache PWA.
- Tous les tests, builds, procédures de restauration et contrôles de sécurité passent.
- Les services et ports de production restent inchangés jusqu'à la bascule validée.

## Hors périmètre de la fusion

Les données et services de production, les volumes Docker, les sauvegardes, les secrets, les bases de données et le runtime NÉRONOS ne sont pas à intégrer physiquement dans le dépôt Git. La plateforme les administre et les consomme par des interfaces contrôlées ; ils restent sur leurs emplacements opérationnels.
