-- ============================================================
-- Nexo CRM — Base de datos relacional en Supabase
-- Migración creada con Supabase CLI:
--   supabase migration new tablas_crm
-- Aplicar en la nube (con el proyecto enlazado):
--   supabase migration up --remote
-- o bien ejecutar este mismo SQL en el SQL Editor de Supabase.
--
-- Tablas:
--   contacts        → clientes y prospectos
--   conversations   → conversaciones (pertenecen a un contacto)
--   messages        → mensajes de cada conversación
--   opportunities   → oportunidades comerciales (de un contacto)
--
-- SEGURIDAD (fase demo): las políticas RLS permiten lectura y
-- escritura anónima SOLO sobre estas tablas de demostración, porque
-- la aplicación aún no tiene usuarios registrados. No usar con
-- datos reales de clientes. La clave service_role/secreta jamás
-- debe llegar al navegador; la app usa solo la clave pública.
-- ============================================================

-- ---------- Contactos ----------
create table if not exists public.contacts (
  id text primary key,
  full_name text not null,
  email text not null,
  phone text not null default '',
  company text not null,
  origin text not null check (origin in (
    'WhatsApp', 'Instagram', 'Facebook', 'Telegram',
    'Correo electrónico', 'Referido', 'Sitio web'
  )),
  tags text[] not null default '{}',
  notes text not null default '',
  created_at timestamptz not null
);

-- Sin correos duplicados sin importar mayúsculas/minúsculas
create unique index if not exists contacts_email_lower_idx
  on public.contacts (lower(email));

-- ---------- Conversaciones ----------
create table if not exists public.conversations (
  id text primary key,
  contact_id text not null references public.contacts (id) on delete cascade,
  channel text not null check (channel in (
    'WhatsApp', 'Instagram', 'Facebook', 'Telegram', 'Correo electrónico'
  )),
  status text not null check (status in ('abierta', 'pendiente', 'resuelta')),
  priority text not null check (priority in ('baja', 'media', 'alta')),
  tags text[] not null default '{}',
  last_message_at timestamptz not null
);

create index if not exists conversations_contact_idx
  on public.conversations (contact_id);
create index if not exists conversations_last_message_idx
  on public.conversations (last_message_at desc);

-- ---------- Mensajes ----------
create table if not exists public.messages (
  id text primary key,
  conversation_id text not null references public.conversations (id) on delete cascade,
  sender text not null check (sender in ('contact', 'agent')),
  body text not null,
  created_at timestamptz not null
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

-- ---------- Oportunidades comerciales ----------
create table if not exists public.opportunities (
  id text primary key,
  name text not null,
  contact_id text not null references public.contacts (id) on delete cascade,
  value double precision not null check (value >= 0),
  stage text not null check (stage in (
    'nuevo', 'contactado', 'negociacion', 'ganado', 'perdido'
  )),
  notes text not null default '',
  created_at timestamptz not null
);

create index if not exists opportunities_contact_idx
  on public.opportunities (contact_id);
create index if not exists opportunities_stage_idx
  on public.opportunities (stage);

-- ---------- Seguridad por fila (RLS) — políticas de demostración ----------
alter table public.contacts enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.opportunities enable row level security;

drop policy if exists "demo lectura" on public.contacts;
create policy "demo lectura" on public.contacts
  for select to anon, authenticated using (true);
drop policy if exists "demo insercion" on public.contacts;
create policy "demo insercion" on public.contacts
  for insert to anon, authenticated with check (true);
drop policy if exists "demo actualizacion" on public.contacts;
create policy "demo actualizacion" on public.contacts
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "demo lectura" on public.conversations;
create policy "demo lectura" on public.conversations
  for select to anon, authenticated using (true);
drop policy if exists "demo insercion" on public.conversations;
create policy "demo insercion" on public.conversations
  for insert to anon, authenticated with check (true);
drop policy if exists "demo actualizacion" on public.conversations;
create policy "demo actualizacion" on public.conversations
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "demo lectura" on public.messages;
create policy "demo lectura" on public.messages
  for select to anon, authenticated using (true);
drop policy if exists "demo insercion" on public.messages;
create policy "demo insercion" on public.messages
  for insert to anon, authenticated with check (true);
drop policy if exists "demo actualizacion" on public.messages;
create policy "demo actualizacion" on public.messages
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "demo lectura" on public.opportunities;
create policy "demo lectura" on public.opportunities
  for select to anon, authenticated using (true);
drop policy if exists "demo insercion" on public.opportunities;
create policy "demo insercion" on public.opportunities
  for insert to anon, authenticated with check (true);
drop policy if exists "demo actualizacion" on public.opportunities;
create policy "demo actualizacion" on public.opportunities
  for update to anon, authenticated using (true) with check (true);

-- ---------- Permisos de tabla para la clave pública (demo) ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.contacts to anon, authenticated;
grant select, insert, update on public.conversations to anon, authenticated;
grant select, insert, update on public.messages to anon, authenticated;
grant select, insert, update on public.opportunities to anon, authenticated;

-- ============================================================
-- Integraciones (migración 20261220181453_integraciones_canales.sql)
-- Canal Web + channel_identities + ai_chat_logs (solo servidor).
-- Ver el archivo de migración para el detalle completo.
-- ============================================================
do $$
declare
  con_name text;
begin
  select c.conname into con_name
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  where t.relname = 'conversations' and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%channel%';
  if con_name is not null then
    execute format('alter table public.conversations drop constraint %I', con_name);
  end if;
  alter table public.conversations
    add constraint conversations_channel_check check (channel in (
      'WhatsApp', 'Instagram', 'Facebook', 'Telegram', 'Correo electrónico', 'Web'
    ));
end $$;

create table if not exists public.channel_identities (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in (
    'WhatsApp', 'Instagram', 'Facebook', 'Telegram', 'Correo electrónico', 'Web'
  )),
  external_id text not null,
  contact_id text not null references public.contacts (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (channel, external_id)
);
create index if not exists channel_identities_contact_idx
  on public.channel_identities (contact_id);
alter table public.channel_identities enable row level security;
grant all on public.channel_identities to service_role;

create table if not exists public.ai_chat_logs (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  model text not null default '',
  question text not null,
  answer text not null,
  contact_id text references public.contacts (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.ai_chat_logs enable row level security;
grant all on public.ai_chat_logs to service_role;
