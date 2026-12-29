create extension if not exists pg_net with schema extensions;

alter table public.diagnostics add column if not exists alerte_envoyee_le timestamptz;

create schema if not exists prive;
revoke all on schema prive from public;

create or replace function prive.alerter_nouveau_diagnostic()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://qqksunfomlyswfdkzdbm.supabase.co/functions/v1/alerte-diagnostic',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 20000
  );
  return new;
exception when others then
  -- Une alerte en panne ne doit jamais empêcher l'enregistrement du contact.
  raise warning 'alerte diagnostic : %', sqlerrm;
  return new;
end $$;
revoke all on function prive.alerter_nouveau_diagnostic() from public;

drop trigger if exists alerte_nouveau_diagnostic on public.diagnostics;
create trigger alerte_nouveau_diagnostic after insert on public.diagnostics
for each row execute function prive.alerter_nouveau_diagnostic();
