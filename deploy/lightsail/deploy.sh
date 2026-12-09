#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/deepsight}"
cd "$APP_DIR"

echo "=== [DeepSight] Pulling latest main ==="
git fetch origin main
git checkout main
git pull --ff-only origin main

echo "=== [DeepSight] Installing dev dependencies & building ==="
npm ci
npm run clean
npm run build
npm run typecheck
npm test

echo "=== [DeepSight] Pruning dev dependencies for production runtime ==="
npm prune --omit=dev

echo "=== [DeepSight] Restarting systemd service ==="
sudo systemctl restart deepsight
sleep 2

echo "=== [DeepSight] Verifying local health ==="
curl -fsS http://127.0.0.1:8787/api/health
echo ""
echo "=== [DeepSight] Deploy complete ==="
