# Devstream Solutions — la tour

_Dossier, service et dépôt gardent leur nom technique : `NexusTower`, `nexus-tower`._

La tour de la société en 3D isométrique : **chaque étage est un projet** de `/srv/Projects`, et à chaque étage on voit **les agents Claude Code travailler à leur bureau**.

- **Vue tour** : la tour est dessinée à sa taille réelle : un projet = un étage (le Hall au RDC, la Direction au sommet). Tour de verre épurée, façon campus tech : dalles blanches, pelouses, bassin, panneaux solaires sur le toit. Une travée se teinte par agent présent, à la couleur de son état (cyan au travail, ambre attend ta réponse, violet en pause). L'enseigne « DEVSTREAM SOLUTIONS » en lettres pleines est fixée en haut de la façade avant. L'ascenseur vitré extérieur rejoint l'étage survolé. Autour du campus (pelouse carrée, bassin, totem), une ville compacte (48 îlots serrés autour du campus, quatre avenues : bureaux, tours de verre, campus bas, dômes, parcs), sans terrain vide, enseignes ni circulation. Pas d'ascenseur ni de panneau sur cette vue : la tour occupe tout l'écran.
- **Vue étage** : la pièce est cadrée sous l'en-tête (nom, statut, boutons d'action), pour que les boutons ne la masquent pas.  un open space clair (parquet, bureaux blancs au plateau en chêne, baie sur des collines ensoleillées, écran mural avec le projet et sa branche, coin café) avec toujours 6 bureaux (3 × 2) : 6 agents au plus par étage, les plus actifs d'abord. L'écran de l'agent montre son état : code qui défile au travail, fond bleu en pause, noir s'il est absent.
- **Fiche agent** : clic sur un agent → dernière demande, dernier message, branche, modèle, coût, et un champ **« Envoyer une demande »** : l'agent reprend sa session (il garde son contexte) au lieu de créer un nouvel agent. Indisponible s'il travaille déjà ou attend une réponse dans son terminal. Fonctionne aussi depuis la salle de repos et le vestiaire.
- **Direction** (dernier étage, « DIR ») : un penthouse en verre fumé bronze au sommet de la tour. À l'intérieur, l'antichambre de l'assistant (bureau, fauteuils d'attente, « DIRECTION » en lettres dorées) et, derrière une cloison vitrée, le bureau du directeur : grand bureau en noyer, fauteuil en cuir, fauteuils visiteurs, bibliothèque, coin salon chesterfield, globe, baie panoramique, et un écran de pilotage (projets, agents au travail / en pause / au vestiaire, services en ligne, état du serveur). Directeur et assistant sont décoratifs ; l'étage n'est lié à aucun projet.
- **Laboratoire Neron** (« LAB », sous la Direction) : un étage rattaché à `/srv/Neron` (hors de `/srv/Projects`), au design de laboratoire R&D : sol époxy et bandes de sécurité, noyau IA lumineux au centre, six paillasses pour les agents, bras robotisé, imprimante 3D, baie de calcul, tableau d'équations, et un grand écran listant les modules Neron (sous-dossiers, dernière modification) avec le coût du mois (clic → suivi des coûts). Façade en verre bleu pétrole avec une bande cyan. Les sessions lancées dans `/srv/Neron` ou ses modules y travaillent ; « + Nouvel agent » y lance un agent dans `/srv/Neron`. Configurable : `LAB_FLOORS={"Neron":"/srv/Neron"}`.
- **Entrée par le Hall** : cliquer sur la tour mène toujours au Hall (RDC). Il n'y a pas d'ascenseur affiché au Hall : un **tableau d'orientation** sur pied, à côté des portes d'ascenseur (voyant bleu qui pulse), ouvre au clic la fenêtre du **plan des étages** (statut, activité, point ambre si un agent attend ta réponse ; un clic ouvre l'étage ; ✕, Échap ou clic à côté pour fermer).
- **Ascenseur** (dans les étages seulement) : panneau à droite (tiroir en bas sur mobile), flèches ↑/↓ du clavier, Échap pour ressortir. L'étage est dans l'URL (`?etage=15`).

## Application (PWA)

La tour s'installe comme une application depuis son adresse HTTPS (`https://homebox-3.<tailnet>.ts.net:8444`) :
- **Android (Chrome)** : menu ⋮ → « Installer l'application » ;
- **iPhone (Safari)** : Partager → « Sur l'écran d'accueil » ;
- **Ordinateur (Chrome, Edge)** : icône d'installation dans la barre d'adresse.

Elle s'ouvre alors en plein écran, sans barre de navigateur, avec son icône (tour de verre sur fond bleu, `public/icons/`, générée depuis `icon.svg`). Le service worker (`public/sw.js`) garde l'interface en cache : elle s'ouvre même sans réseau et se met à jour dès le retour de la connexion. Les données (`/api/*`) ne sont jamais mises en cache. Raccourci « Hall et santé du serveur » par appui long sur l'icône (Android). Les encoches et barres système sont respectées en mode application.

## Style

Toute l'interface utilise les mêmes surfaces de verre dépoli (fond blanc translucide, flou et saturation de l'arrière-plan, liseré clair) et des coins légèrement arrondis : 6 px pour les petites pastilles, 10 px pour les boutons et étiquettes, 16 px pour les panneaux. Les variables sont en tête de `src/styles.css` (`--glass-*`, `--r-*`).

