# Hostel Library Seat Management System

Production-ready, mobile-first web application built with **Next.js (App Router + TypeScript)**, **Tailwind CSS**, **Supabase (PostgreSQL, Realtime, Auth)**, and **jsPDF**.

## Quick Start & Deployment

### 1. Supabase Setup
1. Create a new project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run `supabase/migrations/001_initial_schema.sql`.
3. (Optional) If `pg_cron` is enabled on your Supabase plan, uncomment and run `supabase/migrations/002_cron_overdue_breaks.sql`.
4. In **Authentication -> Users**, create your first administrator account (email + password).
5. Copy the new user's `UUID` and insert them into `public.admin_users`:
   ```sql
   INSERT INTO public.admin_users (id, email, full_name, role, is_active)
   VALUES ('<AUTH_USER_UUID>', 'warden@hostel.edu', 'Chief Librarian', 'SUPER_ADMIN', true);
   ```

### 2. Environment Variables
Copy `.env.example` to `.env.local` (or configure in Vercel Project Settings):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only — never prefix with `NEXT_PUBLIC_`)
- `NEXT_PUBLIC_APP_URL` (your deployed URL, e.g. `https://library.myhostel.edu`)
- `NEXT_PUBLIC_LIBRARY_NAME`
- `CRON_SECRET` (random 32+ char string for `/api/cron/check-overdue-breaks`)
- Optional email alerts: `RESEND_API_KEY`, `ADMIN_ALERT_EMAIL`

### 3. Deploy to Vercel
1. Push this repository to GitHub/GitLab/Bitbucket and import it in Vercel.
2. Add the environment variables above.
3. `vercel.json` automatically configures a 1-minute Vercel Cron job calling `/api/cron/check-overdue-breaks`.

### 4. Generate the Permanent Student QR Code
1. Log in at `/admin/login`.
2. Click **Student QR Code** on the Live Dashboard.
3. Click **Download PNG**, print it, and post it at the library entrance.

### 5. Run Tests Locally
```bash
npm install
npm test
npm run dev
```
