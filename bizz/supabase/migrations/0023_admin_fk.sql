-- 0023_admin_fk.sql — Deleting the account of an admin must not be blocked by what they changed.
-- The setting or keyword stays; only "changed by" is forgotten.
alter table public.app_settings drop constraint app_settings_updated_by_fkey;
alter table public.app_settings add constraint app_settings_updated_by_fkey foreign key (updated_by) references public.profiles(id) on delete set null;
alter table public.banned_keywords drop constraint banned_keywords_created_by_fkey;
alter table public.banned_keywords add constraint banned_keywords_created_by_fkey foreign key (created_by) references public.profiles(id) on delete set null;
create index if not exists app_settings_updated_by on public.app_settings (updated_by) where updated_by is not null;
create index if not exists banned_keywords_created_by on public.banned_keywords (created_by) where created_by is not null;