## Lancer

```bash
pnpm install
pnpm dev          # API sur :8791 + Vite sur :5180
```

Production (un seul processus, sert le front compilé) :

```bash
pnpm build
pnpm start        # http://127.0.0.1:8791
```

## D'où viennent les données

Le serveur (`server/tower.js`) lit :
- les dossiers de `PROJECTS_ROOT` → les étages (branche git, description du `package.json`) ;
- `~/.claude/projects/<chemin-encodé>/*.jsonl` → les agents. Seule la fin de chaque fichier est lue (512 Ko), car les sessions dépassent souvent 30 Mo.

Étage d'un agent : celui du dernier projet où sa session a travaillé (dossier de travail de ses événements récents), à défaut celui du dossier où elle a été lancée, sinon le Hall.

Statut d'un agent :
| Statut | Règle |
|---|---|
| Au travail | tour non terminé et activité il y a moins de 5 min |
| Attend ta réponse | dernier outil = `AskUserQuestion` |
| En pause | tour terminé, activité il y a moins de 24 h (salle de repos) |
| Absent | plus de 24 h sans activité (vestiaire) |

## Connexion à HomeboxServer

La tour lit le registre du dashboard HomeboxServer (`GET /api/v1/projects`, port 5199) :
- sur chaque étage : statut (actif, en pause, terminé, idée), priorité, service en ligne et son port, et un lien vers la fiche du projet dans le dashboard ;
- la description du registre remplace celle du `package.json` ;
- l'ascenseur et le plan des étages signalent les projets en pause, terminés ou à l'état d'idée, et les services en ligne ;
- l'éclairage suit le statut : projet **actif** → étage allumé (façade éclairée, pièce lumineuse) ; **en pause** → étage éteint (verre sombre sur la façade, pièce dans la pénombre). Le Hall, la Direction et les autres statuts restent allumés ;
- la barre du haut indique si le registre est joignable.

Le jeton de l'API (`DASHBOARD_API_TOKEN`) est relu dans `/srv/.env` à chaque appel, côté serveur uniquement : il n'est jamais envoyé au navigateur. Résultat mis en cache 15 s. Si le dashboard est injoignable, la tour s'affiche sans ces infos.

