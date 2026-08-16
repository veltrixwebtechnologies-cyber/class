# Meridian Institute — Education Management Portal

Run a school or college online: courses, enrolment, attendance, assignments, exams, announcements and AI student insights — with separate views for students, teachers and admins.

## What it does

| Area | Highlights |
| --- | --- |
| Public site | Home, course catalogue with search and filters, course details, faculty, announcements, contact |
| Student | Profile, enrolled courses, assignments, attendance calendar, grades, printable report |
| Teacher | Rosters, attendance, assignments, grading, exams, charts |
| Admin | Overview, people and roles, course CRUD, join requests, attendance, reports, CSV/PDF export, charts |
| AI insights | Weak subjects, risk level and recommendations per student, cached and refreshed on demand |

## Roles

| Role | Lands on | Can do |
| --- | --- | --- |
| Student | `/student` | Own data only; request to join courses; submit work |
| Teacher | `/teacher` | Their own classes only |
| Admin | `/admin` | Everything, including changing roles |

New sign-ups are students. An admin promotes people in **Admin → People**.

## Tech stack

TanStack Start (React 19 + Vite 8) · TypeScript · Tailwind CSS v4 + shadcn/ui · Supabase (Postgres, auth) with row-level security · Google Gemini API · Recharts · Vitest.

## Project structure

```text
src/
  routes/            pages (file-based routing)
    _authenticated/  student.tsx, teacher.tsx, admin.tsx
    courses/         catalogue + detail
    api/public/      webhook and job endpoints
  components/        dashboard, site, ui (shadcn)
  hooks/useAuth.tsx  session + role
  lib/               server functions and helpers
  styles.css         design tokens and fonts
supabase/migrations/ database schema history
tests/rls/           access-boundary tests
```

## Run locally

Node.js 20+.

```sh
npm install
npm run dev     # http://localhost:8080
```

Other commands: `npm run build`, `npm run test`, `npm run lint`.

## Environment variables

Create a `.env` file at the project root with the following:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
GEMINI_API_KEY=your-gemini-api-key
```

## Security

- Row-level security on every table — access is decided in the database, not the UI.
- Students see only their records, teachers only their classes, admins everything.
- Roles live in a separate `user_roles` table, never on the profile.
- Public pages read published data through safe read-only database functions.
- `tests/rls/access-boundaries.test.ts` checks these boundaries automatically.

## Common tasks

- **Mark attendance** — Teacher → *Mark attendance* → pick class and date → Present / Late / Absent → Save (Admin → Attendance does the same).
- **Approve a join request** — Admin → *Join requests*.
- **Change someone's role** — Admin → *People*.
- **Refresh AI insights** — Admin → insights panel → *Refresh stale insights*.

## Deploy

Build and deploy with your preferred hosting provider (Vercel, Cloudflare Pages, etc.). Set the above environment variables in your hosting dashboard.
