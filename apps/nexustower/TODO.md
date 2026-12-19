# TODO — Tour Devstream Solutions

## Fait (v0.1)
- [x] Serveur : scan des projets + lecture des sessions Claude Code (fin de fichier, cache)
- [x] Vue tour 3D isométrique, fenêtres allumées par agent (noms dans l’ascenseur uniquement, survol synchronisé)
- [x] Vue étage : bureaux, agents animés selon leur statut, bulles d'activité
- [x] Fiche agent, ascenseur (desktop + mobile), navigation clavier, étage dans l'URL
- [x] Tests du parseur de sessions
- [x] Service systemd utilisateur + accès extérieur via Tailscale (`deploy/`)

- [x] Tour au style campus tech épuré : verre clair, dalles blanches, ombres douces, pelouses, bassin, panneaux solaires, ascenseur vitré qui rejoint l'étage survolé ; interface claire sur la vue tour
- [x] Intérieur épuré : parquet clair, bureaux blancs au plateau en chêne, baie sur des collines ensoleillées, écran mural du projet, plantes, coin café
- [x] Ville tech autour de la tour : avenues, îlots de bureaux, dômes, parcs, parkings (sans logos de marques réelles, sans circulation)
- [x] Enseignes des projets sur les immeubles les plus proches de la tour à l'écran, cadrage d'ouverture calculé pour les montrer toutes (desktop) : nom, activité, survol synchronisé avec l'ascenseur, clic → étage du projet
- [x] Tour dessinée sur 10 étages ; les projets suivants restent accessibles par l'ascenseur et leur enseigne
- [x] Connexion à HomeboxServer : statut, priorité, service en ligne et lien vers la fiche sur chaque étage ; inscription de la tour dans le registre et liens depuis le dashboard
- [x] Enseigne « DEVSTREAM SOLUTIONS » en relief sur la façade de la tour (et logo à l'accueil)
- [x] Pas d'enseigne en ville pour l'application elle-même
- [x] Santé du serveur au Hall (RDC) : panneau, écran mural, baie de serveurs, voyant dans l'ascenseur
- [x] Hall redessiné en deux pièces : salle serveur et accueil du bâtiment
- [x] Actions depuis un étage (service, build, tests, git push, déploiements) via HomeboxServer, avec confirmation et suivi
- [x] Application installable (PWA) : manifeste, icônes (dont masquable et Apple), service worker, mode hors ligne
- [x] Boutons et étiquettes en verre dépoli, coins légèrement arrondis
- [x] Clic sur la tour → Hall ; tableau d'orientation à côté des ascenseurs qui ouvre la fenêtre du plan des étages
- [x] Étages cadrés sous l'en-tête (les boutons ne masquent plus la pièce)
- [x] Salle serveur : clic sur l'écran mural → fenêtre de l'état des serveurs (remplace la barre en haut du Hall)
- [x] Allègement de la vue tour : enseignes, parkings et couronne extérieure retirés ; ville compacte de 48 îlots serrés, sans terrain vide (≈ 1 100 dessins par image au lieu de ≈ 1 960)
- [x] Pas d'ascenseur sur la vue de la tour (seulement dans les étages)
- [x] Agent placé à l'étage du projet où il travaille (dossier de travail récent), plus seulement là où la session a été lancée
- [x] Salle de repos au RDC pour les agents en pause (tous étages) ; réceptionniste décoratif à l'accueil
- [x] Pause jusqu'à 24 h ; vestiaire au RDC (4e pièce) pour les agents absents
- [x] Étage Direction (penthouse) : bureau du directeur et antichambre de l'assistant, écran de pilotage
- [x] Lancer un agent Claude Code depuis un étage (tous les droits : fichiers, commandes, git push, web ; budget et durée plafonnés, arrêt)
- [x] Coût mensuel par étage (tableau mural, remise à zéro le 1er du mois, historique au clic) et total à la Direction
- [x] Éclairage des étages selon le statut HomeboxServer (actif allumé, en pause éteint)
- [x] Bouton actif / en pause sur chaque étage (statut HomeboxServer, pilote l'éclairage)
- [x] Envoyer une demande à l'agent sélectionné depuis sa fiche (reprise de sa session)
- [x] Étage laboratoire R&D pour /srv/Neron (design propre, modules, noyau IA, lancement d'agents)

## Idées pour la suite
- [ ] Temps réel par SSE (surveiller les fichiers .jsonl) au lieu du polling 4 s
- [ ] Animation d'ascenseur entre la tour et l'étage
- [ ] Sous-agents : petits stagiaires à côté du bureau de l'agent principal
- [ ] Salle de réunion quand plusieurs agents travaillent sur le même projet
- [ ] Personnaliser étages (ordre, couleur, masquer) via un `tower.config.json`
- [ ] Afficher les worktrees comme des bureaux annexes
- [ ] Authentification si exposé hors du réseau local
- [ ] Découper le bundle (three.js ≈ 1 Mo)
- [ ] Mode allégé sur mobile si la ville + ombres saccadent (moins d'îlots, ombres plus petites)