**Actions depuis un étage** : sous les infos du projet, des boutons lancent les actions du dashboard (Démarrer ou Redémarrer/Arrêter selon l'état du service, Build, Tests, Git push, et Déployer / Mettre en production si le projet est éligible Vercel). Arrêter, Git push et les déploiements demandent une confirmation. L'action tourne en arrière-plan dans HomeboxServer ; la tour suit son état toutes les 2 s et affiche le résultat, la durée, la fin de la sortie et un lien vers le journal. Le serveur de la tour relaie la demande (`POST /api/projects/<nom>/actions`, `GET /api/activity/<id>`) avec son jeton : le navigateur n'y a jamais accès. Seule cette liste d'actions est acceptée, et les requêtes doivent porter l'en-tête `X-Tower-Action` en JSON (un site tiers ne peut pas les déclencher). Dans le journal du dashboard, la source est « nexus-tower ». L'étage de la tour elle-même n'a pas de bouton pour démarrer ou arrêter son propre service.

Dans l'autre sens, la tour est inscrite dans le registre (sous le nom `NexusTower`) (type `custom`, port 8791) et le dashboard affiche un lien « Devstream Solutions » dans son menu et « Voir l'étage » sur chaque fiche projet (`NEXUS_TOWER_URL` dans `/srv/.env`). Le lien direct vers un projet est `?projet=<nom>`.

### Santé du serveur au Hall

Le rez-de-chaussée affiche les voyants de la vue d'ensemble HomeboxServer (`GET /api/v1/overview`, cache 30 s) : niveau global, problèmes en cours, et les voyants Machine / Services et projets / Protection. Le Hall est en quatre pièces séparées par des cloisons vitrées, chacune signalée par une plaque (pictogramme et nom) au-dessus de sa porte :
- la **salle serveur**, au fond à gauche (faux plancher, deux rangées de baies dont le voyant d'état prend la couleur du serveur, écran mural des voyants, gyrophare qui clignote s'il y a un souci, climatiseur) ;
- la **salle de repos**, devant elle : tous les agents **en pause**, quel que soit leur étage, s'y retrouvent autour de la table, sur le canapé ou au comptoir de la cuisine (baby-foot, machine à café, frigo). Leur bureau reste vide à leur étage, avec la mention « En salle de repos ». Un clic sur un agent ouvre sa fiche, qui rappelle son étage ;
- l'**accueil**, à droite : logo Devstream Solutions, banque d'accueil tenue par un **réceptionniste décoratif** (aucune session), ascenseurs et tableau du plan des étages. Les rares sessions du Hall qui travaillent s'assoient à côté du réceptionniste ;
- le **vestiaire**, dans le coin avant de l'accueil : les agents **absents** (plus de 24 h sans activité), quel que soit leur étage, y sont assis sur les bancs face à leurs casiers (une bande à leur couleur). À leur étage, leur bureau indique « Au vestiaire ».

Un clic sur l'écran mural de la salle serveur ouvre la fenêtre « état des serveurs » (problèmes en cours, voyants Machine / Services et projets / Protection, lien vers la vue d'ensemble du dashboard), lisible sur mobile. L'ascenseur indique l'état du serveur à côté du RDC.

## Lancer un agent depuis un étage

Sur chaque étage de projet, **« + Nouvel agent »** ouvre une fenêtre pour taper une consigne. Après confirmation, le serveur lance `claude -p` dans le dossier du projet ; la session apparaît à un bureau de l'étage quelques secondes plus tard, comme n'importe quel agent. L'état (au travail, terminé, en échec, arrêté), le coût et la réponse finale s'affichent sous le bouton ; « Arrêter » coupe l'agent.

Permission **« tous les droits »** (`server/launcher.js`) : l'agent a les mêmes outils qu'une session ouverte à la main — modification des fichiers, Shell (tests, build, installation de paquets du projet, `git commit` / `git push`, `gh`), accès au web et sous-agents. Son `PATH` inclut `~/.local/bin` et `pnpm`. Il agit avec ton compte : un `git push` sur une branche déployée automatiquement (Vercel) peut partir en ligne.

Garde-fous : confirmation à chaque lancement, un seul agent lancé depuis la tour par étage, coût plafonné (`AGENT_MAX_BUDGET_USD`, 2 $ par défaut), durée limitée (`AGENT_MAX_MINUTES`, 30 min), consigne de 4 000 caractères au plus, mêmes protections contre les requêtes intersites que les actions. Les agents s'arrêtent avec le service. Le service tourne avec `ProtectSystem=full` : `/srv` et le dossier personnel sont accessibles, `/usr`, `/boot` et `/etc` restent en lecture seule (pas d'installation système, pas de `sudo`).

## Coûts mensuels

Chaque réponse du modèle enregistre ses jetons dans le journal de la session (entrée, sortie, écriture et lecture du cache). Le serveur (`server/costs.js`) les valorise au **tarif public de l'API** (Opus 5.5 : 4 $ / 20 $ par million de jetons, lecture du cache 0,20 $, écriture du cache 1,25 × ou 2 × l'entrée selon sa durée ; mode rapide ×2) et les cumule par mois et par dossier de travail. Vérifié : on retrouve au centime près le coût que Claude Code enregistre lui-même.

