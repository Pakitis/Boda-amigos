-- ════════════════════════════════════════════════════════════════
--  Reinicio automático al empezar el día de la boda (12/06/2027, 00:00 hora de Madrid).
--  Borra TODAS las fotos y vídeos (tablas y archivos) y pone el ranking a 0.
--  Los invitados y sus contraseñas NO se tocan.
--
--  Requisito: un secreto en Vault llamado 'boda_storage_key' con la clave secreta
--  del proyecto (Project Settings → API Keys → Secret key). Se crea con:
--    select vault.create_secret('<clave secreta>', 'boda_storage_key');
--  Nunca escribas la clave en este archivo.
-- ════════════════════════════════════════════════════════════════

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Deja la boda a cero: fotos fuera (también los archivos) y clicks a 0.
create or replace function private.reiniciar_boda()
returns json language plpgsql security definer set search_path = public as $$
declare
  key text;
  obj record;
  archivos int := 0;
  fotos int;
begin
  select decrypted_secret into key from vault.decrypted_secrets where name = 'boda_storage_key';
  if key is null then raise exception 'Falta el secreto boda_storage_key en Vault'; end if;

  -- Los archivos solo se pueden borrar con la API de Storage (pg_net la llama en segundo plano).
  for obj in select bucket_id, name from storage.objects where bucket_id in ('fotos', 'videos') loop
    perform net.http_delete(
      url := 'https://mpxpodphmnrjkjlxrlaz.supabase.co/storage/v1/object/' || obj.bucket_id || '/' || obj.name,
      headers := jsonb_build_object('apikey', key, 'Authorization', 'Bearer ' || key)
    );
    archivos := archivos + 1;
  end loop;

  delete from public.photos;
  get diagnostics fotos = row_count;
  delete from public.videos;
  update public.scores set clicks = 0 where clicks <> 0;

  return json_build_object('fotos', fotos, 'archivos', archivos);
end $$;

revoke all on function private.reiniciar_boda() from public, anon, authenticated;

-- Solo actúa el día de la boda y después se desprograma (si no, se repetiría cada 12 de junio).
create or replace function private.reiniciar_boda_si_toca()
returns void language plpgsql security definer set search_path = public as $$
begin
  if (now() at time zone 'Europe/Madrid')::date = date '2027-06-12' then
    perform private.reiniciar_boda();
    perform cron.unschedule('reiniciar-boda');
  end if;
end $$;

revoke all on function private.reiniciar_boda_si_toca() from public, anon, authenticated;

-- pg_cron usa la hora UTC: 22:00 UTC del 11/06 = 00:00 del 12/06 en Madrid (horario de verano).
select cron.unschedule('reiniciar-boda') where exists (select 1 from cron.job where jobname = 'reiniciar-boda');
select cron.schedule('reiniciar-boda', '0 22 11 6 *', 'select private.reiniciar_boda_si_toca()');
