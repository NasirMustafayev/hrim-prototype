# Demo mode

The landing page's **Try demo** button signs a visitor in to a seeded company, `Demo Corp`, without a password.

- **Seeding.** `POST /api/auth/demo-login` rebuilds the demo company in PostgreSQL: departments, 20 employees, jobs, applicants and a rolling 30-day window of attendance. It runs on every click, so the data never goes stale.
- **Read-only.** The session token carries an `isDemo` flag. Write routes reject it with `403 Demo accounts are read-only`, and the Prisma client wrapper (`server/src/lib/prisma-demo.ts`) refuses writes that target the demo company even if a route forgets the check.
- **Fallback.** If seeding fails, the server falls back to an in-memory demo company so the button still works.
- **Seed by hand.** `cd server && npm run db:seed`.
