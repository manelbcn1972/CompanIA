-- CompanIA. Todo lleva el prefijo cia_ para convivir con otras apps del proyecto.
-- Un hogar es una persona acompañada. Papeles: titular (manda), familiar (cuida el contenido), lector (solo informes), tablet (el dispositivo).
create table public.cia_admins (usuario uuid primary key references auth.users on delete cascade);
create table public.cia_hogares (
  id uuid primary key default gen_random_uuid(), nombre text not null check (length(nombre) between 1 and 80),
  activo boolean not null default false, creado timestamptz not null default now());
create table public.cia_miembros (
  hogar uuid not null references public.cia_hogares on delete cascade, usuario uuid not null references auth.users on delete cascade,
  papel text not null check (papel in ('titular','familiar','lector','tablet')), nombre text not null check (length(nombre) between 1 and 80),
  correo text not null, recibe boolean not null default false, creado timestamptz not null default now(), primary key (hogar, usuario));
create index cia_miembros_usuario on public.cia_miembros (usuario);
create table public.cia_invitaciones (
  id uuid primary key default gen_random_uuid(), hogar uuid not null references public.cia_hogares on delete cascade,
  papel text not null check (papel in ('familiar','lector','tablet')), nombre text not null check (length(nombre) between 1 and 80),
  huella bytea not null unique, caduca timestamptz not null default now() + interval '7 days', usada timestamptz);
create index cia_invitaciones_hogar on public.cia_invitaciones (hogar);
create table public.cia_datos (
  hogar uuid not null references public.cia_hogares on delete cascade,
  coleccion text not null check (coleccion in ('ajustes','recuerdos','uso','observaciones','fotos')),
  id text not null check (length(id) <= 80), datos jsonb not null check (pg_column_size(datos) < 60000),
  creado timestamptz not null default now(), primary key (hogar, coleccion, id));
create table public.cia_mensajes (
  id bigint generated always as identity primary key, hogar uuid not null references public.cia_hogares on delete cascade,
  quien text not null check (quien in ('persona','pajaro')), texto text not null check (length(texto) <= 4000), creado timestamptz not null default now());
create index cia_mensajes_hogar on public.cia_mensajes (hogar, creado desc);
create table public.cia_recordatorios (
  id uuid primary key default gen_random_uuid(), hogar uuid not null references public.cia_hogares on delete cascade,
  tipo text not null check (tipo in ('medicina','visita','otro')), texto text not null check (length(texto) between 1 and 200),
  hora time not null, dias smallint[] not null default '{1,2,3,4,5,6,7}', creado timestamptz not null default now());
create index cia_recordatorios_hogar on public.cia_recordatorios (hogar);
create table public.cia_avisos (
  hogar uuid not null references public.cia_hogares on delete cascade, clave text not null check (length(clave) <= 200),
  texto text not null check (length(texto) <= 300), previsto timestamptz not null, estado text not null check (estado in ('dicho','dice_que_si','no_estaba')),
  creado timestamptz not null default now(), primary key (hogar, clave));
create table public.cia_informes (
  id bigint generated always as identity primary key, hogar uuid not null references public.cia_hogares on delete cascade,
  texto text not null, enviado_a text[] not null default '{}', creado timestamptz not null default now());
create index cia_informes_hogar on public.cia_informes (hogar, creado desc);
create table public.cia_google (
  hogar uuid primary key references public.cia_hogares on delete cascade, correo text not null, testigo text not null, alcances text not null, creado timestamptz not null default now());
create table public.cia_gasto (hogar uuid not null references public.cia_hogares on delete cascade, dia date not null, llamadas int not null default 0, primary key (hogar, dia));

