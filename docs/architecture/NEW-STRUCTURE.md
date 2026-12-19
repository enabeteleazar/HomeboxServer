# Architecture unifiée HomeboxServer

HomeboxServer devient le dépôt central. NexusTower y sera intégré sous `apps/nexustower/`, en conservant la Tour 3D et le Dashboard.

## Cible

- `infra/` : infrastructure, sauvegardes, sécurité et services système.
- `dashboard/` : API centrale, registre des projets, historique et supervision serveur.
- `apps/nexustower/` : Tour 3D, Dashboard visuel, interface des agents et PWA.
- `docs/` : architecture, exploitation et procédures.
- `packages/` : contrats et bibliothèques partagés, seulement si une extraction est justifiée.

## Principes

1. Le registre HomeboxServer reste la source de vérité.
2. La Tour 3D est préservée ; aucune simplification fonctionnelle n'est prévue.
3. Les actions système restent côté serveur et passent par les listes blanches HomeboxServer.
4. Aucun secret dans le navigateur, les variables `VITE_*`, les assets ou les logs.
5. Les données opérationnelles (`.env`, registres locaux, bases, journaux et sauvegardes) restent hors Git.
6. Les dépôts et branches sources restent intacts jusqu'à validation complète.

## Import avec historique Git

Depuis un clone local de HomeboxServer, sur `newStructure` :

```bash
git remote add nexustower git@github.com:enabeteleazar/NexusTower.git
git fetch nexustower develop
git subtree add --prefix=apps/nexustower nexustower/develop
```

Cette importation conserve l'historique de NexusTower. Ne pas utiliser `--squash` si l'objectif est de garder les commits individuels.

## Étapes

1. Préparer le socle (cette branche).
2. Importer NexusTower dans `apps/nexustower` avec `git subtree`.
3. Unifier les commandes de développement, test, typecheck et build sans mélanger les runtimes Python et Node.
4. Raccorder l'application aux services internes HomeboxServer et réduire les appels serveur-à-serveur redondants.
5. Tester API, Tour, Dashboard, agents, logs, actions, PWA, authentification et mode dégradé.
6. Préparer le déploiement après validation ; archiver le dépôt source seulement ensuite.

## État

Cette branche établit le cadrage et la destination. L'import effectif du code et l'unification des runtimes nécessitent une opération Git multi-dépôts depuis un clone local ; ils ne sont pas encore réalisés.