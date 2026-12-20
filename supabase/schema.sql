-- ============================================================
-- Nexo CRM — tabla de datos compartidos en Supabase (demo)
-- ============================================================
-- CÓMO USARLO:
--   1. En el panel de Supabase entra a "SQL Editor".
--   2. Crea una consulta nueva (New query).
--   3. Pega TODO este script y pulsa "Run".
--
-- QUÉ CREA:
--   Una sola tabla `crm_demo` con una sola fila (id = 1) donde la
--   aplicación guarda todo el CRM en formato JSON (columna `data`).
--   Es el paso sencillo y confiable para esta etapa; más adelante
--   se puede migrar a tablas separadas (contacts, conversations…)
--
-- SEGURIDAD (muy importante):
--   Las políticas de abajo permiten lectura/escritura ANÓNIMA solo
--   sobre esta tabla de demostración, porque la app aún no tiene
--   usuarios registrados. Sirve para aprender y compartir la demo,
--   NO para datos reales de clientes. Cuando exista autenticación
--   de usuarios, estas políticas se deben restringir.
--   La clave "service_role"/secreta jamás debe llegar al navegador.
-- ============================================================

create table if not exists public.crm_demo (
  id int primary key check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

comment on table public.crm_demo is
  'Nexo CRM (demo): una sola fila con todo el CRM en JSON.';

-- Activar seguridad por fila (RLS)
alter table public.crm_demo enable row level security;

-- Políticas para la fase de demostración (sin login de usuarios)
drop policy if exists "crm_demo lectura anonima" on public.crm_demo;
create policy "crm_demo lectura anonima"
  on public.crm_demo
  for select
  to anon, authenticated
  using (id = 1);

drop policy if exists "crm_demo insercion anonima" on public.crm_demo;
create policy "crm_demo insercion anonima"
  on public.crm_demo
  for insert
  to anon, authenticated
  with check (id = 1);

drop policy if exists "crm_demo actualizacion anonima" on public.crm_demo;
create policy "crm_demo actualizacion anonima"
  on public.crm_demo
  for update
  to anon, authenticated
  using (id = 1)
  with check (id = 1);
