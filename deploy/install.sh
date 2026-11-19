#!/usr/bin/env bash
# Installe (ou met à jour) la tour Devstream Solutions en service permanent, accessible via Tailscale.
set -euo pipefail
cd "$(dirname "$0")/.."

pnpm install --frozen-lockfile
pnpm build

mkdir -p ~/.config/systemd/user
cp deploy/nexus-tower.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable nexus-tower.service
systemctl --user restart nexus-tower.service

# Démarrage au boot sans session ouverte
loginctl enable-linger "$USER" || echo "⚠️  linger non activé : le service ne démarrera qu'à ta connexion"

# HTTPS sur le tailnet uniquement (pas Funnel : rien n'est publié sur Internet).
# Sans droits, lance une fois : sudo tailscale set --operator=$USER
if tailscale serve --bg --https=8444 http://127.0.0.1:8791; then
  host=$(tailscale status --self --json | node -pe 'JSON.parse(require("fs").readFileSync(0)).Self.DNSName.replace(/\.$/, "")')
  echo "Tour Devstream Solutions : https://$host:8444"
else
  echo "⚠️  tailscale serve refusé : lance « sudo tailscale set --operator=$USER » puis relance ce script."
fi
