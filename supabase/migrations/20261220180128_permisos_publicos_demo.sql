-- ============================================================
-- Nexo CRM — Permisos de acceso para la clave pública (demo)
-- Supabase exige dos capas de seguridad:
--   1. GRANT (permiso de la tabla)  ← este archivo
--   2. Políticas RLS (qué filas)     ← migración de tablas
-- Sin el GRANT, la clave anon/publishable recibe error 42501
-- aunque las políticas RLS estén correctas.
-- Solo aplica a las tablas de demostración del CRM.
-- ============================================================

grant usage on schema public to anon, authenticated;

grant select, insert, update on public.contacts to anon, authenticated;
grant select, insert, update on public.conversations to anon, authenticated;
grant select, insert, update on public.messages to anon, authenticated;
grant select, insert, update on public.opportunities to anon, authenticated;
