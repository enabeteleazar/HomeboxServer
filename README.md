# Nexus Tower

La tour de la société en 3D isométrique : **chaque étage est un projet** de `/srv/Projects`, et à chaque étage on voit **les agents Claude Code travailler à leur bureau**.

- **Vue tour** : un étage par dossier de projet, le Hall (RDC) pour les sessions lancées à la racine. Tour futuriste qui vrille en montant, néons et halo lumineux ; une baie s'allume par agent présent, à la couleur de son état (cyan au travail, ambre attend ta réponse, violet en pause). Un anneau de scan balaie la tour, plus vite quand des agents travaillent. Les noms des étages sont dans l’ascenseur : survoler un étage le met en évidence dans l’ascenseur, et inversement.
- **Vue étage** : un open space futuriste (baie sur la ville la nuit, tableau holographique avec le projet et sa branche, baie de serveurs qui clignote plus vite quand ça travaille) avec un bureau par session Claude Code. Le liseré du bureau et la visière de l'agent prennent la couleur de son état. L'agent tape quand il travaille (le code défile sur son écran), lève la main quand il attend ta réponse, s'adosse avec un café en pause. La bulle dit ce qu'il fait (« Modifie App.tsx », « Lance les tests »…).
- **Fiche agent** : clic sur un agent → dernière demande, dernier message, branche, modèle, coût.
- **Ascenseur** : panneau à droite (tiroir en bas sur mobile), flèches ↑/↓ du clavier, Échap pour ressortir. L'étage est dans l'URL (`?etage=15`).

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

Statut d'un agent :
| Statut | Règle |
|---|---|
| Au travail | tour non terminé et activité il y a moins de 5 min |
| Attend ta réponse | dernier outil = `AskUserQuestion` |
| En pause | tour terminé, activité il y a moins de 3 h |
| Absent | plus de 3 h sans activité |

## Configuration

| Variable | Défaut |
|---|---|
| `PROJECTS_ROOT` | `/srv/Projects` |
| `CLAUDE_PROJECTS_DIR` | `~/.claude/projects` |
| `PORT` | `8791` |
| `HOST` | `127.0.0.1` |
| `MAX_AGE_DAYS` | `30` (sessions plus anciennes masquées) |
| `MAX_AGENTS_PER_FLOOR` | `12` |
| `TOWER_NAME` | `Nexus Tower` |

## Accès depuis l'extérieur (Tailscale)

Nexus Tower tourne en **service systemd utilisateur** (démarre au boot, redémarre en cas de plantage) et n'écoute qu'en local. L'accès extérieur passe par `tailscale serve`, en HTTPS, **réservé aux appareils de ton tailnet** : rien n'est publié sur Internet.

```bash
sudo tailscale set --operator=$USER   # une seule fois, pour gérer « tailscale serve » sans sudo
./deploy/install.sh                   # build + service + tailscale serve
```

→ https://homebox-3.tail7f8e60.ts.net:8444 depuis ton téléphone ou ton PC, avec l'app Tailscale connectée.

Commandes utiles : `systemctl --user status nexus-tower`, `journalctl --user -u nexus-tower -f`. Après une modification du code : `./deploy/install.sh`.

⚠️ L'API expose le texte de tes prompts : ne la publie pas avec `tailscale funnel` ou `HOST=0.0.0.0` sans ajouter d'authentification.

## Stack

React 18 + Vite + TypeScript, Three.js via `@react-three/fiber`, `drei` et `postprocessing` (bloom), serveur Node sans dépendance. pnpm uniquement.