-- Papel de quien pregunta en un hogar activo; null si no pinta nada
create function public.cia_papel(h uuid) returns text language sql stable security definer set search_path = '' as
$$ select m.papel from public.cia_miembros m join public.cia_hogares g on g.id = m.hogar where m.hogar = h and m.usuario = (select auth.uid()) and g.activo $$;
create function public.cia_es_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.cia_admins where usuario = (select auth.uid())) $$;
create function public.cia_mis_hogares() returns table (id uuid, nombre text, papel text, activo boolean) language sql stable security definer set search_path = '' as
$$ select g.id, g.nombre, m.papel, g.activo from public.cia_miembros m join public.cia_hogares g on g.id = m.hogar where m.usuario = (select auth.uid()) order by g.creado $$;
create function public.cia_crea_hogar(p_nombre text, p_yo text) returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid; c text; begin
  if auth.uid() is null then raise exception 'sesion'; end if;
  if (select count(*) from public.cia_miembros where usuario = auth.uid() and papel = 'titular') >= 5 then raise exception 'demasiados hogares'; end if;
  select lower(email) into c from auth.users where id = auth.uid();
  insert into public.cia_hogares (nombre, activo) values (trim(p_nombre), public.cia_es_admin()) returning id into h;
  insert into public.cia_miembros (hogar, usuario, papel, nombre, correo, recibe) values (h, auth.uid(), 'titular', trim(p_yo), c, true); return h;
end $$;
create function public.cia_invita(h uuid, p_papel text, p_nombre text) returns text language plpgsql security definer set search_path = '' as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); begin
  if public.cia_papel(h) is distinct from 'titular' then raise exception 'permiso'; end if;
  if (select count(*) from public.cia_invitaciones where hogar = h and usada is null and caduca > now()) >= 20 then raise exception 'demasiadas invitaciones'; end if;
  insert into public.cia_invitaciones (hogar, papel, nombre, huella) values (h, p_papel, trim(p_nombre), sha256(convert_to(t, 'UTF8'))); return t;
end $$;
create function public.cia_acepta(t text) returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.cia_invitaciones; c text; begin
  if auth.uid() is null then raise exception 'sesion'; end if;
  update public.cia_invitaciones set usada = now() where huella = sha256(convert_to(t, 'UTF8')) and usada is null and caduca > now() returning * into i;
  if i.id is null then raise exception 'invitacion'; end if;
  select lower(email) into c from auth.users where id = auth.uid();
  insert into public.cia_miembros (hogar, usuario, papel, nombre, correo, recibe) values (i.hogar, auth.uid(), i.papel, i.nombre, c, i.papel <> 'tablet') on conflict do nothing; return i.hogar;
end $$;
create function public.cia_admin_lista() returns table (id uuid, nombre text, activo boolean, titular text, miembros bigint, creado timestamptz) language sql stable security definer set search_path = '' as
$$ select g.id, g.nombre, g.activo, (select m.correo from public.cia_miembros m where m.hogar = g.id and m.papel = 'titular' limit 1), (select count(*) from public.cia_miembros m where m.hogar = g.id), g.creado from public.cia_hogares g where public.cia_es_admin() order by g.creado desc limit 200 $$;
create function public.cia_admin_activa(h uuid, si boolean) returns void language plpgsql security definer set search_path = '' as
$$ begin if not public.cia_es_admin() then raise exception 'permiso'; end if; update public.cia_hogares set activo = si where id = h; end $$;
create function public.cia_suma_gasto(p_hogar uuid) returns int language sql security definer set search_path = '' as
$$ insert into public.cia_gasto (hogar, dia, llamadas) values (p_hogar, (now() at time zone 'Europe/Madrid')::date, 1)
   on conflict (hogar, dia) do update set llamadas = public.cia_gasto.llamadas + 1 returning llamadas $$;
revoke all on function public.cia_papel(uuid), public.cia_es_admin(), public.cia_mis_hogares(), public.cia_crea_hogar(text,text), public.cia_invita(uuid,text,text), public.cia_acepta(text), public.cia_admin_lista(), public.cia_admin_activa(uuid,boolean), public.cia_suma_gasto(uuid) from public, anon, authenticated;
grant execute on function public.cia_papel(uuid), public.cia_es_admin(), public.cia_mis_hogares(), public.cia_crea_hogar(text,text), public.cia_invita(uuid,text,text), public.cia_acepta(text), public.cia_admin_lista(), public.cia_admin_activa(uuid,boolean) to authenticated;
grant execute on function public.cia_suma_gasto(uuid) to service_role;

