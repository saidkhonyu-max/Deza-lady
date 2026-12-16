-- DEZA LADY: run this only after deploying send-sms-reminders
-- and adding the same CRON_SECRET to Supabase Edge Function secrets.
--
-- 1) Replace YOUR_PROJECT_REF with the project ref from the Supabase project URL.
-- 2) Replace GENERATE_A_LONG_RANDOM_SECRET with a unique random value.
-- 3) Store the exact same random value as the Edge Function secret CRON_SECRET.
--
-- Store the URL and cron secret in Supabase Vault (not in frontend code).

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select vault.create_secret(
  'https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-sms-reminders',
  'deza_sms_function_url'
);

select vault.create_secret(
  'GENERATE_A_LONG_RANDOM_SECRET',
  'deza_cron_secret'
);

-- Prevent duplicate schedules if this setup is run again.
select cron.unschedule(jobid)
from cron.job
where jobname = 'deza-sms-reminders-every-15-min';

select cron.schedule(
  'deza-sms-reminders-every-15-min',
  '*/15 * * * *',
  $job$
    select net.http_post(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'deza_sms_function_url'
        limit 1
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'deza_cron_secret'
          limit 1
        )
      ),
      body := '{}'::jsonb
    );
  $job$
);
