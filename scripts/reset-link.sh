#!/usr/bin/env bash
# One-time password reset link (good for 24 hours). Usage: npm run reset-link -- someone@example.com
set -euo pipefail
email="${1:?usage: reset-link.sh <email>}"
[[ "$email" =~ ^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+$ ]] || { echo "not an email address: $email" >&2; exit 1; }
ssh canoe "cd /opt/dungeon-crawler && set -a && . ./.env.production && set +a && node_modules/.bin/jiti scripts/reset-link.ts '$email'"
