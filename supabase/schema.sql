-- ════════════════════════════════════════════════════════════════
--  Base de datos de la web de la boda (Supabase).
--  Pega TODO este archivo en Supabase → SQL Editor → Run.
--  Se puede ejecutar varias veces sin romper nada.
-- ════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

-- ───────────── Tablas ─────────────
create table if not exists public.guests (
  username      text primary key,
  name          text not null,
  password_hash text not null,
  is_admin      boolean not null default false,
  created_at    timestamptz not null default now()
);

create table if not exists public.sessions (
  token      uuid primary key default gen_random_uuid(),
  username   text not null references public.guests(username) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.photos (
  id               uuid primary key default gen_random_uuid(),
  path             text not null,
  thumb_path       text,
  uploaded_by      text references public.guests(username) on delete set null,
  uploaded_by_name text not null,
  created_at       timestamptz not null default now()
);
-- Medidas de la foto (para reservar su hueco en el mosaico) e índice para paginar rápido con miles de fotos.
alter table public.photos add column if not exists width  int;
alter table public.photos add column if not exists height int;
create index if not exists photos_created_at_idx on public.photos (created_at desc);
create index if not exists photos_uploaded_by_idx on public.photos (uploaded_by, created_at desc);

create table if not exists public.scores (
  username text primary key references public.guests(username) on delete cascade,
  name     text not null,
  clicks   bigint not null default 0
);

create table if not exists public.settings (
  key   text primary key,
  value jsonb not null
);

-- ───────────── Seguridad (RLS) ─────────────
-- Invitados y sesiones NO se pueden leer desde la web: solo a través de las funciones de abajo.
alter table public.guests   enable row level security;
alter table public.sessions enable row level security;
alter table public.photos   enable row level security;
alter table public.scores   enable row level security;
alter table public.settings enable row level security; -- solo accesible por las funciones de abajo

drop policy if exists "fotos visibles" on public.photos;
create policy "fotos visibles" on public.photos for select to anon, authenticated using (true);

drop policy if exists "ranking visible" on public.scores;
create policy "ranking visible" on public.scores for select to anon, authenticated using (true);

-- ───────────── Funciones internas (no expuestas) ─────────────
create or replace function private.session_user(p_token uuid)
returns public.guests language sql stable security definer set search_path = public as $$
  select g.* from public.sessions s join public.guests g using (username) where s.token = p_token;
$$;

create or replace function private.require_user(p_token uuid)
returns public.guests language plpgsql stable security definer set search_path = public as $$
declare g public.guests;
begin
  g := private.session_user(p_token);
  if g.username is null then raise exception 'Sesión caducada. Vuelve a entrar.'; end if;
  return g;
end $$;

create or replace function private.require_admin(p_token uuid)
returns public.guests language plpgsql stable security definer set search_path = public as $$
declare g public.guests;
begin
  g := private.require_user(p_token);
  if not g.is_admin then raise exception 'Solo los administradores pueden hacer esto.'; end if;
  return g;
end $$;

-- ───────────── API pública (RPC) ─────────────
create or replace function public.login(p_username text, p_password text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare g public.guests; t uuid;
begin
  select * into g from public.guests where username = lower(trim(p_username));
  if not found or g.password_hash <> crypt(p_password, g.password_hash) then
    return null;
  end if;
  insert into public.sessions(username) values (g.username) returning token into t;
  return json_build_object('token', t, 'username', g.username, 'name', g.name, 'is_admin', g.is_admin);
end $$;

create or replace function public.whoami(p_token uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare g public.guests;
begin
  g := private.session_user(p_token);
  if g.username is null then return null; end if;
  return json_build_object('username', g.username, 'name', g.name, 'is_admin', g.is_admin);
end $$;

create or replace function public.logout(p_token uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.sessions where token = p_token;
$$;

create or replace function public.list_guests(p_token uuid)
returns table(username text, name text, is_admin boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.require_admin(p_token);
  return query select g.username, g.name, g.is_admin from public.guests g order by g.name;
end $$;

create or replace function public.add_guest(p_token uuid, p_username text, p_name text, p_password text, p_is_admin boolean default false)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform private.require_admin(p_token);
  if exists (select 1 from public.guests where username = lower(trim(p_username))) then
    raise exception 'Ese usuario ya existe.';
  end if;
  insert into public.guests(username, name, password_hash, is_admin)
  values (lower(trim(p_username)), trim(p_name), crypt(p_password, gen_salt('bf')), coalesce(p_is_admin, false));
  insert into public.scores(username, name) values (lower(trim(p_username)), trim(p_name));
end $$;

create or replace function public.remove_guest(p_token uuid, p_username text)
returns void language plpgsql security definer set search_path = public as $$
declare me public.guests;
begin
  me := private.require_admin(p_token);
  if me.username = p_username then raise exception 'No puedes borrarte a ti mismo.'; end if;
  delete from public.guests where username = p_username; -- borra también sesiones y puntuación
end $$;

-- Hora de la boda (igual que weddingDate en src/config.js). Antes, solo los admins suben fotos.
create or replace function private.wedding_start()
returns timestamptz language sql immutable as $$ select timestamptz '2027-06-12 11:30:00 Europe/Madrid' $$;

drop function if exists public.add_photo(uuid, text, text);
create or replace function public.add_photo(p_token uuid, p_path text, p_thumb_path text,
                                            p_width int default null, p_height int default null)
returns void language plpgsql security definer set search_path = public as $$
declare me public.guests;
begin
  me := private.require_user(p_token);
  if not me.is_admin and now() < private.wedding_start() then
    raise exception 'Las fotos se podrán subir a partir del 12 de junio a las 11:30.' using errcode = 'P0001';
  end if;
  insert into public.photos(path, thumb_path, uploaded_by, uploaded_by_name, width, height)
  values (p_path, p_thumb_path, me.username, me.name, p_width, p_height);
end $$;

-- Contadores del álbum en una sola consulta ligera (sin descargar la lista de fotos).
create or replace function public.photo_stats()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('photos', count(*), 'people', count(distinct uploaded_by)) from public.photos;
$$;

create or replace function public.delete_photo(p_token uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform private.require_admin(p_token);
  delete from public.photos where id = p_id;
end $$;

create or replace function public.add_clicks(p_token uuid, p_amount int)
returns void language plpgsql security definer set search_path = public as $$
declare me public.guests;
begin
  me := private.require_user(p_token);
  -- Límite por envío para que nadie haga trampas con la consola.
  if p_amount is null or p_amount < 1 then return; end if;
  insert into public.scores(username, name, clicks) values (me.username, me.name, least(p_amount, 500))
  on conflict (username) do update set clicks = public.scores.clicks + least(p_amount, 500);
end $$;

-- WiFi de la boda: solo lo ven usuarios con sesión y solo lo cambian administradores.
create or replace function public.get_wifi(p_token uuid)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  perform private.require_user(p_token);
  return (select value::json from public.settings where key = 'wifi');
end $$;

create or replace function public.set_wifi(p_token uuid, p_ssid text, p_password text, p_security text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform private.require_admin(p_token);
  if p_ssid is null or trim(p_ssid) = '' then
    delete from public.settings where key = 'wifi';
  else
    insert into public.settings(key, value)
    values ('wifi', json_build_object('ssid', trim(p_ssid), 'password', coalesce(p_password, ''),
                                      'security', coalesce(p_security, 'WPA'))::jsonb)
    on conflict (key) do update set value = excluded.value;
  end if;
end $$;

-- ───────────── Permisos de la API ─────────────
-- Explícitos, por si el proyecto se creó sin "Grant API access to new tables automatically".
grant usage on schema public to anon, authenticated;
grant select on public.photos, public.scores to anon, authenticated;
revoke all on public.guests, public.sessions, public.settings from anon, authenticated;
grant execute on function
  public.login(text, text),
  public.whoami(uuid),
  public.logout(uuid),
  public.list_guests(uuid),
  public.add_guest(uuid, text, text, text, boolean),
  public.remove_guest(uuid, text),
  public.add_photo(uuid, text, text, int, int),
  public.photo_stats(),
  public.delete_photo(uuid, uuid),
  public.add_clicks(uuid, int),
  public.get_wifi(uuid),
  public.set_wifi(uuid, text, text, text)
to anon, authenticated;

-- ───────────── Almacenamiento de fotos ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 10485760, array['image/jpeg', 'image/webp'])
on conflict (id) do update set allowed_mime_types = excluded.allowed_mime_types;

-- Algunos proyectos no permiten crear esta regla desde el SQL Editor. Si sale el aviso
-- "CREA LA REGLA A MANO", créala en Storage → Policies (ver README).
do $$
begin
  drop policy if exists "subir fotos boda" on storage.objects;
  create policy "subir fotos boda" on storage.objects
    for insert to anon, authenticated with check (bucket_id = 'fotos');
exception when insufficient_privilege then
  raise warning 'CREA LA REGLA A MANO: Storage → Policies → fotos → New policy → INSERT para anon';
end $$;

-- ───────────── Administradores iniciales (contraseña: boda2027) ─────────────
insert into public.guests(username, name, password_hash, is_admin) values
  ('alan',   'Alan',   extensions.crypt('boda2027', extensions.gen_salt('bf')), true),
  ('miriam', 'Miriam', extensions.crypt('boda2027', extensions.gen_salt('bf')), true),
  ('admin',  'Admin',  extensions.crypt('boda2027', extensions.gen_salt('bf')), true)
on conflict (username) do nothing;

insert into public.scores(username, name)
select username, name from public.guests
on conflict (username) do nothing;

-- ---------------------------------------------------------------------------
-- Tiempo real: el álbum se actualiza solo cuando alguien sube o borra una foto.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'photos') then
    alter publication supabase_realtime add table public.photos;
  end if;
end $$;
-- ---------------------------------------------------------------------------
-- Enlace de invitación: los invitados se registran solos con el enlace que comparten los novios.
-- El código se guarda en public.settings (clave 'invite'); cambiarlo invalida el enlace anterior.
-- ---------------------------------------------------------------------------
create or replace function public.get_invite(p_token uuid)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  perform private.require_admin(p_token);
  return (select value->>'code' from public.settings where key = 'invite');
end $$;

create or replace function public.new_invite(p_token uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare c text := encode(gen_random_bytes(6), 'hex');
begin
  perform private.require_admin(p_token);
  insert into public.settings(key, value) values ('invite', json_build_object('code', c)::jsonb)
  on conflict (key) do update set value = excluded.value;
  return c;
end $$;

create or replace function public.disable_invite(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform private.require_admin(p_token);
  delete from public.settings where key = 'invite';
end $$;

create or replace function public.check_invite(p_code text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.settings where key = 'invite' and value->>'code' = p_code);
$$;

-- Crea el invitado (nunca administrador) y deja la sesión iniciada.
create or replace function public.register_guest(p_code text, p_username text, p_name text, p_password text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare u text := lower(trim(p_username)); n text := trim(p_name); t uuid;
begin
  if not public.check_invite(p_code) then
    raise exception 'El enlace de invitación ya no es válido. Pide uno nuevo a los novios.';
  end if;
  if n is null or length(n) < 2 or length(n) > 40 then raise exception 'Escribe tu nombre.'; end if;
  if u !~ '^[a-z0-9._-]{2,30}$' then raise exception 'Usuario no válido (solo letras, números, . _ -).'; end if;
  if p_password is null or length(p_password) < 4 then
    raise exception 'La contraseña debe tener al menos 4 caracteres.';
  end if;
  if exists (select 1 from public.guests where username = u) then
    raise exception 'Ese usuario ya existe, prueba con otro.';
  end if;
  if (select count(*) from public.guests) >= 1000 then raise exception 'No se admiten más registros.'; end if;
  insert into public.guests(username, name, password_hash, is_admin) values (u, n, crypt(p_password, gen_salt('bf')), false);
  insert into public.scores(username, name) values (u, n) on conflict (username) do nothing;
  insert into public.sessions(username) values (u) returning token into t;
  return json_build_object('token', t, 'username', u, 'name', n, 'is_admin', false);
end $$;

revoke all on function public.get_invite(uuid), public.new_invite(uuid), public.disable_invite(uuid),
  public.check_invite(text), public.register_guest(text, text, text, text) from public;
grant execute on function public.get_invite(uuid), public.new_invite(uuid), public.disable_invite(uuid),
  public.check_invite(text), public.register_guest(text, text, text, text) to anon, authenticated;
-- ---------------------------------------------------------------------------
-- Comida: alergias, intolerancias y dieta de cada invitado.
-- Solo se accede con las funciones de abajo: cada uno ve la suya y los administradores, todas.
-- (El reinicio del día de la boda NO las borra: hacen falta ese día.)
-- ---------------------------------------------------------------------------
create table if not exists public.diets (
  username   text primary key references public.guests(username) on delete cascade,
  items      text[] not null default '{}',
  notes      text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.diets enable row level security;
revoke all on public.diets from anon, authenticated;

create or replace function public.get_my_diet(p_token uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare me public.guests;
begin
  me := private.require_user(p_token);
  return (select json_build_object('items', items, 'notes', notes, 'updated_at', updated_at)
          from public.diets where username = me.username);
end $$;

create or replace function public.set_my_diet(p_token uuid, p_items text[], p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare me public.guests;
        clean text[] := array(select distinct left(trim(i), 40) from unnest(coalesce(p_items, '{}')) i
                              where trim(i) <> '' limit 20);
begin
  me := private.require_user(p_token);
  insert into public.diets(username, items, notes, updated_at)
  values (me.username, clean, left(trim(coalesce(p_notes, '')), 300), now())
  on conflict (username) do update set items = excluded.items, notes = excluded.notes, updated_at = now();
end $$;

-- Todos los invitados, con lo que hayan contestado (answered = false si aún no lo han hecho).
create or replace function public.list_diets(p_token uuid)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  perform private.require_admin(p_token);
  return coalesce((
    select json_agg(json_build_object(
             'username', g.username, 'name', g.name, 'answered', d.username is not null,
             'items', coalesce(d.items, '{}'), 'notes', coalesce(d.notes, ''), 'updated_at', d.updated_at)
           order by g.name)
    from public.guests g left join public.diets d on d.username = g.username), '[]'::json);
end $$;

revoke all on function public.get_my_diet(uuid), public.set_my_diet(uuid, text[], text), public.list_diets(uuid) from public;
grant execute on function public.get_my_diet(uuid), public.set_my_diet(uuid, text[], text), public.list_diets(uuid)
  to anon, authenticated;

-- ════════════════════════════════════════════════════════════════
--  Juego "Esta es mi primera copa": vídeos de hasta 30 s
-- ════════════════════════════════════════════════════════════════
create table if not exists public.videos (
  id               uuid primary key default gen_random_uuid(),
  path             text not null,
  poster_path      text,
  uploaded_by      text references public.guests(username) on delete set null,
  uploaded_by_name text not null,
  duration         real not null check (duration > 0 and duration <= 31),
  width            int,
  height           int,
  created_at       timestamptz not null default now()
);
create index if not exists videos_created_at_idx on public.videos (created_at desc);
alter table public.videos enable row level security;
drop policy if exists "videos visibles" on public.videos;
create policy "videos visibles" on public.videos for select to anon, authenticated using (true);
grant select on public.videos to anon, authenticated;

-- Mismas reglas que las fotos: los invitados suben desde la hora de la boda; los admins, siempre.
-- Repetir la subida con el mismo id no duplica el vídeo (reintentos sin conexión).
create or replace function public.add_video(p_token uuid, p_id uuid, p_path text, p_poster_path text,
                                            p_duration real, p_width int default null, p_height int default null)
returns void language plpgsql security definer set search_path = public as $$
declare me public.guests;
begin
  me := private.require_user(p_token);
  if not me.is_admin and now() < private.wedding_start() then
    raise exception 'Los vídeos se podrán subir a partir del 12 de junio a las 11:30.' using errcode = 'P0001';
  end if;
  if p_duration is null or p_duration > 31 then raise exception 'El vídeo no puede durar más de 30 segundos.'; end if;
  insert into public.videos(id, path, poster_path, uploaded_by, uploaded_by_name, duration, width, height)
  values (p_id, p_path, p_poster_path, me.username, me.name, p_duration, p_width, p_height)
  on conflict (id) do nothing;
end $$;

create or replace function public.delete_video(p_token uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform private.require_admin(p_token);
  delete from public.videos where id = p_id;
end $$;

revoke all on function public.add_video(uuid, uuid, text, text, real, int, int), public.delete_video(uuid, uuid) from public;
grant execute on function public.add_video(uuid, uuid, text, text, real, int, int), public.delete_video(uuid, uuid) to anon, authenticated;

-- Carpeta de vídeos (y su imagen de portada): hasta 15 MB por archivo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 15728640, array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  drop policy if exists "subir videos boda" on storage.objects;
  create policy "subir videos boda" on storage.objects
    for insert to anon, authenticated with check (bucket_id = 'videos');
exception when insufficient_privilege then
  raise warning 'CREA LA REGLA A MANO: Storage → Policies → videos → New policy → INSERT para anon';
end $$;

-- Vídeos nuevos o borrados aparecen en directo.
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'videos') then
    alter publication supabase_realtime add table public.videos;
  end if;
end $$;

-- ───────────── Borrar de verdad ─────────────
-- Al borrar una foto o un vídeo se borran también sus archivos del Storage (con la clave
-- secreta guardada en Vault como 'boda_storage_key'; pg_net la llama en segundo plano).
create extension if not exists pg_net;

create or replace function private.delete_files(p_bucket text, p_paths text[])
returns void language plpgsql security definer set search_path = public as $$
declare key text; p text;
begin
  select decrypted_secret into key from vault.decrypted_secrets where name = 'boda_storage_key';
  if key is null then raise warning 'Falta boda_storage_key en Vault: los archivos no se han borrado'; return; end if;
  foreach p in array p_paths loop
    continue when p is null or p = '';
    perform net.http_delete(
      url := 'https://mpxpodphmnrjkjlxrlaz.supabase.co/storage/v1/object/' || p_bucket || '/' || p,
      headers := jsonb_build_object('apikey', key, 'Authorization', 'Bearer ' || key)
    );
  end loop;
end $$;

revoke all on function private.delete_files(text, text[]) from public, anon, authenticated;

create or replace function public.delete_photo(p_token uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare f public.photos;
begin
  perform private.require_admin(p_token);
  delete from public.photos where id = p_id returning * into f;
  if f.id is not null then perform private.delete_files('fotos', array[f.path, f.thumb_path]); end if;
end $$;

-- Un vídeo lo puede borrar quien lo subió o un administrador.
create or replace function public.delete_video(p_token uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me public.guests; v public.videos;
begin
  me := private.require_user(p_token);
  select * into v from public.videos where id = p_id;
  if v.id is null then return; end if;
  if not me.is_admin and v.uploaded_by is distinct from me.username then
    raise exception 'Solo puedes borrar tus propios vídeos.';
  end if;
  delete from public.videos where id = p_id;
  perform private.delete_files('videos', array[v.path, v.poster_path]);
end $$;
