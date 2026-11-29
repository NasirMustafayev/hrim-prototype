# Setup

Everything needed to run HRim locally. The short version is `./scripts/setup.sh`; the rest of this page explains what it does and how to fix it when it doesn't.

## Requirements

- Node.js 20 or newer
- PostgreSQL 14 or newer
- npm

## Quick start

```bash
git clone https://github.com/NasirMustafayev/hrim-prototype.git
cd hrim-prototype
./scripts/setup.sh --seed      # installs deps, writes .env files, creates the DB, migrates, loads demo data
cd server && npm run dev       # terminal 1: API
npm run dev                    # terminal 2 (repo root): frontend
```

Open http://localhost:8000. On the landing page, **Try demo** signs you in to a seeded demo company.

## Manual setup

### 1. PostgreSQL

Install it and create an empty database:

```bash
# macOS
brew install postgresql@16 && brew services start postgresql@16
# Debian / Ubuntu
sudo apt install postgresql && sudo systemctl start postgresql

createdb hrim_db
```

If `createdb` fails with a role error, create a role that matches your OS user, or use the `postgres` superuser and put its password in `DATABASE_URL`:

```bash
sudo -u postgres psql -c "CREATE ROLE $USER WITH LOGIN SUPERUSER;"   # Linux
```

### 2. Environment files

```bash
cp .env.example .env
cp server/.env.example server/.env
```

Fill in `server/.env`. The server **refuses to start** without `JWT_SECRET` and `ADMIN_JWT_SECRET`; generate each one with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Env files are git-ignored. Only the `*.example` templates are committed.

### 3. Install, migrate, run

```bash
npm install && (cd server && npm install)
cd server && npx prisma migrate deploy && npx prisma generate
npm run dev        # API, port from PORT in server/.env
# in a second terminal, from the repo root:
npm run dev        # frontend on :8000
```

`VITE_API_BASE_URL` in the root `.env` must point at the API, for example `http://localhost:3000/api`. It is read when Vite starts, so restart the frontend after changing it.

## Environment variables

### Frontend (`.env`)

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API base URL. `/api` when the server also serves the built frontend. |
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key (public). Empty hides the widget. |

### Server (`server/.env`)

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string. |
| `JWT_SECRET` | yes | Signs company-user sessions. |
| `ADMIN_JWT_SECRET` | yes | Signs admin-portal sessions. Must differ from `JWT_SECRET`. |
| `ADMIN_PASSWORD_SHA256` | for admin portal | SHA-256 hex digest of the admin-portal password. |
| `PORT` | no | API port (defaults to 8080 when unset). |
| `NODE_ENV` | no | `development` or `production`. |
| `FRONTEND_URL` | in production | Allowed CORS origin. |
| `TURNSTILE_SECRET_KEY` | no | Enables server-side bot verification. |
| `APP_URL` | no | Public origin, used for links in emails. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | no | Outbound mail. With no `SMTP_HOST`, emails are logged, not sent. |
| `OPERATOR_EMAIL` | no | Receives upgrade requests. |
| `CLOCK_PHOTO_RETENTION_DAYS` | no | Clock-in photos are deleted after this many days (default 90). |
| `CLEANUP_INACTIVE_COMPANIES`, `CLEANUP_DRY_RUN` | no | Purging inactive companies is off by default and dry-run unless `CLEANUP_DRY_RUN=false`. |

The admin-portal password digest:

```bash
node -e "console.log(require('crypto').createHash('sha256').update('YOUR_LONG_PASSWORD').digest('hex'))"
```

## Running both servers

| Server | Directory | Command | Default URL |
|---|---|---|---|
| API | `server/` | `npm run dev` | http://localhost:3000 (your `PORT`) |
| Frontend | repo root | `npm run dev` | http://localhost:8000 |

For a production-style single service, build the frontend (`npm run build`) and the server (`cd server && npm run build && npm start`). Express serves `dist/` itself, so use `VITE_API_BASE_URL=/api`.

## Access from other devices and PWA install

Both dev servers listen on all interfaces. To open the app from a phone on the same network:

1. Find your machine's LAN IP. The API prints it at startup (`Network access: http://192.168.x.x:PORT`).
2. Set `VITE_API_BASE_URL=http://192.168.x.x:PORT/api` in the root `.env` and restart the frontend.
3. Open `http://192.168.x.x:8000` on the device.

Browsers only offer to **install** a PWA from HTTPS or `localhost`. Over plain HTTP on a LAN address the clock app works but cannot be installed. For install testing, either use a tunnel that provides HTTPS or serve the dev server over HTTPS (uncomment `https` in `vite.config.ts` and add `@vitejs/plugin-basic-ssl`; the API must then be HTTPS too, or the browser blocks mixed content).

The installed clock app is the `/clock` route. After deploying a new version, close and reopen the installed app once or twice so its service worker picks up the update.

## Cloudflare Turnstile

Turnstile protects login, registration and the public job-application form.

1. In the Cloudflare dashboard, create a Turnstile widget and note the **site key** and **secret key**.
2. Put the site key in the root `.env` as `VITE_TURNSTILE_SITE_KEY`, and the secret in `server/.env` as `TURNSTILE_SECRET_KEY`.
3. Restart both servers.

With `TURNSTILE_SECRET_KEY` empty the server skips verification entirely, which is convenient in development and must never be the case in production. For automated tests Cloudflare publishes dummy keys, for example site key `1x00000000000000000000AA` with secret `1x0000000000000000000000000000000AA` (always passes).

## Demo data

`cd server && npm run db:seed` creates the demo company (`Demo Corp`). The same seeding runs on every **Try demo** click. See [DEMO_MODE.md](DEMO_MODE.md).

## Troubleshooting

| Symptom | Fix |
|---|---|
| `[config] JWT_SECRET is not set. Refusing to start.` | Set `JWT_SECRET` and `ADMIN_JWT_SECRET` in `server/.env`. |
| `Can't reach database server at localhost:5432` | PostgreSQL is not running. Start it, then retry. |
| `password authentication failed` / `role "..." does not exist` | Fix the user and password in `DATABASE_URL`, or create the role (see PostgreSQL above). |
| `P3009` / failed migration | `npx prisma migrate status`. On a throwaway dev database, `npx prisma migrate reset` wipes it and starts clean. |
| Frontend calls `localhost:3000` in production | `VITE_API_BASE_URL` was not set when the frontend was built. Set it and rebuild. |
| Login or "Try demo" blocked by CORS | `FRONTEND_URL` must equal the page's origin exactly. |
| Admin portal says the password is not configured | Set `ADMIN_PASSWORD_SHA256`. |

## Uploaded files

Logos, resumes, employee documents and clock-in photos are stored on local disk under `server/uploads/` (git-ignored). Platforms with an ephemeral filesystem lose them on every restart, so use a persistent volume in production.
