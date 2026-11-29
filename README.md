# HRim

HR management system for small companies: employees, attendance, recruitment and payroll.

## Live demo

https://hrim-mbk9.onrender.com

Click **Try demo** on the landing page to explore a seeded, read-only company. No account is needed.

The demo runs on free hosting, so after a period of inactivity the first load can take up to a minute while the server wakes up. To run it locally instead, see [Running locally](#running-locally); to host your own copy, see [docs/DEPLOY.md](docs/DEPLOY.md).

## Screenshots

![Dashboard](docs/screenshots/dashboard.webp)

| | |
|---|---|
| ![Landing page](docs/screenshots/landing.webp)<br>Landing page | ![Employees](docs/screenshots/employees.webp)<br>Employee directory |
| ![Monthly report](docs/screenshots/monthly-report.webp)<br>Monthly attendance report | ![Clock in/out](docs/screenshots/clock.webp)<br>Clock in/out (desktop) |
| <img src="docs/screenshots/clock-mobile.webp" width="260" alt="Clock in/out on mobile"><br>Clock in/out (mobile) | |

## Features

- **Employees and organization:** employee directory with search and filters, departments, a head of department, and per-employee documents.
- **Roles and permissions:** four built-in roles plus custom company roles. Permissions are enforced on the server, not only hidden in the UI.
- **Clock in/out:** a separate installable PWA (`/clock`) for employees, with optional kiosk mode and photo capture. Employees see their own recent attendance and payslips there.
- **Attendance:** daily attendance, manual corrections, an audit trail of every change, a monthly report and Excel export.
- **Leave:** leave requests with approval, balances per type, and a public-holiday calendar that feeds attendance and payroll.
- **Payroll and salary calculation:** per-employee salary calculation and monthly payroll runs that can be finalised into frozen payslips. Tax and social-contribution rates are overridable per company (Azerbaijan rates built in).
- **Recruitment:** job postings, applicant pipeline with notes and ratings, status emails to applicants, and a public careers page with an application form.
- **Onboarding:** a setup wizard for new companies (industry, size, what they will use HRim for).
- **Admin portal:** a separate owner-only area to manage companies, plans and users.
- **Languages and theme:** English and Azerbaijani, light and dark mode.
- **Security:** Cloudflare Turnstile on login, registration and applications; rate limiting; revocable sessions; password reset by email.

## Tech stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Query, React Router, Recharts, i18next, zod, ExcelJS, PWA service worker.
- **Backend:** Node.js, Express, Prisma, PostgreSQL, JWT, bcrypt, Nodemailer.

## Project structure

```
src/
  pages/        one file per screen (Dashboard, Employees, Attendance, Payroll, ...)
  components/   shared components; ui/ holds the shadcn primitives
  hooks/        React Query hooks and permission helpers
  lib/          API client, i18n, validation, formatting
  locales/      en and az translations
server/
  src/routes/       Express route handlers, one file per area
  src/middleware/   auth, permissions, rate limiting, uploads
  src/lib/          tax engine, calendar, mail, audit log
  prisma/           schema and migrations
docs/             setup guide and demo-mode notes
```

## Running locally

Requires Node.js 20+ and PostgreSQL.

```bash
git clone https://github.com/NasirMustafayev/hrim-prototype.git
cd hrim-prototype
./scripts/setup.sh --seed     # install, create .env files, migrate, load demo data
cd server && npm run dev      # API
npm run dev                   # frontend, from the repo root, at http://localhost:8000
```

See [docs/SETUP.md](docs/SETUP.md) for manual setup, environment variables, network and PWA access, and Cloudflare Turnstile.

## Tests

```bash
npm test                  # frontend (Vitest + Testing Library)
cd server && npm test     # server; the API tests need a PostgreSQL database
```

The server tests cover the tax engine, permissions, the working-day calendar and the HTTP API. The frontend tests cover login validation, the permissions hooks, duration formatting, translation consistency and the employee self-service panel. CI runs lint, tests and builds on every push (`.github/workflows/ci.yml`).

## License

All rights reserved. The source is public for viewing and evaluation only; no permission is granted to reuse it. See [LICENSE](LICENSE).
