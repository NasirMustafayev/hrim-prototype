#!/usr/bin/env bash
# One-shot local setup: installs dependencies, creates .env files with generated
# secrets, creates the database and applies migrations. Safe to re-run: it never
# overwrites an existing .env file or drops anything.
#
#   ./scripts/setup.sh            # set up
#   ./scripts/setup.sh --seed     # also load demo data
set -euo pipefail
cd "$(dirname "$0")/.."

DB_NAME="${DB_NAME:-hrim_db}"
rand() { node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"; }

command -v node >/dev/null || { echo "Node.js 20+ is required." >&2; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] || { echo "Node.js 20+ is required." >&2; exit 1; }

echo "==> Installing dependencies"
npm install
(cd server && npm install)

echo "==> Environment files"
[ -f .env ] || { cp .env.example .env; sed -i.bak 's#^VITE_API_BASE_URL=.*#VITE_API_BASE_URL=http://localhost:3000/api#' .env && rm -f .env.bak; echo "created .env"; }
if [ ! -f server/.env ]; then
  cp server/.env.example server/.env
  # Fill the secrets and a local DATABASE_URL in place. Override the URL with
  # DATABASE_URL=... ./scripts/setup.sh if your PostgreSQL needs a password.
  JWT="$(rand)" ADMIN_JWT="$(rand)" DBURL="${DATABASE_URL:-postgresql://$(whoami)@localhost:5432/$DB_NAME?schema=public}" node -e '
    const fs = require("fs"); let t = fs.readFileSync("server/.env", "utf8");
    t = t.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL="${process.env.DBURL}"`)
         .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET="${process.env.JWT}"`)
         .replace(/^ADMIN_JWT_SECRET=.*$/m, `ADMIN_JWT_SECRET="${process.env.ADMIN_JWT}"`);
    fs.writeFileSync("server/.env", t);'
  echo "created server/.env with generated JWT secrets and a local DATABASE_URL"
  echo "    Set ADMIN_PASSWORD_SHA256 (see the comment in that file) to enable the admin portal."
fi

echo "==> Database"
# -w: never prompt for a password. If PostgreSQL wants one, fall through to the
# manual instructions instead of hanging.
if command -v psql >/dev/null && command -v createdb >/dev/null && psql -w -lqt >/tmp/hrim-dblist 2>/dev/null; then
  if cut -d'|' -f1 /tmp/hrim-dblist | grep -qw "$DB_NAME"; then
    echo "database $DB_NAME already exists"
  else
    createdb -w "$DB_NAME" && echo "created database $DB_NAME"
  fi
  rm -f /tmp/hrim-dblist
else
  echo "Could not create the database automatically (psql missing, or it needs a password)."
  echo "Create an empty database named $DB_NAME yourself and set DATABASE_URL in server/.env (see docs/SETUP.md)."
fi

echo "==> Migrations"
(cd server && npx prisma migrate deploy && npx prisma generate)

if [ "${1:-}" = "--seed" ]; then
  echo "==> Demo data"
  (cd server && npm run db:seed)
fi

cat <<MSG

Done. Start both servers in two terminals:
  cd server && npm run dev     # API on :3000 (PORT in server/.env)
  npm run dev                  # frontend on :8000
MSG
