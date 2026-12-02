-- Run ONCE per Supabase project (SQL editor), after deploying the send-emails
-- Edge Function. Not a migration because it contains project-specific values.
-- Requires the pg_cron and pg_net extensions (Database -> Extensions).
--
-- Replace the two placeholders:
--   <PROJECT_REF>          your project reference (from the project URL)
--   <EMAIL_WORKER_SECRET>  the same value you set with `supabase secrets set EMAIL_WORKER_SECRET=...`

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Keep the secret in Vault instead of in the job definition.
select vault.create_secret('<EMAIL_WORKER_SECRET>', 'email_worker_secret');

select cron.schedule(
  'send-emails-every-minute',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-emails',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'email_worker_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Housekeeping: drop sent emails older than 30 days (daily at 03:15).
select cron.schedule(
  'email-outbox-cleanup',
  '15 3 * * *',
  $$ delete from public.email_outbox where status = 'sent' and sent_at < now() - interval '30 days' $$
);
