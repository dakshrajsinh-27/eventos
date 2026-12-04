-- OPTIONAL: deliver queued emails every minute even when no user action
-- triggers the queue. Enable the pg_cron and pg_net extensions first
-- (Dashboard → Database → Extensions), then run this in the SQL editor
-- after replacing the two placeholders.
select cron.schedule(
  'innovate-hub-email-queue',
  '* * * * *',
  $$
  select net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/process-email-queue',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'Authorization', 'Bearer YOUR-ANON-KEY'),
    body    := '{}'::jsonb
  );
  $$
);
