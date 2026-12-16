-- ============================================================================
-- Optional Supabase pg_cron Schedule for 1-Minute Overdue Break Detection
-- Note: pg_cron is available on Supabase Pro or when enabled in Extensions.
-- If pg_cron is unavailable, Vercel Cron (/api/cron/check-overdue-breaks)
-- executes public.detect_overdue_breaks() every minute with identical effect.
-- ============================================================================

-- Enable pg_cron if supported on your Supabase project:
-- CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule every minute:
-- SELECT cron.schedule(
--   'detect-overdue-library-breaks',
--   '* * * * *',
--   $$SELECT public.detect_overdue_breaks();$$
-- );