- **Chaque étage** : le tableau mural affiche le coût du mois en cours ; il repart de zéro le 1er de chaque mois. Un clic ouvre le **suivi** : mois en cours, histogramme et tableau des 12 derniers mois, moyenne des mois précédents.
- **Direction** : l'écran de pilotage affiche le **coût total du mois, tous projets** ; un clic ouvre le même suivi, avec le détail du mois par étage et sa part.
- Une réponse est rattachée au projet de son dossier de travail, sinon à l'étage où la session a été lancée (le Hall pour la racine `/srv/Projects`).

Limites : c'est une estimation au tarif API (avec un abonnement Claude, ce n'est pas la facture) ; les appels absents du journal (compaction, par exemple) ne sont pas comptés, d'où un léger écart sur les très longues sessions ; l'historique remonte aussi loin que les journaux conservés dans `~/.claude/projects`. Lecture incrémentale : ~1 s au démarrage, quelques millisecondes ensuite.

## Configuration

| Variable | Défaut |
|---|---|
| `PROJECTS_ROOT` | `/srv/Projects` |
| `CLAUDE_PROJECTS_DIR` | `~/.claude/projects` |
| `PORT` | `8791` |
| `HOST` | `127.0.0.1` |
| `MAX_AGE_DAYS` | `30` (sessions plus anciennes masquées) |
| `MAX_AGENTS_PER_FLOOR` | `6` (un étage = 6 bureaux, 6 au plus) |
| `MAX_AGENTS_IN_LOBBY` | `12` |
| `TOWER_NAME` | `Devstream Solutions` |
| `LAB_FLOORS` | `{"Neron":"/srv/Neron"}` (étages laboratoire) |
| `CLAUDE_BIN` | `~/.local/bin/claude` |
| `AGENT_MAX_BUDGET_USD` | `2` |
| `AGENT_MAX_MINUTES` | `30` |
| `AGENT_MAX_PER_FLOOR` | `6` (6 au plus) |
| `HOMEBOX_API` | `http://127.0.0.1:5199/api/v1` |
| `HOMEBOX_ENV_FILE` | `/srv/.env` (pour lire `DASHBOARD_API_TOKEN`) |
| `HOMEBOX_DASHBOARD_URL` | `http://<hôte de la page>:5199` (liens vers les fiches) |

## Accès depuis l'extérieur (Tailscale)

La tour tourne en **service systemd utilisateur** (`nexus-tower`) (démarre au boot, redémarre en cas de plantage) et n'écoute qu'en local. L'accès extérieur passe par `tailscale serve`, en HTTPS, **réservé aux appareils de ton tailnet** : rien n'est publié sur Internet.

```bash
sudo tailscale set --operator=$USER   # une seule fois, pour gérer « tailscale serve » sans sudo
./deploy/install.sh                   # build + service + tailscale serve
```

→ https://homebox-3.tail7f8e60.ts.net:8444 depuis ton téléphone ou ton PC, avec l'app Tailscale connectée.

Commandes utiles : `systemctl --user status nexus-tower`, `journalctl --user -u nexus-tower -f`. Après une modification du code : `./deploy/install.sh`.

⚠️ L'API expose le texte de tes prompts : ne la publie pas avec `tailscale funnel` ou `HOST=0.0.0.0` sans ajouter d'authentification.

## Stack

React 18 + Vite + TypeScript, Three.js via `@react-three/fiber` et `drei`, serveur Node sans dépendance. pnpm uniquement.


## Design — Midnight Glass

La branche `newDesign` introduit la direction artistique **Midnight Glass** : verre fumé bleu pétrole, fond bleu nuit, cyan électrique, matériaux architecturaux plus sombres et panneaux de supervision à contraste élevé. La tour, le Hall, les étages projets, la Direction et le laboratoire Neron conservent leurs rôles et leurs comportements. Le périmètre, les choix visuels et la procédure de validation sont documentés dans [`DESIGN-MIDNIGHT.md`](./DESIGN-MIDNIGHT.md).
