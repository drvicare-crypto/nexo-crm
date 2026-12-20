-- ============================================================
-- Nexo CRM — Integraciones de canales y registro de IA
-- Migración creada con Supabase CLI:
--   supabase migration new integraciones_canales
--
-- Contenido:
--   1. Canal "Web" permitido en conversaciones (widget de la web).
--   2. Tabla channel_identities: relaciona el usuario de cada canal
--      externo (chat_id de Telegram, wa_id de WhatsApp, PSID de
--      Messenger/Instagram) con un contacto del CRM.
--   3. Tabla ai_chat_logs: auditoría de preguntas/respuestas del
--      asistente de IA (qué respondió, con qué proveedor, cuándo).
--
-- SEGURIDAD: channel_identities y ai_chat_logs solo las usa el
-- servidor (service_role). NO se otorgan permisos a anon: el
-- navegador nunca debe leerlas ni escribirlas directamente.
-- ============================================================

-- ---------- 1. Canal Web ----------
do $$
declare
  con_name text;
begin
  -- localizar la restricción CHECK de la columna channel, sea cual sea su nombre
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

-- ---------- 2. Identidades de canal ----------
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
-- Sin políticas para anon/authenticated: solo el servidor (service_role).
grant all on public.channel_identities to service_role;

-- ---------- 3. Registro de auditoría del asistente de IA ----------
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