alter table public.cia_admins enable row level security; alter table public.cia_hogares enable row level security; alter table public.cia_miembros enable row level security;
alter table public.cia_invitaciones enable row level security; alter table public.cia_datos enable row level security; alter table public.cia_mensajes enable row level security;
alter table public.cia_recordatorios enable row level security; alter table public.cia_avisos enable row level security; alter table public.cia_informes enable row level security;
alter table public.cia_google enable row level security; alter table public.cia_gasto enable row level security;
revoke all on public.cia_admins, public.cia_hogares, public.cia_miembros, public.cia_invitaciones, public.cia_datos, public.cia_mensajes, public.cia_recordatorios, public.cia_avisos, public.cia_informes, public.cia_google, public.cia_gasto from anon, authenticated;
grant select, insert, update, delete on public.cia_datos, public.cia_recordatorios, public.cia_avisos to authenticated;
grant select, insert, delete on public.cia_mensajes to authenticated; grant select on public.cia_informes to authenticated;
grant select, delete on public.cia_miembros to authenticated; grant update (recibe) on public.cia_miembros to authenticated;

create policy cia_datos_uso on public.cia_datos for all to authenticated using (public.cia_papel(hogar) in ('titular','familiar','tablet')) with check (public.cia_papel(hogar) in ('titular','familiar','tablet'));
-- Los parientes no pueden leer las conversaciones
create policy cia_mensajes_uso on public.cia_mensajes for all to authenticated using (public.cia_papel(hogar) in ('titular','tablet')) with check (public.cia_papel(hogar) in ('titular','tablet'));
create policy cia_recordatorios_lee on public.cia_recordatorios for select to authenticated using (public.cia_papel(hogar) in ('titular','familiar','tablet'));
create policy cia_recordatorios_pone on public.cia_recordatorios for insert to authenticated with check (public.cia_papel(hogar) in ('titular','familiar'));
create policy cia_recordatorios_quita on public.cia_recordatorios for delete to authenticated using (public.cia_papel(hogar) in ('titular','familiar'));
create policy cia_avisos_uso on public.cia_avisos for all to authenticated using (public.cia_papel(hogar) in ('titular','familiar','tablet')) with check (public.cia_papel(hogar) in ('titular','familiar','tablet'));
create policy cia_informes_lee on public.cia_informes for select to authenticated using (public.cia_papel(hogar) in ('titular','familiar','lector'));
create policy cia_miembros_lee on public.cia_miembros for select to authenticated using (usuario = (select auth.uid()) or public.cia_papel(hogar) in ('titular','familiar'));
create policy cia_miembros_cambia on public.cia_miembros for update to authenticated using (usuario = (select auth.uid()) or public.cia_papel(hogar) = 'titular') with check (usuario = (select auth.uid()) or public.cia_papel(hogar) = 'titular');
-- El titular quita a otros; los demas pueden irse solos
create policy cia_miembros_quita on public.cia_miembros for delete to authenticated using (papel <> 'titular' and (usuario = (select auth.uid()) or public.cia_papel(hogar) = 'titular'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('cia-fotos', 'cia-fotos', false, 5242880, '{image/jpeg}');
create function public.cia_foto_mia(ruta text) returns boolean language sql stable security definer set search_path = '' as
$$ select case when split_part(ruta, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then coalesce(public.cia_papel(split_part(ruta, '/', 1)::uuid) in ('titular','familiar','tablet'), false) else false end $$;
revoke all on function public.cia_foto_mia(text) from public, anon; grant execute on function public.cia_foto_mia(text) to authenticated;
create policy cia_fotos on storage.objects for all to authenticated using (bucket_id = 'cia-fotos' and public.cia_foto_mia(name)) with check (bucket_id = 'cia-fotos' and public.cia_foto_mia(name));
