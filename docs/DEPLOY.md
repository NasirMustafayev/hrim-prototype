# Free demo deploy (Render + Neon)

One free Render web service runs the API and serves the built frontend; a free Neon database holds the data. `render.yaml` at the repo root describes the service.

Why Neon and not Render's own Postgres: Render's free databases are deleted 30 days after creation.

## 1. Database (Neon)

1. Create a project at neon.com in a region near you (for example Frankfurt).
2. In **Connect**, choose the **direct** connection string (not the pooled one, whose host contains `-pooler`). Prisma migrations need a direct connection.
3. Make sure it ends with `?sslmode=require`, then add `&connection_limit=3` (the server opens several Prisma clients and Neon's free tier has few connections):

   ```
   postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require&connection_limit=3
   ```

## 2. Web service (Render)

1. At render.com choose **New → Blueprint** and connect this GitHub repository. Render reads `render.yaml`.
2. When asked for `DATABASE_URL`, paste the Neon string. `JWT_SECRET` and `ADMIN_JWT_SECRET` are generated for you.
3. Deploy. The first build takes a few minutes. The start command applies the database migrations automatically.
4. Open the service URL and click **Try demo**. The first demo click seeds the demo company.

`FRONTEND_URL` and `APP_URL` are not needed: Render provides `RENDER_EXTERNAL_URL`, which the server uses.

## 3. Keep it awake

A free Render service sleeps after 15 minutes without traffic, and waking takes about a minute, which is a poor first impression for a portfolio link. Ping the health endpoint every few minutes. It does not touch the database, so Neon can still sleep.

- **GitHub Action (no extra account):** in the repo go to Settings → Secrets and variables → Actions → Variables, add `DEMO_URL` with your service URL (for example `https://hrim.onrender.com`). `.github/workflows/keep-alive.yml` pings it every 10 minutes. GitHub runs scheduled jobs on a best-effort basis and disables them after 60 days without repository activity.
- **UptimeRobot:** a free HTTP monitor on `/api/health` is more reliable.

Staying awake all month uses about 744 of Render's 750 free hours, so keep this the only free web service in that Render workspace.

## Limits to expect

- Uploaded logos, resumes and photos live on the instance's disk and disappear on every restart or redeploy. The demo account is read-only, so this only affects accounts you create yourself.
- Neon's free tier has 0.5 GB of storage and sleeps after 5 minutes idle (the next request waits about a second).
- Optional settings (`ADMIN_PASSWORD_SHA256`, Turnstile keys, SMTP) go in the Render dashboard. `VITE_TURNSTILE_SITE_KEY` is read at build time, so changing it needs a redeploy.
