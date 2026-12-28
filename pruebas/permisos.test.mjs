import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { PGlite } from '@electric-sql/pglite';
const bd = new PGlite(), U = { ana: '00000000-0000-4000-8000-000000000001', luis: '00000000-0000-4000-8000-000000000002', eva: '00000000-0000-4000-8000-000000000003', tab: '00000000-0000-4000-8000-000000000004', otro: '00000000-0000-4000-8000-000000000005' };
await bd.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('x.yo', true), '')::uuid $$;
grant usage on schema auth, storage, public to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); create table storage.objects (bucket_id text, name text); alter table storage.objects enable row level security; grant all on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;`);
for (const [n, id] of Object.entries(U)) await bd.query('insert into auth.users values ($1,$2)', [id, n + '@Casa.es']);
await bd.exec(readFileSync(new URL('../supabase/migrations/0001_compania.sql', import.meta.url), 'utf8'));
const como = async (q, sql, v = []) => { await bd.exec(`reset role; select set_config('x.yo', '${U[q]}', false); set role authenticated;`); try { return (await bd.query(sql, v)).rows; } finally { await bd.exec('reset role'); } };
const no = p => assert.rejects(p); let h;
test('un hogar nuevo nace apagado y solo un administrador lo activa', async () => {
  h = (await como('ana', "select cia_crea_hogar('Casa de Montserrat','Ana') id"))[0].id; const pon = () => como('ana', "insert into cia_datos values ($1,'ajustes','casa','{}')", [h]);
  await no(pon()); await no(como('ana', 'select cia_admin_activa($1,true)', [h])); assert.equal((await como('ana', 'select * from cia_admin_lista()')).length, 0);
  await bd.query('insert into cia_admins values ($1)', [U.otro]); await como('otro', 'select cia_admin_activa($1,true)', [h]); await pon();
});
test('las invitaciones valen una vez y dan el papel pedido', async () => {
  for (const [q, p] of [['luis', 'familiar'], ['eva', 'lector'], ['tab', 'tablet']]) { const t = (await como('ana', 'select cia_invita($1,$2,$3) t', [h, p, q]))[0].t; await como(q, 'select cia_acepta($1)', [t]); await no(como('otro', 'select cia_acepta($1)', [t])); }
  await no(como('ana', "select cia_invita($1,'titular','x')", [h])); await no(como('luis', "select cia_invita($1,'lector','x')", [h])); await no(como('ana', 'select * from cia_invitaciones'));
});
test('caducan', async () => { const t = (await como('ana', "select cia_invita($1,'lector','x') t", [h]))[0].t; await bd.query("update cia_invitaciones set caduca = now() - interval '1 minute' where usada is null"); await no(como('otro', 'select cia_acepta($1)', [t])); });
test('las conversaciones solo las ven el titular y la tablet', async () => {
  await como('tab', "insert into cia_mensajes (hogar,quien,texto) values ($1,'persona','hola')", [h]); const n = async q => (await como(q, 'select * from cia_mensajes')).length;
  assert.deepEqual([await n('ana'), await n('tab'), await n('luis'), await n('eva'), await n('otro')], [1, 1, 0, 0, 0]);
});
test('el lector solo ve informes; el ajeno, nada', async () => {
  await bd.query("insert into cia_informes (hogar,texto) values ($1,'bien')", [h]); const n = async (q, t) => (await como(q, 'select * from ' + t)).length;
  assert.equal(await n('eva', 'cia_informes'), 1); assert.equal(await n('eva', 'cia_datos'), 0); assert.equal(await n('tab', 'cia_informes'), 0); assert.equal(await n('otro', 'cia_informes'), 0); assert.equal(await n('otro', 'cia_datos'), 0); assert.equal(await n('otro', 'cia_miembros'), 0);
  await no(como('eva', "insert into cia_informes (hogar,texto) values ($1,'x')", [h])); await no(como('ana', 'select * from cia_google')); await no(como('ana', 'select cia_suma_gasto($1)', [h]));
});
test('nadie se sube de papel ni echa al titular; la tablet no pone medicinas', async () => {
  await no(como('luis', "update cia_miembros set papel='titular' where usuario=$1", [U.luis])); assert.equal((await como('luis', 'delete from cia_miembros where usuario=$1 returning 1', [U.ana])).length, 0);
  await no(como('tab', "insert into cia_recordatorios (hogar,tipo,texto,hora) values ($1,'medicina','x','09:00')", [h])); await como('luis', "insert into cia_recordatorios (hogar,tipo,texto,hora) values ($1,'medicina','x','09:00')", [h]); assert.equal((await como('tab', 'select * from cia_recordatorios')).length, 1);
});
test('fotos: solo las de su hogar', async () => { await como('luis', 'insert into storage.objects values ($1,$2)', ['cia-fotos', h + '/a.jpg']); await no(como('eva', 'insert into storage.objects values ($1,$2)', ['cia-fotos', h + '/b.jpg'])); await no(como('luis', 'insert into storage.objects values ($1,$2)', ['cia-fotos', 'suelto.jpg'])); });
test('quitar a un pariente le cierra el acceso', async () => { assert.equal((await como('ana', 'delete from cia_miembros where usuario=$1 returning 1', [U.luis])).length, 1); assert.equal((await como('luis', 'select * from cia_datos')).length, 0); });
