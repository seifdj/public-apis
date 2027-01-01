#!/usr/bin/env bash
# Runs every migration against a throwaway local Postgres (with PostGIS) that
# mimics a hosted Supabase project (roles, `auth` schema, default grants), then
# executes smoke tests on privileges and RLS.
# Usage: npm run db:test   (needs a local `postgres` superuser reachable with `sudo -u postgres psql`)
set -euo pipefail
cd "$(dirname "$0")/.."
DB="bizz_migration_test"
PSQL=${PSQL:-"sudo -u postgres psql -v ON_ERROR_STOP=1 -q"}

if ! $PSQL -c "select 1" >/dev/null 2>&1; then
  echo "Postgres local injoignable. Lance-le (ex. : sudo service postgresql start) puis relance." >&2
  exit 1
fi
$PSQL -c "drop database if exists $DB" >/dev/null 2>&1
$PSQL -c "create database $DB" >/dev/null
P="$PSQL -d $DB"

# --- Supabase stub -----------------------------------------------------------
$P <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then create role supabase_auth_admin nologin; end if;
end $$;
create schema if not exists extensions;
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  phone text,
  email text,
  phone_confirmed_at timestamptz,
  raw_user_meta_data jsonb default '{}',
  created_at timestamptz default now(),
  last_sign_in_at timestamptz
);
create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, provider text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid
$$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
grant usage on schema extensions to public;
grant usage on schema auth to public;
grant usage on schema public to anon, authenticated, service_role;
-- Same defaults as a hosted Supabase project: everything created in `public` is granted to the API roles.
alter default privileges for role postgres in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;
grant select, insert, update on auth.users to supabase_auth_admin;
-- Minimal Storage stub (bucket registry + objects with RLS).
create schema if not exists storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text not null, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $f$
  select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1]
$f$;
grant usage on schema storage to authenticated, anon;
grant select, insert, update, delete on storage.objects to authenticated;
SQL

# --- Migrations, in order ----------------------------------------------------
for f in supabase/migrations/*.sql; do
  echo "→ $f"
  $P -f "$f" >/dev/null
done

# --- Smoke tests -------------------------------------------------------------
$P <<'SQL' >/dev/null
\set ON_ERROR_STOP on
-- Validation before going online (0025) is switched off for the tests written before it, and on again for its own.
update public.app_settings set value = 'false' where key = 'moderation.review_required';
create function public.test_expect_error(stmt text, pattern text) returns void language plpgsql as $f$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm not ilike '%' || pattern || '%' then
      raise exception 'expected error like "%" for [%], got: %', pattern, stmt, sqlerrm;
    end if;
    return;
  end;
  raise exception 'expected an error like "%" for [%], but it succeeded', pattern, stmt;
end $f$;
grant execute on function public.test_expect_error(text, text) to anon, authenticated;

-- 0. Privilege audit: anon has nothing; authenticated can only run an allowlist of functions.
do $$ declare leaked text; begin
  select string_agg(table_name || ':' || privilege_type, ', ') into leaked
    from information_schema.role_table_grants where table_schema in ('public', 'private') and grantee in ('anon', 'PUBLIC');
  assert leaked is null, 'anon/PUBLIC table grants: ' || leaked;
  select string_agg(table_name || '.' || column_name, ', ') into leaked
    from information_schema.column_privileges where table_schema in ('public', 'private') and grantee in ('anon', 'PUBLIC');
  assert leaked is null, 'anon/PUBLIC column grants: ' || leaked;
  select string_agg(n.nspname || '.' || p.proname, ', ') into leaked
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.proname <> 'test_expect_error' and has_function_privilege('anon', p.oid, 'EXECUTE');
  assert leaked is null, 'functions executable by anon: ' || leaked;
  select string_agg(n.nspname || '.' || p.proname, ', ' order by 1) into leaked
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and has_function_privilege('authenticated', p.oid, 'EXECUTE')
     and (n.nspname || '.' || p.proname) not in (
       'public.test_expect_error',
       'public.set_active_mode', 'public.search_cities', 'public.get_my_profile',
       'public.is_username_available', 'public.complete_profile', 'public.open_shop', 'public.is_shop_slug_available', 'public.rename_shop',
       'public.request_account_deletion', 'public.cancel_account_deletion', 'public.export_my_data',
       'public.get_post_allowance', 'public.create_post', 'public.update_post', 'public.delete_post', 'public.renew_post', 'public.shop_past_posts',
       'public.block_user', 'public.unblock_user', 'public.my_blocked_users', 'public.report_target',
       'public.record_views', 'public.feed', 'public.drops_today',
       'private.feed_weight', 'private.my_feed_taste', 'private.my_feed_shops', 'private.my_seen_posts', 'private.feed_candidates',
       'public.search_posts', 'public.search_suggest', 'public.find_shops', 'private.search_origin', 'private.post_search_doc',
       'public.search_corrected', 'private.search_tsquery',
       'public.log_search', 'public.admin_search_stats',
       'public.search_category_counts', 'public.search_trends',
       'public.seller_dashboard', 'public.post_stats',
       'public.showcase_allowance',
       'public.moderate', 'public.revert_moderation', 'public.appeal_action', 'public.decide_appeal',
       'public.moderation_queue', 'public.moderation_history', 'private.is_reported_media',
       'public.top_shops', 'public.home_featured',
       'public.admin_overview', 'public.admin_team', 'public.admin_find_users', 'public.admin_set_moderator', 'public.admin_remove_moderator',
       'public.admin_settings', 'public.admin_update_setting', 'public.admin_categories', 'public.admin_save_category',
       'public.admin_keywords', 'public.admin_add_keyword', 'public.admin_remove_keyword',
       'public.review_post', 'public.moderation_review_queue',
       'public.review_status', 'public.save_review', 'public.delete_review', 'public.shop_reviews', 'public.reply_to_review', 'public.apply_referral', 'public.my_referral', 'public.video_settings', 'public.nearest_city',
       'public.start_conversation', 'public.send_message', 'public.mark_conversation_read', 'public.my_conversations',
       'public.unread_counts', 'public.register_device_token', 'private.is_conversation_participant',
       'private.is_admin', 'private.is_moderator', 'private.mod_covers', 'private.is_blocked_between', 'private.shop_open_now',
       'private.paris_today', 'private.immutable_unaccent', 'private.post_search_vector', 'private.clean_offer_types',
       'public.set_shop_link', 'public.open_shop_link', 'public.report_shop_link', 'public.moderation_link_queue', 'public.review_shop_link',
       'public.save_shop_style', 'public.admin_grant_plus', 'public.admin_end_plus',
       'public.sponsored_shop', 'public.record_sponsor_event', 'public.my_sponsorship',
       'public.admin_shop_sponsorship', 'public.admin_grant_sponsorship', 'public.admin_end_sponsorship',
       'public.admin_users', 'public.admin_user_counts', 'public.admin_user_detail', 'public.admin_give_credits', 'public.admin_message_user',
       'public.admin_sanction', 'public.admin_unsuspend', 'public.admin_add_note', 'public.admin_audience_count', 'public.admin_announce',
       'public.admin_announcements', 'public.admin_end_banner', 'public.current_announcement', 'public.dismiss_announcement');
  assert leaked is null, 'unexpected functions executable by authenticated: ' || leaked;
  select string_agg(n.nspname || '.' || p.proname, ', ') into leaked
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.proname <> 'test_expect_error'
     and (p.proconfig is null or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'));
  assert leaked is null, 'functions without pinned search_path: ' || leaked;
  select string_agg(c.relname, ', ') into leaked
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'private') and c.relkind = 'r' and not c.relrowsecurity;
  assert leaked is null, 'tables without RLS: ' || leaked;
end $$;

-- 1. Signup as the auth server does it (non-superuser): the trigger creates the profile.
set role supabase_auth_admin;
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-000000000001', '+33600000001', now());
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-000000000002', '+33600000002');
reset role;
do $$ begin
  assert (select count(*) from public.profiles) = 2, 'profiles not auto-created';
  assert (select phone_verified from public.profiles where id = '00000000-0000-0000-0000-000000000001'), 'phone_verified should be true';
  assert not (select phone_verified from public.profiles where id = '00000000-0000-0000-0000-000000000002'), 'phone_verified should be false';
end $$;

-- 2. Phone confirmation later flips the flag.
set role supabase_auth_admin;
update auth.users set phone_confirmed_at = now() where id = '00000000-0000-0000-0000-000000000002';
reset role;
do $$ begin
  assert (select phone_verified from public.profiles where id = '00000000-0000-0000-0000-000000000002'), 'phone_verified not synced';
end $$;

-- 3. Claims hook, called as the auth server.
update public.profiles set is_moderator = true, moderation_scope = 'department', moderation_zone = '69' where id = '00000000-0000-0000-0000-000000000001';
set role supabase_auth_admin;
do $$ declare out jsonb; begin
  out := public.auth_hook_add_claims('{"user_id":"00000000-0000-0000-0000-000000000001","claims":{"sub":"00000000-0000-0000-0000-000000000001","app_metadata":{}}}');
  assert out->'claims'->'app_metadata'->>'is_moderator' = 'true', 'hook: is_moderator missing';
  assert out->'claims'->'app_metadata'->>'mod_zone' = '69', 'hook: mod_zone missing';
  assert out->'claims'->'app_metadata'->>'phone_verified' = 'true', 'hook: phone_verified missing';
end $$;
reset role;

insert into public.cities (id, insee_code, name, slug, department, postal_codes, population, location)
values (69123, '69123', 'Lyon', 'lyon', '69', '{69001,69002}', 516000, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8357, 45.7640), 4326)::extensions.geography),
       (75056, '75056', 'Paris', 'paris', '75', '{75001}', 2100000, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3522, 48.8566), 4326)::extensions.geography)
on conflict (id) do update set postal_codes = excluded.postal_codes, population = excluded.population, location = excluded.location;

-- 4. anon (publishable key, no session): nothing at all.
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select public.test_expect_error($q$select 1 from public.public_profiles$q$, 'permission denied');
select public.test_expect_error($q$select id from public.profiles$q$, 'permission denied');
select public.test_expect_error($q$select 1 from public.cities$q$, 'permission denied');
select public.test_expect_error($q$select 1 from public.app_settings$q$, 'permission denied');
select public.test_expect_error($q$update public.public_profiles set display_name = 'x'$q$, 'permission denied');
select public.test_expect_error($q$delete from public.public_profiles$q$, 'permission denied');
select public.test_expect_error($q$select public.set_active_mode('client')$q$, 'permission denied');
select public.test_expect_error($q$select * from public.get_my_profile()$q$, 'permission denied');
select public.test_expect_error($q$select * from public.search_cities('lyon')$q$, 'permission denied');
reset role;

-- 5. Signed-in client.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{"role":"client","is_moderator":false,"is_admin":false}}', false);
do $$ begin
  assert (select count(*) from public.public_profiles) = 2, 'public_profiles should list everyone';
  assert (select count(*) from (select id, username, display_name from public.profiles) t) = 2, 'public columns of all profiles readable';
  assert (select phone_verified from public.get_my_profile()), 'get_my_profile returns own private columns';
  assert (select count(*) from public.get_my_profile()) = 1, 'get_my_profile returns exactly one row';
  assert (select count(*) from public.cities) = 48, 'cities readable (3 communes + 45 arrondissements)';
  assert (select count(*) from public.categories) >= 10, 'categories readable';
  assert (select count(*) from public.categories where is_active and parent_id is null) = 25, 'categories of 0049 and 0053';
  assert not exists (select 1 from public.categories where is_active and icon not in ('cupcake', 'pot', 'burger', 'cutlery', 'nail-polish', 'hair-dryer', 'stones', 'sneaker', 'ring', 'yarn', 'plant', 'headphones', 'book', 'baby-bottle', 'paw', 'spray', 'drill', 'truck', 'board', 'camera', 'balloons', 'car', 'ball', 'key', 'box')), 'every category icon is drawn in src/ui/categoryIcons.tsx';
  assert (select count(*) from public.app_settings where key like 'pricing.%') = 5, 'pricing settings readable';
  assert (select count(*) from public.app_settings where key like 'moderation.%') = 0, 'moderation settings hidden';
  assert (select count(*) from public.banned_keywords) = 0, 'banned keywords must be hidden from clients';
end $$;
-- private columns of others are unreachable
select public.test_expect_error($q$select * from public.profiles$q$, 'permission denied');
select public.test_expect_error($q$select is_admin, suspended_until from public.profiles$q$, 'permission denied');
select public.test_expect_error($q$select location from public.profiles$q$, 'permission denied');
-- own edits: allowed columns only
update public.profiles set display_name = 'Seif' where id = auth.uid();
select public.test_expect_error($q$update public.profiles set is_admin = true where id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$update public.profiles set role = 'seller' where id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$update public.profiles set phone_verified = true where id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$update public.public_profiles set display_name = 'x'$q$, 'permission denied');
select public.test_expect_error($q$delete from public.profiles$q$, 'permission denied');
select public.test_expect_error($q$insert into public.profiles (id, username, display_name) values (gen_random_uuid(), 'hack_user', 'x')$q$, 'permission denied');
-- someone else's row: RLS filters it out, 0 row updated
update public.profiles set display_name = 'Pwned' where id = '00000000-0000-0000-0000-000000000001';
-- reference data is read-only for non-admins
select public.test_expect_error($q$insert into public.categories (slug, label, icon) values ('x', 'x', 'x')$q$, 'row-level security');
select public.test_expect_error($q$insert into public.app_settings (key, value) values ('quota.hack', '1')$q$, 'row-level security');
update public.app_settings set value = '99' where key = 'quota.free_daily';
select public.test_expect_error($q$select public.set_active_mode('seller')$q$, 'NOT_A_SELLER');
do $$ begin
  assert (select count(*) from public.search_cities('lyo')) = 10, 'search_cities(lyo): the commune and its 9 arrondissements';
  assert (select name from public.search_cities('75001') limit 1) = 'Paris', 'search_cities by postal code';
end $$;
select public.block_user('00000000-0000-0000-0000-000000000001');
select public.test_expect_error($q$insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), '00000000-0000-0000-0000-000000000003')$q$, 'permission denied');
select public.test_expect_error($q$select public.block_user(auth.uid())$q$, 'CANNOT_BLOCK_SELF');
do $$ begin
  assert private.is_blocked_between('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002'), 'is_blocked_between';
end $$;
reset role;
do $$ begin
  assert (select display_name from public.profiles where id = '00000000-0000-0000-0000-000000000001') <> 'Pwned', 'RLS must block updates of other profiles';
  assert (select display_name from public.profiles where id = '00000000-0000-0000-0000-000000000002') = 'Seif', 'own display_name updated';
  assert (select value from public.app_settings where key = 'quota.free_daily') = '1'::jsonb, 'client must not change settings';
end $$;

-- 6. Defense in depth: even with a stray column grant, the trigger refuses protected columns.
grant update (is_admin) on public.profiles to authenticated;
set role authenticated;
select public.test_expect_error($q$update public.profiles set is_admin = true where id = auth.uid()$q$, 'PROTECTED_COLUMN');
reset role;
revoke update (is_admin) on public.profiles from authenticated;

-- 7. Server-side paths may change protected columns; a seller can then switch mode.
update public.profiles set role = 'seller' where id = '00000000-0000-0000-0000-000000000002';
insert into public.shops (owner_id, slug, name, city_id, location)
values ('00000000-0000-0000-0000-000000000002', 'legacy_shop', 'Legacy shop', 69123, (select location from public.cities where id = 69123));
set role authenticated;
select public.set_active_mode('seller');
do $$ begin
  assert (select active_mode from public.get_my_profile()) = 'seller', 'seller mode not applied';
end $$;
select public.set_active_mode('client');
reset role;

-- 8. Moderator of department 69.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"client","is_moderator":true,"is_admin":false,"mod_scope":"department","mod_zone":"69"}}', false);
do $$ begin
  assert private.mod_covers('69', 69123), 'mod covers own department';
  assert not private.mod_covers('75', 75056), 'mod must not cover other department';
  assert (select count(*) from public.banned_keywords) > 0, 'moderator reads banned keywords';
end $$;
select public.test_expect_error($q$insert into public.banned_keywords (term, severity) values ('x', 'block')$q$, 'row-level security');
reset role;

-- 9. Admin edits settings and categories through the API.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_moderator":true,"is_admin":true,"mod_scope":"all"}}', false);
update public.app_settings set value = '2' where key = 'quota.free_daily';
insert into public.categories (slug, label, icon, sort_order) values ('test-cat', 'Test', 'package', 50);
insert into public.banned_keywords (term, severity) values ('test-term', 'flag');
do $$ begin
  assert (select count(*) from public.app_settings where key like 'moderation.%') = 2, 'admin reads every setting';
  assert private.mod_covers('75', 75056), 'admin covers every zone';
end $$;
reset role;
do $$ begin
  assert (select value from public.app_settings where key = 'quota.free_daily') = '2'::jsonb, 'admin setting update';
end $$;

-- 10. Step 2: sign-up completion, shop opening, account deletion.
set role supabase_auth_admin;
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-000000000003', '+33600000003', now());
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-000000000004', '+33600000004', now());
reset role;
update public.app_settings set value = '1' where key = 'quota.founder_limit';
delete from public.shops where slug = 'legacy_shop';
update public.profiles set role = 'client', active_mode = 'client' where id = '00000000-0000-0000-0000-000000000002';

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert public.is_username_available('sweetcakes'), 'free username';
  assert public.is_username_available('  SweetCakes '), 'username is normalized';
  assert not public.is_username_available('ab'), 'too short';
  assert not public.is_username_available('sweet cakes'), 'spaces refused';
  assert not public.is_username_available('admin'), 'reserved';
  assert not public.is_username_available('user_abc'), 'provisional prefix reserved';
end $$;
select public.test_expect_error($q$select public.open_shop('Sweet Cakes')$q$, 'PROFILE_INCOMPLETE');
select public.test_expect_error($q$select public.complete_profile('ad', 'Sarah', 69123)$q$, 'INVALID_USERNAME');
select public.test_expect_error($q$select public.complete_profile('sweetcakes', '', 69123)$q$, 'INVALID_DISPLAY_NAME');
select public.test_expect_error($q$select public.complete_profile('sweetcakes', 'Sarah', 1)$q$, 'INVALID_CITY');
select public.complete_profile(' SweetCakes', ' Sarah ', 69123);
do $$ declare p public.profiles; begin
  select * into p from public.get_my_profile();
  assert p.username = 'sweetcakes' and p.display_name = 'Sarah' and p.city_id = 69123, 'profile completed';
  assert p.terms_accepted_at is not null, 'terms accepted';
  assert p.role = 'client', 'still a client';
  assert public.is_username_available('sweetcakes'), 'own username stays available to its owner';
end $$;
select public.test_expect_error($q$select public.open_shop('S')$q$, 'INVALID_SHOP_NAME');
select public.test_expect_error($q$select public.open_shop('Sweet Cakes Lyon')$q$, 'INVALID_OFFER_TYPES');
select public.test_expect_error($q$select public.open_shop('Sweet Cakes Lyon', p_offer_types => '{}')$q$, 'INVALID_OFFER_TYPES');
select public.open_shop('Sweet Cakes Lyon', 'Layer cakes sur commande', null, '@sweetcakes', null, ' sweet.cakes ', '06 12 34 56 78', array['creation', 'service', 'creation']::public.post_type[]);
do $$ begin
  assert (select offer_types from public.shops where owner_id = auth.uid()) = array['service', 'creation']::public.post_type[], 'types cleaned: once each, in a fixed order';
end $$;
select public.test_expect_error($q$select public.open_shop('Encore')$q$, 'SHOP_EXISTS');
do $$ declare p public.profiles; s public.shops; begin
  select * into p from public.get_my_profile();
  assert p.role = 'seller' and p.active_mode = 'seller', 'account became a seller';
  select * into s from public.shops where owner_id = auth.uid();
  assert s.slug = 'sweetcakes' and s.city_id = 69123, 'shop slug and city';
  assert s.instagram = 'sweetcakes' and s.tiktok = 'sweet.cakes' and s.whatsapp = '0612345678', 'handles cleaned';
  assert s.is_founder and s.founder_rank = 1, 'first shop is founder #1';
  assert extensions.ST_Distance(s.location, (select location from public.cities where id = 69123)) = 0, 'shop location = city location';
end $$;
update public.shops set bio = 'Nouvelle bio', city_id = 75056 where owner_id = auth.uid();
select public.test_expect_error($q$update public.shops set status = 'hidden' where owner_id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$update public.shops set is_founder = false where owner_id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$insert into public.shops (owner_id, slug, name, city_id, location) select auth.uid(), 'x', 'xx', 69123, location from public.cities limit 1$q$, 'permission denied');
do $$ begin
  assert (select extensions.ST_Distance(location, (select location from public.cities where id = 75056)) from public.shops where owner_id = auth.uid()) = 0, 'location follows city change';
end $$;
select public.set_active_mode('client');
select public.set_active_mode('seller');

-- second user: username clash, sees the shop, cannot edit it, founder badge exhausted
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert not public.is_username_available('SweetCakes'), 'taken username (case-insensitive)';
  assert (select count(*) from public.shops) = 1, 'active shop visible to others';
end $$;
select public.test_expect_error($q$select public.complete_profile('sweetcakes', 'Karim', 75056)$q$, 'USERNAME_TAKEN');
select public.complete_profile('drip_vintage', 'Karim', 75056);
update public.shops set name = 'Pwned';
select public.open_shop('Drip Vintage', p_offer_types => array['object']::public.post_type[]);
do $$ begin
  assert (select not is_founder and founder_rank is null from public.shops where owner_id = auth.uid()), 'founder limit reached';
  assert (select name from public.shops where slug = 'sweetcakes') = 'Sweet Cakes Lyon', 'cannot edit another shop';
end $$;
-- storage: own folder only
insert into storage.objects (bucket_id, name, owner) values ('avatars', '00000000-0000-0000-0000-000000000004/avatar.jpg', auth.uid());
select public.test_expect_error($q$insert into storage.objects (bucket_id, name) values ('avatars', '00000000-0000-0000-0000-000000000003/avatar.jpg')$q$, 'row-level security');

-- account deletion hides profile and shop, and is reversible
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
select public.request_account_deletion();
do $$ begin
  assert (select deleted_at is not null and active_mode = 'client' from public.get_my_profile()), 'deletion requested';
end $$;
select public.test_expect_error($q$select public.set_active_mode('seller')$q$, 'NOT_A_SELLER');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.shops where slug = 'sweetcakes') = 0, 'deleted shop hidden';
  assert (select count(*) from public.public_profiles where username = 'sweetcakes') = 0, 'deleted profile hidden';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
select public.cancel_account_deletion();
do $$ begin
  assert (select deleted_at is null from public.get_my_profile()), 'deletion cancelled';
  assert (select count(*) from public.shops where owner_id = auth.uid() and deleted_at is null) = 1, 'shop restored';
end $$;
reset role;

-- 11. Step 3: publishing, quota, credits, banned keywords, statuses, visibility.
-- user 3 = seller "sweetcakes" (phone verified), user 4 = seller "drip_vintage", user 2 = client.
create function public.test_post_payload(p_title text, p_paths text[], p_extra jsonb default '{}') returns jsonb language sql as $f$
  select jsonb_build_object('type', 'creation', 'title', p_title, 'description', 'Sur commande, retrait sur place.',
           'hashtags', jsonb_build_array('#Layer Cake', 'ANNIV', 'anniv'), 'price_mode', 'fixed', 'price_cents', 3500,
           'category_id', (select id from public.categories where slug = 'food'), 'city_id', 69123,
           'media', (select jsonb_agg(jsonb_build_object('kind', 'image', 'storage_path', x, 'width', 1200, 'height', 1500)) from unnest(p_paths) x)) || p_extra
$f$;
grant execute on function public.test_post_payload(text, text[], jsonb) to authenticated;
create table public.test_ids (k text primary key, v uuid);
grant all on public.test_ids to authenticated;
insert into storage.buckets (id, name, public) values ('post-media', 'post-media', true) on conflict do nothing;
update public.app_settings set value = '1' where key = 'quota.free_daily';

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
insert into storage.objects (bucket_id, name, owner) values
  ('post-media', '00000000-0000-0000-0000-000000000003/a.jpg', auth.uid()),
  ('post-media', '00000000-0000-0000-0000-000000000003/b.jpg', auth.uid()),
  ('post-media', '00000000-0000-0000-0000-000000000003/c.jpg', auth.uid());
select public.test_expect_error($q$insert into storage.objects (bucket_id, name) values ('post-media', '00000000-0000-0000-0000-000000000004/x.jpg')$q$, 'row-level security');
do $$ declare a record; begin
  select * into a from public.get_post_allowance();
  assert a.free_daily = 1 and a.used_today = 0 and a.credits = 0 and a.can_post, 'fresh allowance';
  assert a.next_reset > now() and a.next_reset <= now() + interval '25 hours', 'next reset is the coming Paris midnight';
end $$;

-- invalid content never consumes quota
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Ab', array['00000000-0000-0000-0000-000000000003/a.jpg']))$q$, 'INVALID_TITLE');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Layer cake', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"price_cents": null}'))$q$, 'INVALID_PRICE');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Layer cake', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"category_id": 9999}'))$q$, 'INVALID_CATEGORY');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Layer cake', array['00000000-0000-0000-0000-000000000003/missing.jpg']))$q$, 'INVALID_MEDIA');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Layer cake', array['00000000-0000-0000-0000-000000000004/x.jpg']))$q$, 'INVALID_MEDIA');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Layer cake', array[]::text[]) || '{"media": []}')$q$, 'INVALID_MEDIA');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Puffs goût fraise', array['00000000-0000-0000-0000-000000000003/a.jpg']))$q$, 'FORBIDDEN_CONTENT');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Vente d ARMES de collection', array['00000000-0000-0000-0000-000000000003/a.jpg']))$q$, 'FORBIDDEN_CONTENT');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Bonbons', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"description": "avec des médicaments"}'))$q$, 'FORBIDDEN_CONTENT');
do $$ begin
  assert (select used_today from public.get_post_allowance()) = 0, 'rejected posts must not consume quota';
end $$;

-- first post of the day: free. Whole words only: "parmesan" and "charme" contain "arme" but pass.
insert into public.test_ids select 'p1', public.create_post(public.test_post_payload('Plateau parmesan plein de charme',
  array['00000000-0000-0000-0000-000000000003/a.jpg', '00000000-0000-0000-0000-000000000003/b.jpg', '00000000-0000-0000-0000-000000000003/c.jpg']));
do $$ declare p public.posts; a record; begin
  select * into p from public.posts where id = (select v from public.test_ids where k = 'p1');
  assert p.status = 'available' and p.visibility = 'visible' and p.price_cents = 3500, 'post created';
  assert p.hashtags = array['layercake', 'anniv'], 'hashtags sanitized and deduplicated: ' || p.hashtags::text;
  assert p.expires_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour', 'expires in 7 days';
  assert extensions.ST_Distance(p.location, (select location from public.cities where id = 69123)) = 0, 'post location = city';
  assert p.search_vector @@ to_tsquery('french', 'parmesan'), 'search vector filled';
  assert (select count(*) from public.post_media where post_id = p.id) = 3, 'three photos';
  assert (select array_agg(position order by position) from public.post_media where post_id = p.id) = array[0, 1, 2]::smallint[], 'photo order kept';
  assert (select posts_count from public.shops where owner_id = auth.uid()) = 1, 'shop posts_count';
  select * into a from public.get_post_allowance();
  assert a.used_today = 1 and not a.can_post, 'free post consumed';
end $$;

-- second post the same day: refused
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Number cake 20 parts', array['00000000-0000-0000-0000-000000000003/a.jpg']))$q$, 'QUOTA_EXCEEDED');

-- editing and changing the status never consume quota
select public.update_post((select v from public.test_ids where k = 'p1'),
  public.test_post_payload('Layer cake perso 8 parts', array['00000000-0000-0000-0000-000000000003/b.jpg'], '{"price_mode": "on_quote", "price_cents": null, "city_id": 75056}'));
update public.posts set status = 'reserved' where id = (select v from public.test_ids where k = 'p1');
do $$ declare p public.posts; begin
  select * into p from public.posts where id = (select v from public.test_ids where k = 'p1');
  assert p.title = 'Layer cake perso 8 parts' and p.price_mode = 'on_quote' and p.price_cents is null, 'post edited';
  assert p.city_id = 75056 and extensions.ST_Distance(p.location, (select location from public.cities where id = 75056)) = 0, 'city and location edited';
  assert p.status = 'reserved', 'status changed by the seller';
  assert (select count(*) from public.post_media where post_id = p.id) = 1, 'media replaced';
  assert (select used_today from public.get_post_allowance()) = 1, 'editing is free';
end $$;
select public.test_expect_error($q$select public.update_post((select v from public.test_ids where k = 'p1'), public.test_post_payload('Puff pas chère', array['00000000-0000-0000-0000-000000000003/b.jpg']))$q$, 'FORBIDDEN_CONTENT');
select public.test_expect_error($q$update public.posts set status = 'expired' where id = (select v from public.test_ids where k = 'p1')$q$, 'INVALID_STATUS');
select public.test_expect_error($q$update public.posts set title = 'x' where author_id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$update public.posts set visibility = 'visible', bumped_at = now() where author_id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$insert into public.posts (shop_id, author_id, type, title, category_id, city_id, location, expires_at) select s.id, auth.uid(), 'object', 'direct insert', 1, 69123, s.location, now() from public.shops s where s.owner_id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$update public.daily_post_usage set count = 0$q$, 'permission denied');
select public.test_expect_error($q$insert into public.post_credits (user_id, source, amount, remaining, expires_at) values (auth.uid(), 'admin', 99, 99, now() + interval '1 day')$q$, 'permission denied');
reset role;

-- credits: the one closest to expiry goes first; expired credits are ignored
insert into public.post_credits (user_id, source, amount, remaining, expires_at, note) values
  ('00000000-0000-0000-0000-000000000003', 'admin', 5, 5, now() - interval '1 day', 'expired'),
  ('00000000-0000-0000-0000-000000000003', 'admin', 2, 2, now() + interval '20 days', 'late'),
  ('00000000-0000-0000-0000-000000000003', 'admin', 1, 1, now() + interval '3 days', 'soon');
set role authenticated;
do $$ declare a record; begin
  select * into a from public.get_post_allowance();
  assert a.credits = 3 and a.can_post, 'three usable credits (expired ones ignored)';
end $$;
insert into public.test_ids select 'p2', public.create_post(public.test_post_payload('Number cake 20 parts', array['00000000-0000-0000-0000-000000000003/a.jpg']));
reset role;
do $$ begin
  assert (select remaining from public.post_credits where note = 'soon') = 0, 'credit closest to expiry used first';
  assert (select remaining from public.post_credits where note = 'late') = 2, 'later credit untouched';
  assert (select remaining from public.post_credits where note = 'expired') = 5, 'expired credit untouched';
  assert (select count from public.daily_post_usage where user_id = '00000000-0000-0000-0000-000000000003') = 1, 'daily counter unchanged when a credit is used';
end $$;

-- « Remettre en ligne » (0055): only an expired publication, and it costs one publication like a new one
insert into public.post_credits (user_id, source, amount, remaining, expires_at, note) values
  ('00000000-0000-0000-0000-000000000003', 'admin', 1, 1, now() + interval '1 day', 'renew');
set role authenticated;
select public.test_expect_error($q$select public.renew_post((select v from public.test_ids where k = 'p1'))$q$, 'POST_NOT_EXPIRED');
select public.test_expect_error($q$select public.renew_post(gen_random_uuid())$q$, 'POST_NOT_FOUND');
reset role;
update public.posts set expires_at = now() - interval '1 hour' where id = (select v from public.test_ids where k = 'p1');
set role authenticated;
select public.test_expect_error($q$update public.posts set status = 'available' where id = (select v from public.test_ids where k = 'p1')$q$, 'POST_EXPIRED');
select public.renew_post((select v from public.test_ids where k = 'p1'));
do $$ declare p public.posts; begin
  select * into p from public.posts where id = (select v from public.test_ids where k = 'p1');
  assert p.status = 'available' and p.expires_at > now() + interval '1 day', 'expired post back online';
  assert p.bumped_at > now() - interval '1 minute' and p.published_at > now() - interval '1 minute', 'renewed post is back on top of the feed';
end $$;
select public.test_expect_error($q$select public.renew_post((select v from public.test_ids where k = 'p1'))$q$, 'POST_NOT_EXPIRED');
reset role;
do $$ begin
  assert (select remaining from public.post_credits where note = 'renew') = 0, 'renewing costs one publication';
  assert (select remaining from public.post_credits where note = 'late') = 2, 'and only one';
end $$;
-- without quota left, nothing changes
update public.posts set expires_at = now() - interval '1 hour' where id = (select v from public.test_ids where k = 'p1');
update public.post_credits set remaining = 0 where note = 'late';
set role authenticated;
select public.test_expect_error($q$select public.renew_post((select v from public.test_ids where k = 'p1'))$q$, 'QUOTA_EXCEEDED');
reset role;
update public.post_credits set remaining = 2 where note = 'late';
update public.posts set expires_at = now() + interval '30 days', status = 'reserved' where id = (select v from public.test_ids where k = 'p1');

-- "flag" keywords publish but queue a moderation job
set role authenticated;
insert into public.test_ids select 'p3', public.create_post(public.test_post_payload('Sac réplique de créateur', array['00000000-0000-0000-0000-000000000003/c.jpg']));
reset role;
do $$ begin
  assert (select count(*) from private.job_queue where kind = 'keyword_flag' and payload->>'term' = 'réplique') = 1, 'flag keyword queued for moderation';
  assert private.grant_post_credits('00000000-0000-0000-0000-000000000003', 3, 'admin', 'test') is not null, 'grant_post_credits';
  assert (select expires_at from public.post_credits where note = 'test') between now() + interval '29 days' and now() + interval '31 days', 'credits valid 30 days';
end $$;

-- a new Paris day resets the free publication
update public.daily_post_usage set day = day - 1 where user_id = '00000000-0000-0000-0000-000000000003';
set role authenticated;
do $$ declare a record; begin
  select * into a from public.get_post_allowance();
  assert a.used_today = 0 and a.can_post, 'counter back to zero on a new day';
end $$;

-- visibility for another signed-in user (user 2, client)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.posts) = 3, 'client sees the 3 visible posts (reserved included)';
  assert (select count(*) from public.post_media) = 3, 'and their photos';
  assert (select count(*) from public.daily_post_usage) = 0 and (select count(*) from public.post_credits) = 0, 'quota rows of others are private';
end $$;
update public.posts set status = 'sold';
select public.test_expect_error($q$select public.update_post((select v from public.test_ids where k = 'p1'), public.test_post_payload('Hack', array['00000000-0000-0000-0000-000000000003/a.jpg']))$q$, 'POST_NOT_FOUND');
select public.test_expect_error($q$select public.delete_post((select v from public.test_ids where k = 'p1'))$q$, 'POST_NOT_FOUND');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Annonce client', array['00000000-0000-0000-0000-000000000003/a.jpg']))$q$, 'NO_SHOP');
select public.block_user('00000000-0000-0000-0000-000000000003');
do $$ begin
  assert (select count(*) from public.posts) = 0, 'posts of a blocked seller disappear';
end $$;
delete from public.blocks where blocker_id = auth.uid();
reset role;
do $$ begin
  assert (select count(*) from public.posts where status = 'sold') = 0, 'a client cannot change the status of someone else''s post';
end $$;

-- hidden by moderation / expired / deleted / suspended shop: gone for others, still there for the author
update public.posts set visibility = 'hidden_by_moderation' where id = (select v from public.test_ids where k = 'p2');
update public.posts set expires_at = now() - interval '1 minute' where id = (select v from public.test_ids where k = 'p3');
set role authenticated;
do $$ begin
  assert (select count(*) from public.posts) = 1, 'hidden and expired posts are invisible to others';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.posts) = 3, 'the author still sees all their posts';
  assert (select posts_count from public.shops where owner_id = auth.uid()) = 2, 'posts_count ignores hidden posts';
end $$;
select public.test_expect_error($q$update public.posts set status = 'reserved' where id = (select v from public.test_ids where k = 'p3')$q$, 'POST_EXPIRED');
select public.delete_post((select v from public.test_ids where k = 'p1'));
do $$ begin
  assert (select count(*) from public.posts) = 2, 'deleted post gone for the author too';
  assert (select posts_count from public.shops where owner_id = auth.uid()) = 1, 'posts_count after delete';
end $$;
reset role;
update public.shops set status = 'suspended' where slug = 'sweetcakes';
update public.posts set expires_at = now() + interval '10 days', visibility = 'visible' where author_id = '00000000-0000-0000-0000-000000000003' and deleted_at is null;
set role authenticated;
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Encore un gâteau', array['00000000-0000-0000-0000-000000000003/a.jpg']))$q$, 'SHOP_SUSPENDED');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.posts) = 0, 'posts of a suspended shop are hidden';
end $$;
reset role;
update public.shops set status = 'active' where slug = 'sweetcakes';

-- phone not verified: cannot publish
update public.profiles set phone_verified = false where id = '00000000-0000-0000-0000-000000000004';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
insert into storage.objects (bucket_id, name, owner) values ('post-media', '00000000-0000-0000-0000-000000000004/a.jpg', auth.uid());
-- 0052: only while SMS are switched on (features.sms)
reset role;
update public.app_settings set value = 'true' where key = 'features.sms';
set role authenticated;
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Veste vintage', array['00000000-0000-0000-0000-000000000004/a.jpg']))$q$, 'PHONE_NOT_VERIFIED');
reset role;
update public.app_settings set value = 'false' where key = 'features.sms';
set role authenticated;
do $$ declare v_id uuid; begin
  v_id := public.create_post(public.test_post_payload('Veste vintage', array['00000000-0000-0000-0000-000000000004/a.jpg']));
  assert v_id is not null, 'without SMS, a seller with no verified phone can publish';
end $$;
-- 0054: sub-categories and « pour qui »
reset role;
delete from public.posts where author_id = '00000000-0000-0000-0000-000000000004';
delete from public.daily_post_usage where user_id = '00000000-0000-0000-0000-000000000004';
do $$ begin
  assert (select count(*) from public.categories c join public.categories p on p.id = c.parent_id where p.slug = 'fashion') >= 8, 'fashion has sub-categories';
  assert not exists (select 1 from public.categories c join public.categories p on p.id = c.parent_id where p.slug = 'other'), '« Autre » has none';
  assert not exists (select 1 from public.categories c join public.categories p on p.id = c.parent_id where p.parent_id is not null), 'two levels only';
  assert (select audience from public.categories where slug = 'fashion') and not (select audience from public.categories where slug = 'food'), 'audience on fashion only (and jewelry)';
end $$;
create function public.test_cat(p_slug text) returns smallint language sql stable as $f$ select id from public.categories where slug = p_slug $f$;
grant execute on function public.test_cat(text) to authenticated;
set role authenticated;
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Air Force 1', array['00000000-0000-0000-0000-000000000004/a.jpg'],
  jsonb_build_object('category_id', public.test_cat('fashion-sneakers'))))$q$, 'INVALID_CATEGORY');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Air Force 1', array['00000000-0000-0000-0000-000000000004/a.jpg'],
  jsonb_build_object('category_id', public.test_cat('fashion'), 'subcategory_id', public.test_cat('hair-braids'))))$q$, 'INVALID_SUBCATEGORY');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Layer cake', array['00000000-0000-0000-0000-000000000004/a.jpg'],
  '{"audience": "women"}'))$q$, 'INVALID_POST_AUDIENCE');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Air Force 1', array['00000000-0000-0000-0000-000000000004/a.jpg'],
  jsonb_build_object('category_id', public.test_cat('fashion'), 'audience', 'kids')))$q$, 'INVALID_POST_AUDIENCE');
do $$ declare v_id uuid; v public.posts; begin
  v_id := public.create_post(public.test_post_payload('Air Force 1 blanches', array['00000000-0000-0000-0000-000000000004/a.jpg'],
            jsonb_build_object('category_id', public.test_cat('fashion'), 'subcategory_id', public.test_cat('fashion-sneakers'), 'audience', 'men')));
  select * into v from public.posts where id = v_id;
  assert v.subcategory_id = public.test_cat('fashion-sneakers') and v.audience = 'men', 'sub-category and audience saved';
  -- an older app that does not send them keeps them
  perform public.update_post(v_id, public.test_post_payload('Air Force 1 blanches T43', array['00000000-0000-0000-0000-000000000004/a.jpg'],
            jsonb_build_object('category_id', public.test_cat('fashion'))));
  select * into v from public.posts where id = v_id;
  assert v.subcategory_id = public.test_cat('fashion-sneakers') and v.audience = 'men', 'kept when not sent';
  -- explicitly cleared
  perform public.update_post(v_id, public.test_post_payload('Air Force 1 blanches T43', array['00000000-0000-0000-0000-000000000004/a.jpg'],
            jsonb_build_object('category_id', public.test_cat('fashion'), 'subcategory_id', null, 'audience', null)));
  select * into v from public.posts where id = v_id;
  assert v.subcategory_id is null and v.audience is null, 'cleared when sent empty';
  perform public.update_post(v_id, public.test_post_payload('Air Force 1 blanches T43', array['00000000-0000-0000-0000-000000000004/a.jpg'],
            jsonb_build_object('category_id', public.test_cat('fashion'), 'subcategory_id', public.test_cat('fashion-sneakers'), 'audience', 'unisex')));
  -- a new category drops them when the app does not send them
  perform public.update_post(v_id, public.test_post_payload('Air Force 1 blanches T43', array['00000000-0000-0000-0000-000000000004/a.jpg'],
            jsonb_build_object('category_id', public.test_cat('sport'))));
  select * into v from public.posts where id = v_id;
  assert v.subcategory_id is null and v.audience is null, 'dropped with a new category';
  perform public.update_post(v_id, public.test_post_payload('Air Force 1 blanches T43', array['00000000-0000-0000-0000-000000000004/a.jpg'],
            jsonb_build_object('category_id', public.test_cat('fashion'), 'subcategory_id', public.test_cat('fashion-sneakers'), 'audience', 'unisex')));
  insert into public.test_ids values ('sneakers', v_id);
end $$;
reset role;
update public.posts set visibility = 'visible', status = 'available', expires_at = now() + interval '7 days' where id = (select v from public.test_ids where k = 'sneakers');
set role authenticated;
do $$ declare v_id uuid := (select v from public.test_ids where k = 'sneakers'); begin
  assert exists (select 1 from public.search_posts(p_subcategory_id => public.test_cat('fashion-sneakers')) r where r.id = v_id), 'sub-category filter';
  assert not exists (select 1 from public.search_posts(p_subcategory_id => public.test_cat('fashion-tracksuits')) r where r.id = v_id), 'other sub-category';
  assert exists (select 1 from public.search_posts(p_audience => 'women') r where r.id = v_id), 'unisex shows for women';
  assert exists (select 1 from public.search_posts(p_query => 'basket') r where r.id = v_id), 'found by its sub-category name';
end $$;
reset role;
update public.posts set audience = 'men' where id = (select v from public.test_ids where k = 'sneakers');
set role authenticated;
do $$ begin
  assert not exists (select 1 from public.search_posts(p_audience => 'women') r where r.id = (select v from public.test_ids where k = 'sneakers')), 'men only: not for women';
end $$;
reset role;
delete from public.test_ids where k = 'sneakers';
drop function public.test_cat(text);
delete from public.posts where author_id = '00000000-0000-0000-0000-000000000004';

-- 12. Step 4: follows, likes, saves, feed, drops, views, reports, blocking.
-- user 2 = client (Lyon), user 3 = seller sweetcakes (posts p2, p3 in Lyon... p2 was moved? no: p2, p3 are in Lyon), user 4 = seller drip_vintage (Paris).
delete from public.blocks;
update public.profiles set city_id = 69123, terms_accepted_at = now() where id = '00000000-0000-0000-0000-000000000002';
update public.posts set status = 'available', visibility = 'visible', expires_at = now() + interval '30 days', bumped_at = now() - interval '2 hours'
 where author_id = '00000000-0000-0000-0000-000000000003' and deleted_at is null;
insert into public.posts (id, shop_id, author_id, type, title, category_id, city_id, location, price_cents, expires_at, bumped_at, published_at)
select md5('t4-' || g)::uuid, s.id, s.owner_id, 'object', 'Veste vintage ' || g, (select id from public.categories where slug = 'fashion'), 75056, s.location, 4500,
       now() + interval '30 days', now() - make_interval(hours => g), now() - make_interval(hours => g)
  from public.shops s, generate_series(1, 4) g where s.slug = 'drip_vintage';
update public.posts set status = 'sold' where id = md5('t4-4')::uuid;
insert into public.test_ids select 'shop3', id from public.shops where slug = 'sweetcakes';
insert into public.test_ids select 'shop4', id from public.shops where slug = 'drip_vintage';
create table public.test_ts (k text primary key, v timestamptz);
grant all on public.test_ts to authenticated;
insert into public.test_ts select 'p2_updated', updated_at from public.posts where id = (select v from public.test_ids where k = 'p2');

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
-- follow
insert into public.follows (follower_id, shop_id) values (auth.uid(), (select v from public.test_ids where k = 'shop3'));
select public.test_expect_error($q$insert into public.follows (follower_id, shop_id) values (auth.uid(), (select v from public.test_ids where k = 'shop3'))$q$, 'duplicate key');
select public.test_expect_error($q$insert into public.follows (follower_id, shop_id) values ('00000000-0000-0000-0000-000000000004', (select v from public.test_ids where k = 'shop3'))$q$, 'row-level security');
-- like / save
insert into public.likes (user_id, post_id) values (auth.uid(), (select v from public.test_ids where k = 'p2'));
insert into public.saves (user_id, post_id) values (auth.uid(), (select v from public.test_ids where k = 'p2'));
insert into public.likes (user_id, post_id) values (auth.uid(), md5('t4-1')::uuid);
select public.test_expect_error($q$insert into public.likes (user_id, post_id) values (auth.uid(), gen_random_uuid())$q$, 'row-level security');
select public.test_expect_error($q$update public.likes set created_at = now()$q$, 'permission denied');
select public.test_expect_error($q$update public.posts set likes_count = 999 where id = (select v from public.test_ids where k = 'p2')$q$, 'permission denied');
do $$ declare r record; n int; first_ids uuid[]; second_ids uuid[]; begin
  assert (select followers_count from public.shops where slug = 'sweetcakes') = 1, 'followers_count +1';
  select * into r from public.posts where id = (select v from public.test_ids where k = 'p2');
  assert r.likes_count = 1 and r.saves_count = 1, 'likes_count and saves_count +1';
  assert r.updated_at = (select v from public.test_ts where k = 'p2_updated'), 'a like must not touch updated_at';

  -- for_you: every available post of others, with my flags
  select count(*) into n from public.feed('for_you', 30);
  assert n = 5, 'for_you returns the 5 available posts of other sellers, got ' || n;
  select * into r from public.feed('for_you', 30) f where f.id = (select v from public.test_ids where k = 'p2');
  assert r.liked and r.saved and r.following, 'flags liked / saved / following';
  assert r.shop_slug = 'sweetcakes' and r.city_name = 'Lyon' and jsonb_array_length(r.media) = 1, 'shop, city and media embedded';
  assert r.distance_km = 0, 'distance from my city (Lyon)';
  select * into r from public.feed('for_you', 30) f where f.id = md5('t4-1')::uuid;
  assert not r.saved and r.liked and not r.following and r.distance_km > 350, 'Paris post flags and distance';
  assert (select count(*) from public.feed('for_you', 30) f where f.status <> 'available') = 0, 'sold posts stay out of the feed';
  -- nearby and followed posts rank above farther, unfollowed ones of the same age
  assert (select f.shop_slug from public.feed('for_you', 1) f) = 'sweetcakes', 'for_you favours followed + nearby';

  -- keyset pagination: two pages, no overlap, nothing lost
  select array_agg(f.id) into first_ids from public.feed('for_you', 3) f;
  select array_agg(f2.id) into second_ids
    from public.feed('for_you', 3, (select min(f.rank_ts) from public.feed('for_you', 3) f),
                     (select f.id from public.feed('for_you', 3) f order by f.rank_ts, f.id limit 1)) f2;
  assert array_length(first_ids, 1) = 3 and array_length(second_ids, 1) = 2 and not (first_ids && second_ids), 'pagination: 3 + 2 distinct posts';

  -- following / nearby
  assert (select count(*) from public.feed('following', 30)) = 2 and (select count(distinct f.shop_slug) from public.feed('following', 30) f) = 1, 'following = the followed shop only';
  assert (select count(*) from public.feed('nearby', 30)) = 2, 'nearby = around my city';
  assert (select count(*) from public.feed('nearby', 30, null, null, 48.8566, 2.3522, 10)) = 3, 'nearby with an explicit position (Paris)';
  assert (select count(*) from public.feed('nearby', 30, null, null, 43.2965, 5.3698, 10)) = 0, 'nothing around Marseille';
  -- 0068: the home asks « zone »: the publications of the zone only, ranked like « Pour toi »
  assert (select count(*) from public.feed('zone', 30)) = 2, 'zone = around my city';
  assert (select count(*) from public.feed('zone', 30, null, null, 48.8566, 2.3522, 10)) = 3, 'zone with an explicit position (Paris)';
  assert (select count(*) from public.feed('zone', 30, null, null, 43.2965, 5.3698, 10)) = 0, 'nothing in the zone around Marseille';
  assert (select array_agg(f.id) from public.feed('zone', 30) f) = (select array_agg(g.id) from public.feed('for_you', 30) g where g.id in (select z.id from public.feed('zone', 30) z)), 'the zone keeps the order of « Pour toi »';
  assert (select count(*) from public.feed('zone', 30) f where f.id not in (select n.id from public.feed('nearby', 30) n)) = 0, 'the zone holds what « nearby » holds';

  -- drops
  select * into r from public.drops_today();
  assert r.slug = 'sweetcakes' and r.posts_today = 2, 'drops: the followed shop that published today';
end $$;
-- views
select public.record_views(array[(select v from public.test_ids where k = 'p2'), md5('t4-1')::uuid, gen_random_uuid()]);
select public.record_views(array[(select v from public.test_ids where k = 'p2')]);
select public.test_expect_error($q$select count(*) from public.post_views$q$, 'permission denied');
-- reports
insert into public.test_ids select 'r1', public.report_target('post', (select v from public.test_ids where k = 'p2'), 'scam', '  Prix trop beau pour être vrai  ');
do $$ begin
  assert public.report_target('post', (select v from public.test_ids where k = 'p2'), 'spam') = (select v from public.test_ids where k = 'r1'), 'reporting twice returns the same report';
  assert (select count(*) from public.reports) = 1, 'no duplicate report';
  assert (select department = '69' and city_id = 69123 and details = 'Prix trop beau pour être vrai' and status = 'open' from public.reports), 'report routed to the shop zone';
  assert public.report_target('shop', (select v from public.test_ids where k = 'shop4'), 'counterfeit') is not null, 'shop report';
end $$;
select public.test_expect_error($q$select public.report_target('post', gen_random_uuid(), 'spam')$q$, 'TARGET_NOT_FOUND');
select public.test_expect_error($q$select public.report_target('review', gen_random_uuid(), 'spam')$q$, 'TARGET_NOT_FOUND');
select public.test_expect_error($q$insert into public.reports (reporter_id, target_type, shop_id, reason, department, city_id) values (auth.uid(), 'shop', (select v from public.test_ids where k = 'shop4'), 'spam', '75', 75056)$q$, 'permission denied');
reset role;
do $$ begin
  assert (select count(*) from public.post_views) = 2, 'two distinct views recorded (unknown id and repeat ignored)';
end $$;

-- the seller: cannot follow, like-count or report their own things; own posts are not in their feed
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$insert into public.follows (follower_id, shop_id) values (auth.uid(), (select v from public.test_ids where k = 'shop3'))$q$, 'row-level security');
select public.test_expect_error($q$select public.report_target('post', (select v from public.test_ids where k = 'p2'), 'spam')$q$, 'CANNOT_REPORT_OWN');
select public.record_views(array[(select v from public.test_ids where k = 'p2')]);
do $$ begin
  assert (select count(*) from public.feed('for_you', 30) f where f.shop_slug = 'sweetcakes') = 0, 'own posts are not in my feed';
  assert (select count(*) from public.follows) = 0 and (select count(*) from public.likes) = 0 and (select count(*) from public.reports) = 0, 'follows, likes and reports of others are private';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.post_views) = 2, 'own views are not counted';
end $$;

-- auto-hide after N distinct reporters
update public.app_settings set value = '2' where key = 'moderation.auto_hide_threshold';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
select public.report_target('post', (select v from public.test_ids where k = 'p2'), 'forbidden_item');
reset role;
do $$ begin
  assert (select visibility from public.posts where id = (select v from public.test_ids where k = 'p2')) = 'hidden_by_moderation', 'post hidden after 2 distinct reports';
  assert (select count(*) from private.job_queue where kind = 'post_auto_hidden') = 1, 'auto-hide queued for the moderation team';
end $$;
update public.posts set visibility = 'visible' where id = (select v from public.test_ids where k = 'p2');

-- blocking: follow removed, posts and shop gone, both ways
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.block_user('00000000-0000-0000-0000-000000000003');
do $$ declare r record; begin
  assert (select count(*) from public.follows) = 0, 'block removes the follow';
  assert (select count(*) from public.feed('for_you', 30) f where f.shop_slug = 'sweetcakes') = 0, 'blocked seller leaves the feed';
  assert (select count(*) from public.shops where slug = 'sweetcakes') = 0, 'blocked shop is hidden';
  assert (select count(*) from public.drops_today()) = 0, 'no drop from a blocked shop';
  select * into r from public.my_blocked_users();
  assert r.username = 'sweetcakes' and r.shop_name = 'Sweet Cakes Lyon', 'blocked list';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select followers_count from public.shops where slug = 'sweetcakes') = 0, 'followers_count back to 0';
  assert (select count(*) from public.my_blocked_users()) = 0, 'the blocked person does not see who blocked them';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.unblock_user('00000000-0000-0000-0000-000000000003');
delete from public.likes where user_id = auth.uid() and post_id = (select v from public.test_ids where k = 'p2');
do $$ begin
  assert (select count(*) from public.shops where slug = 'sweetcakes') = 1, 'unblock restores the shop';
  assert (select likes_count from public.posts where id = (select v from public.test_ids where k = 'p2')) = 0, 'unlike decrements';
end $$;
reset role;

-- 13. Step 5: search, filters, directory, alerts.
-- Posts: sweetcakes (Lyon) "Number cake 20 parts" 35 € creation/food (p2) and "Sac réplique de créateur" (p3);
--        drip_vintage (Paris) "Veste vintage 1..3" 45 € object/fashion (the 4th is sold).
update public.posts set title = 'Sac cabas de créateur', price_cents = 6500, type = 'object' where id = (select v from public.test_ids where k = 'p3');
update public.posts set price_cents = 2000 where id = md5('t4-2')::uuid;
update public.shops set city_id = 69123 where slug = 'sweetcakes';

-- 0071: the search corrects, widens, and reads stored columns
do $$
declare v_cake int := (select count(*) from public.search_posts('cake'));
        v_vintage int := (select count(*) from public.search_posts('vintage'));
        v_name text := (select name from public.shops where slug = 'sweetcakes');
begin
  assert v_cake > 0 and v_vintage > 0, 'the reference searches find something';
  assert not exists (select 1 from public.posts where search_doc is null or search_text is null), 'every publication has its stored document';
  -- a misspelling widens to the right word, and says so
  assert (select count(*) from public.search_posts('vintaje')) = v_vintage, 'a misspelled word finds what the right word finds';
  assert public.search_corrected('vintaje') = 'vintage', 'the search says what it also looked for';
  assert public.search_corrected('vintage') is null and public.search_corrected('vin') is null, 'a known word, or the beginning of one, is left alone';
  -- a word just published is known at once: it is never taken for a misspelling of another
  assert public.search_corrected('createur') is null, 'a word of a publication is in the vocabulary as soon as it is written';
  assert (select bool_and(public.search_corrected(ci.name) is null) from public.cities ci where ci.id in (select city_id from public.posts)), 'the name of a city where something is sold is not a misspelling';
  -- synonyms and beginnings
  assert (select count(*) from public.search_posts('gateau')) >= v_cake, '« gateau » also finds the cakes';
  assert (select count(*) from public.search_posts('cak')) >= v_cake, 'the last word also matches as a beginning';
  assert private.search_tsquery('manucur')::text like '%ongl%' and private.search_tsquery('manu')::text not like '%ongl%', 'from five letters, the beginning of a synonym widens too';
  assert private.search_tsquery('vintage cake')::text like '%&%', 'in the stored document every word is required (the misspelling arm stays lenient, as before)';
  -- the shop: its identifier, its name in one word, and a new name as soon as it changes
  assert (select count(*) from public.search_posts('sweetcakes')) > 0, 'a shop is found by its identifier';
  update public.shops set name = 'Maison Zorglub' where slug = 'sweetcakes';
  assert (select count(*) from public.search_posts('zorglub')) > 0 and (select count(*) from public.search_posts('maisonzorglub')) > 0, 'a renamed shop is found by its new name, also typed in one word';
  update public.shops set name = v_name where slug = 'sweetcakes';
  assert (select count(*) from public.search_posts('zorglub')) = 0, 'and no longer by the name it left';
  -- words like « de » alone search nothing, and do not fail
  assert private.search_tsquery('de la') is null and (select count(*) from public.search_posts('de la')) >= 0, 'only small words: no document query, and the search does not fail';
  assert (select count(*) from public.search_suggest('vintaje')) = (select count(*) from public.search_suggest('vintage')), 'the suggestions forgive the same misspelling';
end $$;
-- the two search columns cannot be read or written through the API roles' own grants beyond what posts already allow
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select * from private.search_words$q$, 'permission denied');
select public.test_expect_error($q$select * from private.search_synonyms$q$, 'permission denied');
do $$ begin
  assert public.search_corrected('vintaje') = 'vintage', 'a signed-in person can ask what was corrected';
  assert (select count(*) from public.find_shops('vintage')) > 0, 'the directory finds a shop by what it sells';
  assert (select count(*) from public.find_shops('vintaje')) = (select count(*) from public.find_shops('vintage')), 'and forgives the same misspelling';
end $$;
do $$ declare r record; n int; begin
  -- text
  assert (select count(*) from public.search_posts('number cake')) = 1, 'full-text match';
  assert (select count(*) from public.search_posts('numbr cak')) = 1, 'typo tolerance';
  assert (select count(*) from public.search_posts('createur')) = 1 and (select count(*) from public.search_posts('CRÉATEUR')) = 1, 'accents and case ignored';
  assert (select count(*) from public.search_posts('vestes')) = 3, 'French stemming (plural) + only available posts';
  assert (select count(*) from public.search_posts('drip')) = 3, 'shop name match';
  assert (select count(*) from public.search_posts('licorne')) = 0, 'no match';
  assert (select total_count from public.search_posts('vestes', p_limit => 1)) = 3 and (select count(*) from public.search_posts('vestes', p_limit => 1)) = 1, 'total_count counts every match, not just the page';
  assert (select count(*) from public.search_posts('vestes', p_since_hours => 24)) = 3, 'published in the last 24 h';
  assert (select count(*) from public.search_posts(null, p_since_hours => 24)) = 5, 'since filter alone';
  assert (select s.n from public.search_suggest('vestes') s limit 1) = 3, 'suggest: category of the matching posts with its count';
  assert (select count(*) from public.search_suggest('v')) = 0 and (select count(*) from public.search_suggest('licorne')) = 0, 'suggest: nothing for one letter or no match';
  assert (select count(*) from public.search_posts(null)) = 5 and (select count(*) from public.search_posts('   ')) = 5, 'empty query = browse everything available';
  select * into r from public.search_posts('number cake');
  assert r.shop_slug = 'sweetcakes' and r.city_name = 'Lyon' and jsonb_array_length(r.media) = 1 and r.distance_km = 0, 'same row shape as the feed';
  -- filters
  assert (select count(*) from public.search_posts(null, (select id from public.categories where slug = 'fashion'))) = 3, 'category filter';
  assert (select count(*) from public.search_posts(null, null, 'creation')) = 1, 'type filter';
  assert (select count(*) from public.search_posts(null, null, null, null, null, null, null, null, 3000)) = 1, 'price max';
  assert (select count(*) from public.search_posts(null, null, null, null, null, null, null, 4000, 5000)) = 2, 'price range';
  assert (select count(*) from public.search_posts(null, null, null, null, null, null, 30)) = 2, 'radius around my city (Lyon)';
  assert (select count(*) from public.search_posts(null, null, null, 75056, null, null, 10)) = 3, 'radius around a chosen city (Paris)';
  assert (select count(*) from public.search_posts(null, null, null, null, 48.8566, 2.3522, 10)) = 3, 'radius around a GPS position';
  assert (select count(*) from public.search_posts('vintage', null, null, null, null, null, 30)) = 0, 'text + radius combine';
  assert (select count(*) from public.search_posts(null, null, null, null, null, null, null, null, null, 4)) = 0, 'minimum rating (no review yet)';
  -- sort + pagination
  assert (select price_cents from public.search_posts(null, null, null, null, null, null, null, null, null, null, 'price_asc', 1)) = 2000, 'cheapest first';
  assert (select price_cents from public.search_posts(null, null, null, null, null, null, null, null, null, null, 'price_desc', 1)) = 6500, 'most expensive first';
  assert (select city_name from public.search_posts(null, null, null, null, null, null, null, null, null, null, 'distance', 1)) = 'Lyon', 'closest first';
  assert (select count(*) from public.search_posts(null, null, null, null, null, null, null, null, null, null, 'recent', 2, 4)) = 1, 'offset pagination';
  assert (select array_agg(city_name) from public.search_posts(null, null, null, null, null, null, null, null, null, null, 'relevance', 5)) = array['Lyon', 'Lyon', 'Paris', 'Paris', 'Paris'], 'browsing: local posts first (0014)';
  assert (select array_agg(city_name) from public.search_posts(null, null, null, 75056, null, null, null, null, null, null, 'relevance', 5)) = array['Paris', 'Paris', 'Paris', 'Lyon', 'Lyon'], 'browsing around another city';

  -- directory
  select count(*) into n from public.find_shops();
  assert n = 1, 'shops within 30 km of my city, got ' || n;
  select * into r from public.find_shops();
  assert r.slug = 'sweetcakes' and r.distance_km = 0 and r.posts_count = 2 and not r.following, 'directory row';
  assert (select count(*) from public.find_shops(null, 75056)) = 1, 'shops around Paris';
  assert (select count(*) from public.find_shops(null, null, null, null, null)) = 2, 'no radius = everywhere';
  assert (select slug from public.find_shops('drip')) = 'drip_vintage', 'shop by name, wherever it is';
  assert (select slug from public.find_shops('sweet cake')) = 'sweetcakes', 'shop by fuzzy name';
  assert (select count(*) from public.find_shops(null, null, null, null, null, (select id from public.categories where slug = 'fashion'))) = 1, 'shops selling in a category';
end $$;
-- a blocked seller disappears from search and from the directory
select public.block_user('00000000-0000-0000-0000-000000000004');
do $$ begin
  assert (select count(*) from public.search_posts('vintage')) = 0 and (select count(*) from public.find_shops('drip')) = 0, 'blocked seller hidden from search';
end $$;
select public.unblock_user('00000000-0000-0000-0000-000000000004');

-- search home (0047): posts per category around the place, hashtags that trend nearby
reset role;
create temp table saved_tags as select id, hashtags from public.posts;
update public.posts set hashtags = '{vintage,veste}' where shop_id = (select id from public.shops where slug = 'drip_vintage');
update public.posts set hashtags = '{vintage}' where id = (select v from public.test_ids where k = 'p3');
update public.posts set hashtags = '{anniversaire}' where id = (select v from public.test_ids where k = 'p2');
set role authenticated;
do $$ declare fashion smallint := (select id from public.categories where slug = 'fashion'); begin
  assert (select sum(n) from public.search_category_counts()) = 5, 'category counts: every available post, no place = everywhere';
  assert (select n from public.search_category_counts() where category_id = fashion) = 3, 'category counts: the sold veste is left out';
  assert (select sum(n) from public.search_category_counts(p_radius_km => 30)) = 2
     and not exists (select 1 from public.search_category_counts(p_radius_km => 30) where category_id = fashion), 'category counts around my city (Lyon)';
  assert (select n from public.search_category_counts(p_city_id => 75056, p_radius_km => 10) where category_id = fashion) = 3, 'category counts around Paris';
  assert (select tag from public.search_trends() limit 1) = 'vintage' and (select n from public.search_trends() limit 1) = 4, 'trend: tag used by two shops, with its posts';
  assert not exists (select 1 from public.search_trends() where tag in ('veste', 'anniversaire')), 'a tag used by one shop only is no trend';
  assert (select count(*) from public.search_trends(p_radius_km => 30)) = 0, 'trends stay around the place';
  -- 0048: Objets (object + creation) / Prestations (service + rental)
  assert (select count(*) from public.search_posts(null, p_types => '{creation}')) = 1, 'types filter on search';
  assert (select count(*) from public.search_posts(null, p_types => '{object,creation}')) + (select count(*) from public.search_posts(null, p_types => '{service,rental}')) = 5, 'the two groups split the posts';
  assert (select count(*) from public.search_posts(null, null, 'creation', p_types => '{service,rental}')) = 0, 'type and group combine';
  assert (select sum(n) from public.search_category_counts(p_types => '{creation}')) = 1, 'category counts per group';
  assert (select n from public.search_trends(p_types => '{object,creation}') where tag = 'vintage') = 4
     and (select count(*) from public.search_trends(p_types => '{service,rental}')) = 0, 'trends per group';
  assert (select n from public.search_suggest('vestes', '{object,creation}') limit 1) = 3 and (select count(*) from public.search_suggest('vestes', '{service,rental}')) = 0, 'suggestions per group';
  assert (select count(*) from public.find_shops(null, null, null, null, null, p_types => '{creation}')) = (select count(*) from public.find_shops(null, null, null, null, null, p_type => 'creation')), 'shops offering one of the types';
end $$;
select public.block_user('00000000-0000-0000-0000-000000000004');
do $$ begin
  assert (select sum(n) from public.search_category_counts()) = 2 and (select count(*) from public.search_trends()) = 0, 'a blocked seller counts for nothing';
end $$;
select public.unblock_user('00000000-0000-0000-0000-000000000004');
reset role;
update public.posts p set hashtags = t.hashtags from saved_tags t where t.id = p.id;
drop table saved_tags;
set role authenticated;

-- alerts
insert into public.search_alerts (user_id, query, city_id, radius_km, price_max_cents) values (auth.uid(), 'layer cake', 69123, 30, 5000);
insert into public.search_alerts (user_id, category_id) values (auth.uid(), (select id from public.categories where slug = 'food'));
update public.search_alerts set is_active = false where query = 'layer cake';
select public.test_expect_error($q$insert into public.search_alerts (user_id, query) values ('00000000-0000-0000-0000-000000000003', 'x')$q$, 'row-level security');
select public.test_expect_error($q$insert into public.search_alerts (user_id, city_id) values (auth.uid(), 69123)$q$, 'search_alerts_has_criterion');
select public.test_expect_error($q$update public.search_alerts set query = 'hack'$q$, 'permission denied');
do $$ begin
  for i in 1..18 loop insert into public.search_alerts (user_id, query) values (auth.uid(), 'alerte ' || i); end loop;
end $$;
select public.test_expect_error($q$insert into public.search_alerts (user_id, query) values (auth.uid(), 'une de trop')$q$, 'TOO_MANY_ALERTS');
delete from public.search_alerts where query like 'alerte %';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.search_alerts) = 0, 'alerts of others are private';
  assert (select count(*) from public.search_posts('number cake')) = 1, 'the author also finds their own post in search';
  assert (select count(*) from public.find_shops('sweet')) = 0, 'my own shop is not in the directory';
end $$;
-- 0015: shop personalisation (theme, tagline) by the owner only
-- (since 0033 the colour is saved through save_shop_style)
select public.save_shop_style('lilas', '{}');
update public.shops set tagline = 'Gâteaux sur commande' where owner_id = auth.uid();
select public.test_expect_error($q$select public.save_shop_style('fluo', '{}')$q$, 'INVALID_STYLE');
select public.test_expect_error($q$update public.shops set tagline = repeat('x', 61) where owner_id = auth.uid()$q$, 'shops_tagline_len');
select public.test_expect_error($q$update public.shops set is_founder = true where owner_id = auth.uid()$q$, 'permission denied');
do $$ declare n int; begin
  assert (select theme || '/' || tagline from public.shops where owner_id = auth.uid()) = 'lilas/Gâteaux sur commande', 'owner personalises the shop';
  update public.shops set tagline = 'Pirate' where owner_id <> auth.uid();
  get diagnostics n = row_count;
  assert n = 0, 'cannot restyle the shop of someone else';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.feed('nearby', 30)) = 2, 'feed nearby: my city by default';
  assert (select count(*) from public.feed('nearby', 30, null, null, null, null, 10, 75056)) = 3, 'feed nearby: around a chosen city';
  assert (select count(*) from public.feed('nearby', 30, null, null, 48.8566, 2.3522, 10, 69123)) = 3, 'feed nearby: GPS wins over the chosen city';
end $$;

-- 0016: messaging. User 2 is a client in Lyon, user 3 owns the shop "sweetcakes", user 4 is a third party.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ declare
  v_shop uuid := (select id from public.shops where slug = 'sweetcakes');
  v_post uuid := (select id from public.posts where shop_id = (select id from public.shops where slug = 'sweetcakes') and deleted_at is null order by created_at limit 1);
  v_conv uuid; v_again uuid;
begin
  v_conv := public.start_conversation(v_shop, v_post, 'availability_request', 'Bonjour, c''est toujours dispo ?');
  v_again := public.start_conversation(v_shop, v_post, 'availability_request', 'Bonjour, c''est toujours dispo ?');
  assert v_conv = v_again, 'one conversation per shop and client';
  assert (select count(*) from public.messages where conversation_id = v_conv) = 1, 'the same request is not sent twice';
  perform public.send_message(v_conv, '  Je peux passer samedi ?  ');
  assert (select body from public.messages where conversation_id = v_conv order by created_at desc limit 1) = 'Je peux passer samedi ?', 'body trimmed';
  assert (select seller_unread = 2 and client_unread = 0 and is_request_pending and last_message_kind = 'text' and last_post_id = v_post
            from public.conversations where id = v_conv), 'conversation summary kept by the trigger';
  assert (select count(*) from public.my_conversations('client')) = 1 and (select unread from public.my_conversations('client')) = 0, 'my conversations as a client';
  assert (select shop_name from public.my_conversations('client', v_conv)) is not null, 'one conversation by id';
  assert (select count(*) from public.my_conversations('seller')) = 0, 'nothing as a seller';
  assert (select as_client from public.unread_counts()) = 0, 'no unread for the sender';
end $$;
select public.test_expect_error($q$select public.send_message('00000000-0000-0000-0000-00000000dead', 'x')$q$, 'CONVERSATION_NOT_FOUND');
select public.test_expect_error($q$select public.send_message((select id from public.conversations limit 1), '   ')$q$, 'EMPTY_MESSAGE');
select public.test_expect_error($q$select public.send_message((select id from public.conversations limit 1), null, 'elsewhere/x.jpg')$q$, 'INVALID_MEDIA_PATH');
select public.test_expect_error($q$insert into public.messages (conversation_id, sender_id, body) values ((select id from public.conversations limit 1), auth.uid(), 'direct')$q$, 'permission denied');
select public.test_expect_error($q$update public.conversations set seller_unread = 0$q$, 'permission denied');
select public.test_expect_error($q$select public.start_conversation((select id from public.shops where slug = 'sweetcakes'), null, 'system', 'x')$q$, 'INVALID_KIND');
select public.test_expect_error($q$select public.register_device_token('nope', 'ios')$q$, 'INVALID_TOKEN');
select public.register_device_token('ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]', 'android');
-- photo in a message: only inside my folder of a conversation I take part in
insert into storage.objects (bucket_id, name, owner) select 'message-media', c.id || '/' || auth.uid() || '/p.jpg', auth.uid() from public.conversations c limit 1;
select public.test_expect_error($q$insert into storage.objects (bucket_id, name) select 'message-media', c.id || '/00000000-0000-0000-0000-000000000003/p.jpg' from public.conversations c limit 1$q$, 'row-level security');
do $$ declare v_conv uuid := (select id from public.conversations limit 1); m public.messages; begin
  m := public.send_message(v_conv, null, v_conv || '/' || auth.uid() || '/p.jpg');
  assert m.kind = 'image' and (select last_message_preview from public.conversations where id = v_conv) is null, 'photo message';
end $$;

-- the seller answers
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ declare v_conv uuid := (select id from public.conversations limit 1); v_msg uuid; v_report uuid; begin
  assert (select as_seller from public.unread_counts()) = 3, 'unread on the seller side';
  assert (select count(*) from public.my_conversations('seller')) = 1 and (select client_username from public.my_conversations('seller')) is not null, 'seller sees the client';
  -- (a follower earlier in these tests also left a `follow` notification, 0070: it is not a message)
  assert (select count(*) from public.notifications where kind <> 'follow') = 3 and (select count(*) from public.notifications where kind = 'availability_request') = 1, 'one notification per message, for the recipient';
  assert (select count(*) from storage.objects where bucket_id = 'message-media') = 1, 'the seller can read the photo';
  perform public.mark_conversation_read(v_conv);
  assert (select seller_unread from public.conversations where id = v_conv) = 0
     and (select count(*) from public.messages where conversation_id = v_conv and read_at is null) = 0
     and (select count(*) from public.notifications where read_at is null and kind <> 'follow') = 0, 'opening the conversation reads everything';
  perform public.send_message(v_conv, 'Oui, dispo samedi.');
  assert (select client_unread = 1 and not is_request_pending from public.conversations where id = v_conv), 'the answer closes the pending request';
  select id into v_msg from public.messages where conversation_id = v_conv and sender_id <> auth.uid() order by created_at limit 1;
  v_report := public.report_target('message', v_msg, 'spam');
  assert (select message_id = v_msg and target_type = 'message' and department = '69' from public.reports where id = v_report), 'message reported, routed to the shop zone';
  assert public.report_target('message', v_msg, 'spam') = v_report, 'reporting twice gives the same report';
end $$;
select public.test_expect_error($q$select public.report_target('message', (select id from public.messages where sender_id = auth.uid() limit 1), 'spam')$q$, 'CANNOT_REPORT_OWN');
select public.test_expect_error($q$select public.start_conversation((select id from public.shops where owner_id = auth.uid()))$q$, 'CANNOT_MESSAGE_SELF');

-- a third party sees nothing and cannot write
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.conversations) = 0 and (select count(*) from public.messages) = 0 and (select count(*) from public.notifications) = 0, 'conversations are private';
  assert (select count(*) from storage.objects where bucket_id = 'message-media') = 0, 'photos of a conversation are private';
end $$;
reset role;
select public.test_expect_error($q$set local role authenticated; select public.send_message((select id from public.conversations limit 1), 'intrus')$q$, 'CONVERSATION_NOT_FOUND');
set role authenticated;

-- blocking stops messages both ways
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.block_user('00000000-0000-0000-0000-000000000003');
select public.test_expect_error($q$select public.send_message((select id from public.conversations limit 1), 'encore moi')$q$, 'BLOCKED');
select public.test_expect_error($q$select public.start_conversation((select shop_id from public.conversations limit 1))$q$, 'BLOCKED');
select public.unblock_user('00000000-0000-0000-0000-000000000003');

-- search alerts and scheduled functions (run by the database, not by users)
reset role;
do $$ declare
  v_user uuid := '00000000-0000-0000-0000-000000000002';
  v_post uuid := (select p.id from public.posts p join public.shops s on s.id = p.shop_id where s.slug = 'sweetcakes' and p.title ilike '%number cake%' limit 1);
  n int;
begin
  assert (select count(*) from private.job_queue where kind = 'search_alert_match' and done_at is null) >= 1, 'new posts are queued for alerts';
  n := private.process_job_queue();
  assert n >= 1 and (select count(*) from private.job_queue where kind = 'search_alert_match' and done_at is null) = 0,
    'queue not fully processed: ' || n || ' done, errors: ' || coalesce((select string_agg(distinct last_error, ' | ') from private.job_queue where done_at is null), 'none');
  delete from public.notifications where kind = 'search_alert';
  delete from public.search_alerts where user_id = v_user;
  insert into public.search_alerts (user_id, query, city_id, radius_km, price_max_cents) values (v_user, 'numbr cake', 69123, 30, 9000);
  insert into public.search_alerts (user_id, query) values (v_user, 'licorne');
  insert into public.search_alerts (user_id, query, city_id, radius_km) values (v_user, 'number cake', 75056, 10);
  n := private.match_search_alerts(v_post);
  assert n = 1, 'only the matching alert fires (typo tolerated, wrong keyword and wrong zone ignored), got ' || n;
  assert (select data->>'post_id' = v_post::text and title <> '' and body like '%Number cake%' from public.notifications where user_id = v_user and kind = 'search_alert'), 'alert notification';
  assert private.match_search_alerts(v_post) = 0, 'an alert fires at most every 30 minutes';
  update public.posts set price_cents = 5750 where id = v_post;
  update public.search_alerts set last_notified_at = null where user_id = v_user;
  delete from public.notifications where kind = 'search_alert';
  n := private.match_search_alerts(v_post);
  assert (select body like '%57,50 €%' from public.notifications where user_id = v_user and kind = 'search_alert'), 'price in French format (0017)';
  assert private.send_push(v_user, 't', 'b', '{}') = 0, 'push is a no-op without pg_net';
  update public.posts set expires_at = now() - interval '1 minute' where id = v_post;
  n := private.expire_posts();
  assert n = 1 and (select status from public.posts where id = v_post) = 'expired', 'hourly expiry, got ' || n;
  perform private.purge_old_rows();
end $$;

-- 0018: seller statistics. User 3 owns "sweetcakes"; users 2 and 4 looked at one of its posts.
do $$ declare
  v_shop uuid := (select id from public.shops where slug = 'sweetcakes');
  v_post uuid := (select id from public.posts where shop_id = (select id from public.shops where slug = 'sweetcakes') and deleted_at is null order by created_at limit 1);
begin
  delete from public.post_views;
  insert into public.post_views (post_id, viewer_id, viewed_hour) values
    (v_post, '00000000-0000-0000-0000-000000000002', date_trunc('hour', now())),
    (v_post, '00000000-0000-0000-0000-000000000004', date_trunc('hour', now())),
    (v_post, '00000000-0000-0000-0000-000000000002', date_trunc('hour', now()) - interval '1 day');
  -- days already rolled up: one in the last 7 days, one in the 7 days before
  insert into public.post_stats_daily (post_id, day, views) values (v_post, private.paris_today() - 5, 7), (v_post, private.paris_today() - 10, 4);
  perform private.rollup_stats();
  perform private.rollup_stats();   -- running it twice changes nothing
  assert (select views from public.post_stats_daily where post_id = v_post and day = private.paris_today()) = 2, 'today rolled up';
  assert (select views_count from public.posts where id = v_post) = 14, 'post counter = all days';
  assert (select conversations_count from public.posts where id = v_post) = 1, 'requests counter';
  assert (select views = 2 and messages >= 1 from public.shop_stats_daily where shop_id = v_shop and day = private.paris_today()), 'shop day';
  insert into public.post_views (post_id, viewer_id, viewed_hour) values (v_post, '00000000-0000-0000-0000-000000000004', date_trunc('hour', now()) - interval '1 hour')
    on conflict do nothing;   -- a view the job has not seen yet (may fall on yesterday just after midnight)
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ declare
  d jsonb := public.seller_dashboard();
  v_post uuid := (d->'top_posts'->0->>'id')::uuid;
  s jsonb;
begin
  assert (d->>'views_7d')::int = 11, 'views 7 d = rolled-up day + live views, got ' || (d->>'views_7d');
  assert (d->>'views_prev_7d')::int = 4, 'previous 7 days';
  assert jsonb_array_length(d->'days') = 7 and (select sum((x->>'views')::int) from jsonb_array_elements(d->'days') x) = 11, 'one bar per day';
  assert (d->'top_posts'->0->>'views_7d')::int = 11 and (d->'top_posts'->0->>'requests')::int = 1 and d->'top_posts'->0->>'cover_path' is not null, 'top post';
  assert (d->>'messages_7d')::int = 3 and (d->>'pending_requests')::int = 0 and (d->>'followers')::int >= 0, 'messages and requests';
  s := public.post_stats(v_post);
  assert (s->>'views_total')::int = 15 and (s->>'views_7d')::int = 11 and (s->>'requests')::int = 1, 'post stats: ' || s::text;
end $$;
select public.test_expect_error($q$select public.post_stats((select p.id from public.posts p join public.shops s on s.id = p.shop_id where s.slug = 'drip_vintage' limit 1))$q$, 'POST_NOT_FOUND');
select public.test_expect_error($q$select * from public.post_stats_daily$q$, 'permission denied');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.seller_dashboard()$q$, 'NO_SHOP');

-- 0019: showcase. User 3 adds an article to the showcase of "sweetcakes" without publishing it.
reset role;
delete from private.job_queue;
delete from public.blocks;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ declare
  v_used integer := (select used_today from public.get_post_allowance());
  v_credits integer := (select credits from public.get_post_allowance());
  v_count integer := (select posts_count from public.shops where slug = 'sweetcakes');
  v_id uuid;
begin
  v_id := public.create_post(public.test_post_payload('Coffret macarons framboise', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"showcase": true}'));
  insert into public.test_ids values ('sc1', v_id);
  assert (select is_showcase and status = 'available' and expires_at > now() + interval '50 years' from public.posts where id = v_id), 'showcase article, no expiry';
  assert (select used_today = v_used and credits = v_credits from public.get_post_allowance()), 'the showcase does not use the quota';
  assert (select used = 1 and max_items = 12 from public.showcase_allowance()), 'showcase allowance';
  assert (select posts_count from public.shops where slug = 'sweetcakes') = v_count + 1, 'counted in the shop articles';
  assert (select count(*) from public.post_media where post_id = v_id) = 1, 'photos attached';
end $$;
reset role;
do $$ begin
  assert (select count(*) from private.job_queue where kind = 'search_alert_match') = 0, 'no search alert for a showcase article';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ declare v_id uuid := (select v from public.test_ids where k = 'sc1');
begin
  assert exists (select 1 from public.posts where id = v_id and is_showcase), 'a client sees the article on the shop page';
  assert not exists (select 1 from public.feed('for_you', 30) f where f.id = v_id), 'not in the feed';
  -- 0056: the showcase is part of the search, and a shop is found by what it sells
  assert exists (select 1 from public.search_posts('Coffret macarons framboise') r where r.id = v_id), 'a showcase article is found by the search';
  assert exists (select 1 from public.search_posts('macarons lyon') r where r.id = v_id), 'the city can be one of the words';
  assert exists (select 1 from public.search_posts('macarons creation') r where r.id = v_id), 'the kind of offer can be one of the words';
  assert (select slug from public.find_shops('macarons')) = 'sweetcakes', 'a shop is found by what it has in its showcase';
  assert (select count(*) from public.find_shops('macarons', 75056, null, null, 10)) = (select count(*) from public.shops where slug = 'sweetcakes' and ships),
    'by what it sells: only around the place, unless it ships';
  assert (select slug from public.find_shops('sweet cake', 75056, null, null, 10)) = 'sweetcakes', 'by its name: still wherever it is';
  assert (select count(*) from public.find_shops('licorne')) = 0, 'a shop that sells nothing like it is not found';
  -- searches are counted without the account, and nothing that looks like a contact detail is kept
  perform public.log_search('  Robe de  Mariée ', null, 69123, 0);
  perform public.log_search('robe de mariee', (select id from public.categories where slug = 'events'), 69123, 2);
  perform public.log_search('a');
  perform public.log_search('moi@exemple.fr');
  perform public.log_search('appelle le 0612345678');
end $$;
select public.test_expect_error($q$select * from public.search_log$q$, 'permission denied');
select public.test_expect_error($q$select * from public.admin_search_stats()$q$, 'NOT_ALLOWED');
reset role;
do $$ begin
  assert (select count(*) from public.search_log) = 2, 'two searches kept, got ' || (select count(*) from public.search_log);
  assert (select count(distinct query) = 1 and min(query) = 'robe de mariee' and min(department) = '69' from public.search_log), 'same words, same row key; department of the place';
  assert (select count(*) from information_schema.columns where table_name = 'search_log' and column_name ~ 'user|profile|device') = 0, 'no account on a counted search';
  assert (select count(*) from public.categories where slug in ('events-dresses', 'events-negafa', 'rental-outfits', 'beauty-perfume') and parent_id is not null) = 4, 'wedding, outfit rental and perfume sub-categories';
end $$;
create temp table test_was_admin as select is_admin from public.profiles where id = '00000000-0000-0000-0000-000000000001';
grant update (is_admin) on public.profiles to postgres;
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_admin":true}}', false);
do $$ declare r record; begin
  select * into r from public.admin_search_stats();
  assert r.query = 'robe de mariee' and r.searches = 2 and r.no_result = 1, 'admin: searches and how many found nothing';
end $$;
reset role;
update public.profiles set is_admin = (select is_admin from test_was_admin) where id = '00000000-0000-0000-0000-000000000001';
drop table test_was_admin;
-- 0057: a shop says what it is; the directory lists it under its specialties, by network and by kind
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
set role authenticated;
select public.test_expect_error($q$update public.shops set specialties = array[(select id from public.categories where slug = 'food-cakes')] where owner_id = auth.uid()$q$, 'INVALID_SPECIALTIES');
select public.test_expect_error($q$update public.shops set specialties = array[1, 1]::smallint[] where owner_id = auth.uid()$q$, 'INVALID_SPECIALTIES');
select public.test_expect_error($q$update public.shops set specialties = (select array_agg(id) from (select id from public.categories where parent_id is null and is_active order by id limit 4) x) where owner_id = auth.uid()$q$, 'shops_specialties_max');
-- (since 0059 `kinds` is read from pickup, delivery_km and ships: an unknown kind can no longer be written)
update public.shops set specialties = array[(select id from public.categories where slug = 'events')], pickup = true, ships = true, delivery_km = null, address = '12 rue de la République', snapchat = 'sweetcakes.snap', whatsapp = null
 where owner_id = auth.uid();
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ declare r record; v_events smallint := (select id from public.categories where slug = 'events'); begin
  select * into r from public.find_shops('sweet cake');
  assert r.specialties = array[v_events] and r.kinds = '{store,online}' and 'snapchat' = any (r.networks), 'directory row: specialties, kinds and networks';
  assert cardinality(r.previews) between 1 and 3, 'directory row: up to three photos of what is online, got ' || cardinality(r.previews);
  assert (select slug from public.find_shops(null, null, null, null, null, v_events)) = 'sweetcakes', 'listed under its specialty, without any article in it';
  assert (select slug from public.find_shops('mariage')) = 'sweetcakes', 'found by the name of its specialty';
  assert (select count(*) from public.find_shops('sweet cake', p_network => 'snapchat')) = 1 and (select count(*) from public.find_shops('sweet cake', p_network => 'whatsapp')) = 0, 'shops by network';
  assert (select count(*) from public.find_shops('sweet cake', p_kind => 'store')) = 1 and (select count(*) from public.find_shops('sweet cake', p_kind => 'home')) = 0, 'shops by kind';
  assert (select count(*) from public.search_posts('macarons', p_network => 'snapchat')) >= 1 and (select count(*) from public.search_posts('macarons', p_network => 'whatsapp')) = 0, 'posts by the network of their shop';
  assert (select count(*) from public.search_posts('macarons', p_kind => 'store')) >= 1 and (select count(*) from public.search_posts('macarons', p_kind => 'home')) = 0, 'posts by the kind of their shop';
end $$;
reset role;
update public.shops set snapchat = null, whatsapp = '0612345678', ships = false where slug = 'sweetcakes';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
insert into public.follows (follower_id, shop_id) select '00000000-0000-0000-0000-000000000002', id from public.shops where slug = 'sweetcakes' on conflict do nothing;
set role authenticated;
do $$ declare v_id uuid := (select v from public.test_ids where k = 'sc1');
begin
  assert not exists (select 1 from public.drops_today() d where d.latest_post_id = v_id), 'not in the drops of the day';
end $$;
-- the same article as a publication is found everywhere: the three checks above are not vacuous
reset role;
update public.posts set is_showcase = false where id = (select v from public.test_ids where k = 'sc1');
set role authenticated;
do $$ declare v_id uuid := (select v from public.test_ids where k = 'sc1');
begin
  assert exists (select 1 from public.feed('for_you', 30) f where f.id = v_id), 'control: a publication is in the feed';
  assert exists (select 1 from public.search_posts('Coffret macarons framboise') r where r.id = v_id), 'control: a publication is in search';
  assert exists (select 1 from public.drops_today() d where d.latest_post_id = v_id), 'control: a publication is in the drops';
end $$;
reset role;
update public.posts set is_showcase = true where id = (select v from public.test_ids where k = 'sc1');
update public.app_settings set value = '1' where key = 'showcase.max_items';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Second article vitrine', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"showcase": true}'))$q$, 'SHOWCASE_FULL');
select public.delete_post((select v from public.test_ids where k = 'sc1'));
do $$ begin
  assert (select used from public.showcase_allowance()) = 0, 'a removed article frees its place';
  perform public.create_post(public.test_post_payload('Second article vitrine', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"showcase": true}'));
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Article client', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"showcase": true}'))$q$, 'NO_SHOP');

-- 0020: moderation. User 1 = moderator of department 69, user 2 = client, user 3 = seller in Lyon (69), user 4 = seller in Paris (75).
reset role;
delete from public.reports; delete from private.job_queue; delete from public.notifications; delete from public.blocks;
update public.posts set visibility = 'visible', status = 'available', expires_at = now() + interval '30 days' where deleted_at is null and not is_showcase;
update public.profiles set suspended_until = null;
update public.shops set status = 'active';
update public.profiles set is_moderator = true, is_admin = false, moderation_scope = 'department', moderation_zone = '69' where id = '00000000-0000-0000-0000-000000000001';
insert into public.test_ids select 'm_lyon', (select p.id from public.posts p join public.shops s on s.id = p.shop_id where s.slug = 'sweetcakes' and p.deleted_at is null and not p.is_showcase order by p.created_at limit 1);
insert into public.test_ids select 'm_paris', (select p.id from public.posts p join public.shops s on s.id = p.shop_id where s.slug = 'drip_vintage' and p.deleted_at is null order by p.created_at limit 1);
insert into public.test_ids select 'm_conv', (select c.id from public.conversations c where c.client_id = '00000000-0000-0000-0000-000000000002' and c.seller_id = '00000000-0000-0000-0000-000000000003' limit 1);
do $$ begin
  assert (select count(*) from public.test_ids where k in ('m_lyon', 'm_paris', 'm_conv') and v is not null) = 3, 'fixtures for the moderation tests';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'm_msg', (public.send_message((select v from public.test_ids where k = 'm_conv'), 'Message à signaler', null)).id;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'mr_lyon', public.report_target('post', (select v from public.test_ids where k = 'm_lyon'), 'scam', 'Prix irréaliste');
insert into public.test_ids select 'mr_paris', public.report_target('post', (select v from public.test_ids where k = 'm_paris'), 'counterfeit');
select public.test_expect_error($q$select public.moderation_queue()$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.moderation_history()$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'mr_lyon'), 'hide_post', 'Je me fais justice moi-même')$q$, 'NOT_ALLOWED');

-- the moderator of the 69 sees Lyon, not Paris
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_moderator":true,"is_admin":false,"mod_scope":"department","mod_zone":"69"}}', false);
do $$ declare q jsonb := public.moderation_queue();
begin
  assert jsonb_array_length(q) = 1, 'one entry in the queue of the 69, got ' || jsonb_array_length(q);
  assert (q->0->>'report_id')::uuid = (select v from public.test_ids where k = 'mr_lyon') and q->0->>'target_type' = 'post' and (q->0->>'count')::int = 1, 'queue entry';
  assert q->0->'reasons' ? 'scam' and q->0->'post'->>'title' is not null and q->0->'shop'->>'slug' = 'sweetcakes' and q->0->>'city' = 'Lyon', 'queue entry content: ' || (q->0)::text;
  assert q->0->'reports'->0->>'details' = 'Prix irréaliste' and q->0->'reports'->0->>'reporter' is not null, 'reports of the entry';
  assert (select count(*) from public.reports) = 1, 'RLS: only the reports of my zone';
end $$;
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'mr_paris'), 'hide_post', 'Contrefaçon manifeste')$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.moderate(gen_random_uuid(), 'hide_post', 'Contrefaçon manifeste')$q$, 'REPORT_NOT_FOUND');
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'mr_lyon'), 'hide_post', '   ')$q$, 'REASON_REQUIRED');
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'mr_lyon'), 'delete_message', 'Message insultant')$q$, 'INVALID_ACTION');
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'mr_lyon'), 'unhide_post', 'Rétablir sans raison')$q$, 'INVALID_ACTION');
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'mr_lyon'), 'suspend_shop', 'Arnaques répétées')$q$, 'INVALID_DURATION');
insert into public.test_ids select 'ma_hide', public.moderate((select v from public.test_ids where k = 'mr_lyon'), 'hide_post', 'Annonce trompeuse : prix irréaliste.');
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'mr_lyon'), 'ignore')$q$, 'REPORT_ALREADY_HANDLED');
do $$ declare h jsonb := public.moderation_history();
begin
  assert jsonb_array_length(public.moderation_queue()) = 0, 'the queue is empty once handled';
  assert jsonb_array_length(h) = 1 and (h->0->>'active')::boolean and (h->0->>'mine')::boolean and h->0->>'action' = 'hide_post' and h->0->>'post_title' is not null, 'journal: ' || h::text;
end $$;
reset role;
do $$ declare v_post uuid := (select v from public.test_ids where k = 'm_lyon'); v_action uuid := (select v from public.test_ids where k = 'ma_hide');
begin
  assert (select visibility from public.posts where id = v_post) = 'hidden_by_moderation', 'post hidden';
  assert (select status = 'handled' and action_id = v_action and handled_by = '00000000-0000-0000-0000-000000000001' from public.reports where id = (select v from public.test_ids where k = 'mr_lyon')), 'report closed';
  assert (select reports_closed = 1 and target_user_id = '00000000-0000-0000-0000-000000000003' and department = '69' from public.moderation_actions where id = v_action), 'journal row';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and kind = 'moderation' and title = 'Publication masquée' and body = 'Annonce trompeuse : prix irréaliste.'
            and data->>'action_id' = v_action::text) = 1, 'the seller is told the reason';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000002' and kind = 'moderation' and title = 'Ton signalement a été traité') = 1, 'the reporter is told';
end $$;

-- the seller reads the decision (not who took it) and contests once
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.moderation_actions) = 0, 'a client sees no decision';
  assert (select count(*) from public.posts where id = (select v from public.test_ids where k = 'm_lyon')) = 0, 'a hidden post is gone for the others';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.appeal_action((select v from public.test_ids where k = 'ma_hide'), 'Ce n''est pas ma publication mais je conteste.')$q$, 'ACTION_NOT_FOUND');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.moderation_actions where reason like 'Annonce trompeuse%') = 1, 'the seller reads the decision about them';
  assert (select count(*) from public.posts where id = (select v from public.test_ids where k = 'm_lyon')) = 1, 'the author still sees the hidden post';
end $$;
select public.test_expect_error($q$select moderator_id from public.moderation_actions$q$, 'permission denied');
select public.test_expect_error($q$select public.appeal_action((select v from public.test_ids where k = 'ma_hide'), 'Non')$q$, 'APPEAL_TOO_SHORT');
select public.appeal_action((select v from public.test_ids where k = 'ma_hide'), 'Le prix est réel, c''est une promotion de lancement.');
select public.test_expect_error($q$select public.appeal_action((select v from public.test_ids where k = 'ma_hide'), 'Je conteste une deuxième fois.')$q$, 'ALREADY_APPEALED');
select public.test_expect_error($q$select public.decide_appeal((select v from public.test_ids where k = 'ma_hide'), 'overturned')$q$, 'NOT_ALLOWED');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_moderator":true,"is_admin":false,"mod_scope":"department","mod_zone":"69"}}', false);
select public.test_expect_error($q$select public.decide_appeal((select v from public.test_ids where k = 'ma_hide'), 'overturned')$q$, 'NOT_ALLOWED');
do $$ declare h jsonb := public.moderation_history();
begin
  assert h->0->>'appeal_status' = 'appealed' and h->0->>'appeal_text' like 'Le prix est réel%', 'the moderator reads the appeal';
end $$;
-- an admin (rights read from the table, whatever the token says) accepts the appeal
reset role;
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-000000000001';
delete from public.notifications;
set role authenticated;
select public.test_expect_error($q$select public.decide_appeal((select v from public.test_ids where k = 'ma_hide'), 'appealed')$q$, 'INVALID_ACTION');
select public.decide_appeal((select v from public.test_ids where k = 'ma_hide'), 'overturned', 'Promotion vérifiée, toutes nos excuses.');
select public.test_expect_error($q$select public.decide_appeal((select v from public.test_ids where k = 'ma_hide'), 'upheld')$q$, 'NOTHING_TO_APPEAL');
reset role;
do $$ declare v_action uuid := (select v from public.test_ids where k = 'ma_hide');
begin
  assert (select visibility from public.posts where id = (select v from public.test_ids where k = 'm_lyon')) = 'visible', 'post back after an accepted appeal';
  assert (select appeal_status = 'overturned' and reverted_at is not null and appeal_decided_by = '00000000-0000-0000-0000-000000000001' from public.moderation_actions where id = v_action), 'appeal settled';
  assert (select count(*) from public.moderation_actions where reverts_action_id = v_action and action = 'unhide_post') = 1, 'the lift is in the journal';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title = 'Publication rétablie' and body = 'Promotion vérifiée, toutes nos excuses.') = 1, 'the seller is told';
end $$;
update public.profiles set is_admin = false where id = '00000000-0000-0000-0000-000000000001';

-- suspension: the seller can neither publish nor write, the shop disappears, then everything comes back
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'mr_shop', public.report_target('shop', (select id from public.shops where slug = 'sweetcakes'), 'scam');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_moderator":true,"is_admin":false,"mod_scope":"department","mod_zone":"69"}}', false);
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'mr_shop'), 'hide_post', 'Pas une publication')$q$, 'INVALID_ACTION');
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'mr_shop'), 'suspend_shop', 'Arnaques répétées', 0)$q$, 'INVALID_DURATION');
insert into public.test_ids select 'ma_susp', public.moderate((select v from public.test_ids where k = 'mr_shop'), 'suspend_shop', 'Plusieurs arnaques signalées.', 7);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Publication pendant la suspension', array['00000000-0000-0000-0000-000000000003/a.jpg']))$q$, 'ACCOUNT_SUSPENDED');
select public.test_expect_error($q$select public.send_message((select v from public.test_ids where k = 'm_conv'), 'Je réponds quand même', null)$q$, 'ACCOUNT_SUSPENDED');
do $$ begin
  assert (select status from public.shops where slug = 'sweetcakes') = 'suspended', 'the owner sees the shop as suspended';
  assert (select count(*) from public.moderation_actions where action = 'suspend_shop' and suspended_until > now() + interval '6 days') = 1, 'the owner reads the suspension';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.shops where slug = 'sweetcakes') = 0, 'a suspended shop is not visible';
  assert (select count(*) from public.posts p where p.author_id = '00000000-0000-0000-0000-000000000003') = 0, 'nor are its posts';
end $$;
reset role;
do $$ begin
  assert (select suspended_until between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour' from public.profiles where id = '00000000-0000-0000-0000-000000000003'), 'suspended for 7 days';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title like 'Compte suspendu jusqu’au %' and body = 'Plusieurs arnaques signalées.') = 1, 'suspension notified';
  assert private.lift_suspensions() = 0, 'nothing to lift before the date';
  update public.profiles set suspended_until = now() - interval '1 minute' where id = '00000000-0000-0000-0000-000000000003';
  assert private.lift_suspensions() = 1, 'the suspension ends at its date';
  assert (select status from public.shops where slug = 'sweetcakes') = 'active' and (select suspended_until from public.profiles where id = '00000000-0000-0000-0000-000000000003') is null, 'shop back';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title = 'Suspension terminée') = 1, 'end of suspension notified';
end $$;
-- a moderator lifts a suspension before its date
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'mr_shop2', public.report_target('shop', (select id from public.shops where slug = 'sweetcakes'), 'spam');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_moderator":true,"is_admin":false,"mod_scope":"department","mod_zone":"69"}}', false);
insert into public.test_ids select 'ma_susp2', public.moderate((select v from public.test_ids where k = 'mr_shop2'), 'suspend_shop', 'Récidive après une première suspension.', 30);
select public.test_expect_error($q$select public.revert_moderation((select v from public.test_ids where k = 'ma_susp2'), '')$q$, 'REASON_REQUIRED');
select public.revert_moderation((select v from public.test_ids where k = 'ma_susp2'), 'Erreur de notre part, toutes nos excuses.');
select public.test_expect_error($q$select public.revert_moderation((select v from public.test_ids where k = 'ma_susp2'), 'Une deuxième fois.')$q$, 'NOTHING_TO_REVERT');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.revert_moderation((select v from public.test_ids where k = 'ma_susp'), 'Je lève ma propre suspension.')$q$, 'NOT_ALLOWED');
do $$ begin
  assert (select status from public.shops where slug = 'sweetcakes') = 'active', 'suspension lifted by the moderator';
  assert (select count(*) from public.moderation_actions where action = 'unsuspend_shop') = 1, 'the owner reads the lift';
end $$;

-- a reported message is hidden for the other person, the sender is told
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'mr_msg', public.report_target('message', (select v from public.test_ids where k = 'm_msg'), 'harassment');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_moderator":true,"is_admin":false,"mod_scope":"department","mod_zone":"69"}}', false);
do $$ declare q jsonb := public.moderation_queue();
begin
  assert jsonb_array_length(q) = 1 and q->0->>'target_type' = 'message' and q->0->'message'->>'body' = 'Message à signaler' and q->0->'user'->>'id' = '00000000-0000-0000-0000-000000000003', 'reported message in the queue: ' || q::text;
  assert jsonb_array_length(q->0->'past_actions') >= 2, 'past decisions about the same person';
  assert not private.is_reported_media('nothing/here.jpg'), 'no access to photos that are not reported';
end $$;
select public.moderate((select v from public.test_ids where k = 'mr_msg'), 'delete_message', 'Propos insultants envers un client.');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.messages where id = (select v from public.test_ids where k = 'm_msg')) = 0, 'hidden message gone for the other person';
  assert (select last_message_preview from public.conversations where id = (select v from public.test_ids where k = 'm_conv')) = 'Message masqué', 'conversation preview cleaned';
end $$;

-- automatic entries: keyword to check (Paris), post hidden after several reports (Lyon)
reset role;
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-000000000001';
delete from public.notifications;
insert into private.job_queue (kind, payload) values ('keyword_flag', jsonb_build_object('post_id', (select v from public.test_ids where k = 'm_paris'), 'term', 'réplique'));
do $$ begin
  assert private.process_job_queue() = 1 and (select count(*) from private.job_queue where last_error is not null) = 0, 'keyword flag processed';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'mr_auto', public.report_target('post', (select v from public.test_ids where k = 'm_lyon'), 'spam');
reset role;
update public.posts set visibility = 'hidden_by_moderation' where id = (select v from public.test_ids where k = 'm_lyon');
insert into private.job_queue (kind, payload) values ('post_auto_hidden', jsonb_build_object('post_id', (select v from public.test_ids where k = 'm_lyon'), 'reports', 5));
do $$ begin
  assert private.process_job_queue() = 1 and (select count(*) from private.job_queue where last_error is not null) = 0, 'automatic hide processed';
  assert (select count(*) from public.moderation_actions where moderator_id is null and action = 'hide_post' and post_id = (select v from public.test_ids where k = 'm_lyon')) = 1, 'automatic hide in the journal';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title = 'Publication masquée' and body like 'Publication masquée automatiquement après 5 signalements%') = 1, 'automatic hide notified';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_moderator":true,"is_admin":true,"mod_scope":"department","mod_zone":"69"}}', false);
do $$ declare q jsonb := public.moderation_queue(); v_flag jsonb;
begin
  assert jsonb_array_length(q) = 2, 'an admin sees every zone: the Paris post (user report + automatic flag in one entry) and the Lyon post, got ' || jsonb_array_length(q);
  select x into v_flag from jsonb_array_elements(q) x where x->'shop'->>'slug' = 'drip_vintage';
  assert (v_flag->>'has_flag')::boolean and (v_flag->>'count')::int = 2 and (v_flag->>'reporters')::int = 1, 'entry with an automatic flag: ' || v_flag::text;
end $$;
reset role;
do $$ begin
  -- the Paris post has one entry holding the user report and the automatic flag
  assert (select count(*) from public.reports where post_id = (select v from public.test_ids where k = 'm_paris') and status = 'open') = 2, 'user report + automatic flag on the same post';
  assert (select count(*) from public.reports where reporter_id is null and details = 'Mot-clé à vérifier : réplique') = 1, 'automatic flag';
end $$;
set role authenticated;
select public.moderate((select v from public.test_ids where k = 'mr_auto'), 'ignore');
select public.moderate((select v from public.test_ids where k = 'mr_paris'), 'warn', 'Merci de préciser que l''article est une réplique.');
reset role;
do $$ begin
  assert (select visibility from public.posts where id = (select v from public.test_ids where k = 'm_lyon')) = 'visible', 'ignored: the automatically hidden post is back';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title = 'Publication rétablie') = 1, 'and its seller is told';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000004' and title = 'Ton signalement a été traité' and body like 'Après vérification%') = 1, 'ignored: the reporter is told';
  assert (select count(*) from public.reports where post_id = (select v from public.test_ids where k = 'm_paris') and status = 'open') = 0, 'the warning closed the report and the flag';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000004' and title = 'Avertissement de la modération') = 1, 'warning notified';
  assert (select count(*) from public.notifications where user_id is null) = 0, 'no notification for the automatic flag';
end $$;
update public.profiles set is_admin = false, is_moderator = false, moderation_scope = null, moderation_zone = null where id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_moderator":true,"is_admin":false,"mod_scope":"department","mod_zone":"69"}}', false);
select public.test_expect_error($q$select public.moderation_queue()$q$, 'NOT_ALLOWED');

-- 0021: shops of the moment. User 2 (Lyon) looks at the ranking; sweetcakes is in Lyon, drip_vintage in Paris.
reset role;
delete from public.blocks; delete from public.shop_stats_daily;
insert into public.shop_stats_daily (shop_id, day, views, messages, new_followers) select id, private.paris_today() - 1, 10, 1, 1 from public.shops where slug = 'sweetcakes';      -- 10 + 3 + 5 = 18
insert into public.shop_stats_daily (shop_id, day, views, messages, new_followers) select id, private.paris_today() - 10, 5000, 0, 0 from public.shops where slug = 'sweetcakes';   -- too old: ignored
insert into public.shop_stats_daily (shop_id, day, views, messages, new_followers) select id, private.paris_today() - 2, 40, 0, 0 from public.shops where slug = 'drip_vintage';     -- 40
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ declare r record;
begin
  select * into r from public.top_shops() where rank = 1;
  assert r.slug = 'drip_vintage' and r.city_name = 'Paris' and not r.following, 'the most active shop of the week is first, got ' || coalesce(r.slug, 'nothing');
  select * into r from public.top_shops() where slug = 'sweetcakes';
  assert r.rank = 2 and r.new_followers = 1 and r.following and r.posts_count > 0, 'second shop, old activity ignored: rank ' || r.rank;
  assert (select count(*) from public.top_shops(null, null, 69123, 30) where slug = 'drip_vintage') = 0, 'near Lyon: no Paris shop';
  assert (select rank from public.top_shops(null, null, 69123, 30) where slug = 'sweetcakes') = 1, 'near Lyon: the Lyon shop is first';
  assert (select count(*) from public.top_shops(p_limit => 1)) = 1, 'limit';
  perform public.block_user('00000000-0000-0000-0000-000000000004');
  assert (select count(*) from public.top_shops() where slug = 'drip_vintage') = 0, 'a blocked seller is not ranked';
  perform public.unblock_user('00000000-0000-0000-0000-000000000004');
end $$;
select public.test_expect_error($q$select * from public.shop_stats_daily$q$, 'permission denied');
reset role;
do $$ begin
  update public.shops set status = 'suspended' where slug = 'drip_vintage';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', true);
  assert (select count(*) from public.top_shops() where slug = 'drip_vintage') = 0, 'a suspended shop is not ranked';
  update public.shops set status = 'active' where slug = 'drip_vintage';
end $$;

-- 0051: « À la une » on the home. Same activity as the ranking above (drip_vintage 40, sweetcakes 18); user 2 looks.
reset role;
do $$ declare r record; mine uuid;
begin
  -- the Paris posts get a picture: a card needs one
  insert into public.post_media (post_id, kind, position, storage_path, width, height)
  select p.id, 'image', 0, 'test/veste-' || p.id || '.jpg', 800, 1000 from public.posts p join public.shops s on s.id = p.shop_id
   where s.slug = 'drip_vintage' and not exists (select 1 from public.post_media m where m.post_id = p.id);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', true);
  select * into r from public.home_featured() where rank = 1;
  assert r.slug = 'drip_vintage' and r.city_name = 'Paris' and not r.following, 'featured: most active shop first, got ' || coalesce(r.slug, 'nothing');
  assert r.category_label is not null and jsonb_array_length(r.covers) between 1 and 3, 'featured: main category and up to 3 covers: ' || coalesce(r.covers::text, 'null');
  assert (r.covers -> 0 ->> 'post_id') is not null and (r.covers -> 0 ->> 'kind') in ('image', 'video'), 'featured: a cover names its post and its kind';
  assert not exists (select 1 from jsonb_array_elements(r.covers) c join public.posts p on p.id = (c ->> 'post_id')::uuid
                      where p.visibility <> 'visible' or p.deleted_at is not null or p.status <> 'available'), 'featured: covers are posts that can be seen';
  select * into r from public.home_featured() where slug = 'sweetcakes';
  assert r.rank = 2 and r.following, 'featured: second shop, followed: rank ' || coalesce(r.rank::text, 'none');
  assert (select count(*) from public.home_featured(null, null, 69123, 30) where slug = 'drip_vintage') = 0
     and (select rank from public.home_featured(null, null, 69123, 30) where slug = 'sweetcakes') = 1, 'featured stays around the place';
  assert (select count(*) from public.home_featured(p_limit => 1)) = 1, 'featured: limit';
  -- my own shop is never shown to me
  select owner_id into mine from public.shops where slug = 'sweetcakes';
  perform set_config('request.jwt.claims', json_build_object('sub', mine, 'role', 'authenticated', 'app_metadata', '{}'::json)::text, true);
  assert (select count(*) from public.home_featured() where slug = 'sweetcakes') = 0, 'featured: not my own shop';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', true);
  -- a shop whose posts cannot be seen has no card
  update public.posts set visibility = 'hidden_by_moderation' where shop_id = (select id from public.shops where slug = 'drip_vintage') and visibility = 'visible';
  assert (select count(*) from public.home_featured() where slug = 'drip_vintage') = 0, 'featured: no card without a visible post';
  update public.posts set visibility = 'visible' where shop_id = (select id from public.shops where slug = 'drip_vintage') and visibility = 'hidden_by_moderation';
  -- signed out: nothing
  perform set_config('request.jwt.claims', '', true);
  assert (select count(*) from public.home_featured()) = 0, 'featured: nothing without a session';
end $$;

-- 0022: admin. User 1 is an admin in the table; its token says nothing about it.
update public.profiles set is_admin = true, is_moderator = false, moderation_scope = null, moderation_zone = null where id = '00000000-0000-0000-0000-000000000001';
update public.profiles set suspended_until = null; update public.shops set status = 'active';
delete from public.notifications;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.admin_overview()$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_team()$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select * from public.admin_find_users('sweet')$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_set_moderator('00000000-0000-0000-0000-000000000002', 'all')$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_remove_moderator('00000000-0000-0000-0000-000000000002')$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select * from public.admin_settings()$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_update_setting('quota.free_daily', '5')$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select * from public.admin_categories()$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_save_category(null, 'Catégorie pirate')$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select * from public.admin_keywords()$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_add_keyword('mot pirate', 'block')$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_remove_keyword(1)$q$, 'NOT_ALLOWED');
do $$ declare n integer;
begin
  update public.app_settings set value = '9' where key = 'quota.free_daily';
  get diagnostics n = row_count;
  assert n = 0, 'RLS: a client changes no setting';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ declare o jsonb := public.admin_overview(); t jsonb;
begin
  assert (o->>'users')::int >= 4 and (o->>'shops')::int >= 2 and (o->>'sellers_active')::int >= 1 and o ? 'posts_today' and o->'revenue_month_cents' = 'null'::jsonb, 'overview: ' || o::text;
  assert (o->>'moderators')::int = 0 and (o->>'pending_appeals')::int >= 0 and (o->>'open_reports')::int >= 0, 'overview moderation numbers';
  assert (select count(*) from public.admin_find_users('SWEET') where username = 'sweetcakes') = 1, 'find a user by pseudo';
  assert (select count(*) from public.admin_find_users('s')) = 0, 'at least two characters';
  -- naming a moderator of the 69
  perform public.admin_set_moderator('00000000-0000-0000-0000-000000000002', 'department', '69');
  t := public.admin_team();
  assert (select count(*) from jsonb_array_elements(t) x where x->>'id' = '00000000-0000-0000-0000-000000000002' and x->>'moderation_scope' = 'department' and x->>'moderation_zone' = '69' and (x->>'is_moderator')::boolean) = 1, 'team: ' || t::text;
  assert (select count(*) from jsonb_array_elements(t) x where x->>'id' = '00000000-0000-0000-0000-000000000001' and (x->>'is_admin')::boolean) = 1, 'the admin is in the team';
  perform public.admin_set_moderator('00000000-0000-0000-0000-000000000002', 'city', '69123');
  assert (select x->>'zone_city' from jsonb_array_elements(public.admin_team()) x where x->>'id' = '00000000-0000-0000-0000-000000000002') = 'Lyon', 'city zone with its name';
  perform public.admin_set_moderator('00000000-0000-0000-0000-000000000002', 'all', 'ignored');
  assert (select x->'moderation_zone' from jsonb_array_elements(public.admin_team()) x where x->>'id' = '00000000-0000-0000-0000-000000000002') = 'null'::jsonb, 'all of France: no zone';
  assert (public.admin_overview()->>'moderators')::int = 1, 'one moderator';
end $$;
select public.test_expect_error($q$select public.admin_set_moderator('00000000-0000-0000-0000-000000000002', 'department', '99')$q$, 'INVALID_ZONE');
select public.test_expect_error($q$select public.admin_set_moderator('00000000-0000-0000-0000-000000000002', 'department')$q$, 'INVALID_ZONE');
select public.test_expect_error($q$select public.admin_set_moderator('00000000-0000-0000-0000-000000000002', 'city', 'lyon')$q$, 'INVALID_ZONE');
select public.test_expect_error($q$select public.admin_set_moderator('00000000-0000-0000-0000-000000000002', 'city', '1')$q$, 'INVALID_ZONE');
select public.test_expect_error($q$select public.admin_set_moderator(gen_random_uuid(), 'all')$q$, 'USER_NOT_FOUND');
-- the person named can moderate at once, with a token that still says nothing
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert jsonb_typeof(public.moderation_queue()) = 'array', 'the new moderator reads the queue';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000002' and title = 'Tu rejoins l’équipe de modération') = 1 and
         (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000002' and title = 'Ta zone de modération a changé') = 2, 'the person is told';
end $$;
select public.test_expect_error($q$select public.admin_set_moderator('00000000-0000-0000-0000-000000000003', 'all')$q$, 'NOT_ALLOWED');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.admin_remove_moderator('00000000-0000-0000-0000-000000000002');
select public.test_expect_error($q$select public.admin_remove_moderator('00000000-0000-0000-0000-000000000002')$q$, 'USER_NOT_FOUND');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.moderation_queue()$q$, 'NOT_ALLOWED');

-- settings: applied at once, and a wrong value cannot be stored
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.admin_update_setting('quota.free_daily', '2');
select public.admin_update_setting('features.video', 'true');
select public.admin_update_setting('pricing.pack_3', '"1,29 €"');
do $$ begin
  assert (select value from public.admin_settings() where key = 'quota.free_daily') = '2'::jsonb, 'setting stored';
  assert (select value from public.admin_settings() where key = 'pricing.pack_3') = '{"credits": 3, "display": "1,29 €", "rc_product": "bizz_pack_3"}'::jsonb, 'only the displayed price changes';
  assert (select count(*) from public.admin_settings()) >= 16, 'every setting is listed';
end $$;
select public.test_expect_error($q$select public.admin_update_setting('quota.free_daily', '"deux"')$q$, 'INVALID_SETTING');
select public.test_expect_error($q$select public.admin_update_setting('quota.free_daily', '2.5')$q$, 'INVALID_SETTING_VALUE');
select public.test_expect_error($q$select public.admin_update_setting('quota.free_daily', '999')$q$, 'INVALID_SETTING_VALUE');
select public.test_expect_error($q$select public.admin_update_setting('quota.post_expiry_days', '8')$q$, 'INVALID_SETTING_VALUE');
select public.test_expect_error($q$select public.admin_update_setting('quota.post_expiry_days', '0')$q$, 'INVALID_SETTING_VALUE');
select public.test_expect_error($q$select public.admin_update_setting('features.video', '1')$q$, 'INVALID_SETTING');
select public.test_expect_error($q$select public.admin_update_setting('quota.nope', '1')$q$, 'SETTING_NOT_FOUND');
select public.test_expect_error($q$select public.admin_update_setting('pricing.pack_3', '{"credits": 99, "display": "0,99 €", "rc_product": "bizz_pack_3"}')$q$, 'INVALID_SETTING');
select public.test_expect_error($q$select public.admin_update_setting('pricing.pack_3', '""')$q$, 'INVALID_SETTING_VALUE');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select free_daily from public.get_post_allowance()) = 2, 'the new free quota applies at the next call';
end $$;
-- the validation also covers a direct update allowed by the token
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_admin":true}}', false);
select public.test_expect_error($q$update public.app_settings set value = '"x"' where key = 'quota.free_daily'$q$, 'INVALID_SETTING');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.admin_update_setting('quota.free_daily', '1');
select public.admin_update_setting('features.video', 'false');
select public.admin_update_setting('pricing.pack_3', '"0,99 €"');

-- categories
do $$ declare v_id smallint;
begin
  v_id := public.admin_save_category(null, '  Jeux vidéo ');
  assert (select slug = 'jeux_video' and label = 'Jeux vidéo' and icon = 'package' and is_active and posts = 0 from public.admin_categories() where id = v_id), 'category created';
  assert (select sort_order from public.categories where id = v_id) = (select max(sort_order) from public.categories), 'placed last';
  perform public.admin_save_category(v_id, 'Jeux et consoles', false, 3::smallint);
  assert (select label = 'Jeux et consoles' and not is_active and sort_order = 3 and slug = 'jeux_video' from public.admin_categories() where id = v_id), 'category updated, slug kept';
  insert into public.test_ids values ('cat', gen_random_uuid());
  perform set_config('test.cat', v_id::text, false);
end $$;
select public.test_expect_error($q$select public.admin_save_category(null, 'jeux ET consoles')$q$, 'CATEGORY_EXISTS');
select public.test_expect_error($q$select public.admin_save_category(null, 'x')$q$, 'INVALID_LABEL');
select public.test_expect_error($q$select public.admin_save_category(null, '!!!')$q$, 'INVALID_LABEL');
select public.test_expect_error($q$select public.admin_save_category(9999::smallint, 'Introuvable')$q$, 'CATEGORY_NOT_FOUND');

-- keywords
do $$ declare v_id integer;
begin
  v_id := public.admin_add_keyword('  Faux   Billets ', 'block');
  assert (select term = 'faux billets' and severity = 'block' from public.admin_keywords() where id = v_id), 'keyword added, cleaned';
  perform set_config('test.kw', v_id::text, false);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Vends faux billets de collection', array['00000000-0000-0000-0000-000000000003/a.jpg']))$q$, 'FORBIDDEN_CONTENT');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ declare v_id integer := current_setting('test.kw')::integer;
begin
  assert public.admin_add_keyword('faux billets', 'flag') = v_id, 'same keyword: its severity changes';
  assert (select severity from public.admin_keywords() where id = v_id) = 'flag', 'severity changed';
  perform public.admin_remove_keyword(v_id);
  assert (select count(*) from public.admin_keywords() where id = v_id) = 0, 'keyword removed';
end $$;
select public.test_expect_error($q$select public.admin_remove_keyword(current_setting('test.kw')::integer)$q$, 'KEYWORD_NOT_FOUND');
select public.test_expect_error($q$select public.admin_add_keyword('a', 'block')$q$, 'INVALID_KEYWORD');
select public.test_expect_error($q$select public.admin_add_keyword('contrefaçon', 'interdit')$q$, 'INVALID_KEYWORD');
reset role;
update public.profiles set is_admin = false where id = '00000000-0000-0000-0000-000000000001';

-- 0025: every publication is validated before going online. User 1 = moderator of the 69, user 3 = seller in Lyon.
update public.app_settings set value = 'true' where key = 'moderation.review_required';
update public.app_settings set value = '12' where key = 'showcase.max_items';   -- an earlier test lowered it
delete from public.notifications; delete from private.job_queue; delete from public.reports; delete from public.moderation_actions;
update public.profiles set is_moderator = true, is_admin = false, moderation_scope = 'department', moderation_zone = '69' where id = '00000000-0000-0000-0000-000000000001';
do $$ begin perform private.grant_post_credits('00000000-0000-0000-0000-000000000003', 20, 'admin', 'review tests'); end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'rv1', public.create_post(public.test_post_payload('Tarte aux fraises de saison', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{}'));
insert into public.test_ids select 'rv_sc', public.create_post(public.test_post_payload('Sablés pur beurre en sachet', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"showcase": true}'));
do $$ begin
  assert (select visibility = 'pending_review' and approved_at is null and reviewed_at is null from public.posts where id = (select v from public.test_ids where k = 'rv1')), 'a new publication waits for validation';
  assert (select visibility = 'pending_review' and is_showcase from public.posts where id = (select v from public.test_ids where k = 'rv_sc')), 'a showcase article waits too';
  assert (select count(*) from public.posts where id in ((select v from public.test_ids where k = 'rv1'), (select v from public.test_ids where k = 'rv_sc'))) = 2, 'the author sees their pending posts';
end $$;
select public.test_expect_error($q$select public.review_post((select v from public.test_ids where k = 'rv1'), true)$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.moderation_review_queue()$q$, 'NOT_ALLOWED');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.posts where id in ((select v from public.test_ids where k = 'rv1'), (select v from public.test_ids where k = 'rv_sc'))) = 0, 'nobody else sees a post waiting for validation';
  assert (select count(*) from public.post_media where post_id = (select v from public.test_ids where k = 'rv1')) = 0, 'nor its photos';
  assert not exists (select 1 from public.feed('for_you', 30) f where f.id = (select v from public.test_ids where k = 'rv1')), 'not in the feed';
  assert not exists (select 1 from public.search_posts('Tarte aux fraises de saison') r where r.id = (select v from public.test_ids where k = 'rv1')), 'not in search';
end $$;
reset role;
-- a Paris post waiting too, out of the zone of the moderator
update public.posts set visibility = 'pending_review', approved_at = null where id = (select v from public.test_ids where k = 'm_paris');
do $$ begin
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000001' and title = 'Publication à valider' and data->>'review' = 'true') = 1, 'the moderator of the zone is told once, not once per post';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003') = 0, 'the author is not told about their own post';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ declare q jsonb := public.moderation_review_queue(); x jsonb;
begin
  assert jsonb_array_length(q) = 2, 'two posts of the 69 to validate, got ' || jsonb_array_length(q);
  x := q->0;
  assert x->>'title' = 'Tarte aux fraises de saison' and x->'shop'->>'slug' = 'sweetcakes' and x->>'city' = 'Lyon' and jsonb_array_length(x->'media') = 1
         and not (x->>'was_online')::boolean and not (x->>'is_showcase')::boolean and x->>'category' is not null, 'queue entry: ' || x::text;
  assert (q->1->>'is_showcase')::boolean, 'oldest first, showcase article included';
end $$;
select public.test_expect_error($q$select public.review_post((select v from public.test_ids where k = 'm_paris'), true)$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.review_post(gen_random_uuid(), true)$q$, 'POST_NOT_FOUND');
select public.test_expect_error($q$select public.review_post((select v from public.test_ids where k = 'rv1'), false)$q$, 'REASON_REQUIRED');
select public.test_expect_error($q$select public.review_post((select v from public.test_ids where k = 'rv1'), false, 'non')$q$, 'REASON_REQUIRED');
select public.review_post((select v from public.test_ids where k = 'rv1'), false, 'Photo floue : on ne voit pas le gâteau.');
select public.test_expect_error($q$select public.review_post((select v from public.test_ids where k = 'rv1'), true)$q$, 'REVIEW_NOT_PENDING');
reset role;
do $$ begin
  assert (select visibility = 'rejected' and review_reason = 'Photo floue : on ne voit pas le gâteau.' and reviewed_by = '00000000-0000-0000-0000-000000000001' and approved_at is null from public.posts where id = (select v from public.test_ids where k = 'rv1')), 'refused';
  assert (select count(*) from public.moderation_actions where post_id = (select v from public.test_ids where k = 'rv1') and action = 'remove_post' and target_user_id = '00000000-0000-0000-0000-000000000003' and department = '69') = 1, 'the refusal is in the journal';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title = 'Publication refusée' and body = 'Photo floue : on ne voit pas le gâteau.') = 1, 'the seller is told why';
end $$;
-- the seller corrects the post: it is submitted again, for free
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ declare v_credits integer := (select credits from public.get_post_allowance()); v_used integer := (select used_today from public.get_post_allowance());
begin
  assert (select visibility = 'rejected' and review_reason is not null from public.posts where id = (select v from public.test_ids where k = 'rv1')), 'the author reads the refusal';
  perform public.update_post((select v from public.test_ids where k = 'rv1'), public.test_post_payload('Tarte aux fraises de saison', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"description": "Photo refaite en pleine lumière."}'));
  assert (select visibility from public.posts where id = (select v from public.test_ids where k = 'rv1')) = 'pending_review', 'a corrected post is submitted again';
  assert (select credits = v_credits and used_today = v_used from public.get_post_allowance()), 'submitting again costs nothing';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select x->>'last_refusal' from jsonb_array_elements(public.moderation_review_queue()) x where x->>'id' = (select v from public.test_ids where k = 'rv1')::text) like 'Photo floue%', 'the moderator sees it was refused before';
end $$;
select public.review_post((select v from public.test_ids where k = 'rv1'), true);
select public.review_post((select v from public.test_ids where k = 'rv_sc'), true, 'un motif est ignoré pour une validation');
reset role;
do $$ declare p public.posts; s public.posts;
begin
  select * into p from public.posts where id = (select v from public.test_ids where k = 'rv1');
  select * into s from public.posts where id = (select v from public.test_ids where k = 'rv_sc');
  assert p.visibility = 'visible' and p.review_reason is null and p.approved_at is not null and p.published_at >= now() - interval '5 seconds' and p.bumped_at = p.published_at, 'validated: online, dated from the validation';
  assert p.expires_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour', 'its 7 days start at the validation';
  assert s.visibility = 'visible' and s.expires_at > now() + interval '50 years', 'a validated showcase article keeps no expiry';
  assert (select count(*) from private.job_queue where kind = 'search_alert_match' and payload->>'post_id' = p.id::text) = 2, 'search alerts are queued again at the validation';
  assert (select count(*) from private.job_queue where kind = 'search_alert_match' and payload->>'post_id' = s.id::text) = 0, 'never for a showcase article';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title = 'Publication validée' and data->>'post_id' = p.id::text) = 1
     and (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title = 'Article validé') = 1, 'the seller is told';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.posts where id = (select v from public.test_ids where k = 'rv1')) = 1 and exists (select 1 from public.search_posts('Tarte aux fraises de saison') r where r.id = (select v from public.test_ids where k = 'rv1')), 'once validated, everybody sees it';
end $$;
-- editing an online post: the price alone changes nothing, the text sends it back to validation
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ declare v_published timestamptz := (select published_at from public.posts where id = (select v from public.test_ids where k = 'rv1'));
begin
  perform public.update_post((select v from public.test_ids where k = 'rv1'), public.test_post_payload('Tarte aux fraises de saison', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"description": "Photo refaite en pleine lumière.", "price_cents": 4200}'));
  assert (select visibility = 'visible' and price_cents = 4200 from public.posts where id = (select v from public.test_ids where k = 'rv1')), 'a new price does not need a validation';
  perform public.update_post((select v from public.test_ids where k = 'rv1'), public.test_post_payload('Tarte aux fraises et à la crème', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{"description": "Photo refaite en pleine lumière.", "price_cents": 4200}'));
  assert (select visibility = 'pending_review' and published_at = v_published from public.posts where id = (select v from public.test_ids where k = 'rv1')), 'a new title goes back to validation';
  perform set_config('test.published', v_published::text, false);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  -- (with an empty token the moderator reads the queue through the function, not the table)
  assert (select (x->>'was_online')::boolean from jsonb_array_elements(public.moderation_review_queue()) x where x->>'id' = (select v from public.test_ids where k = 'rv1')::text), 'the moderator sees it was already online';
  perform public.review_post((select v from public.test_ids where k = 'rv1'), true);
end $$;
reset role;
do $$ begin
  assert (select visibility = 'visible' and published_at = current_setting('test.published')::timestamptz from public.posts where id = (select v from public.test_ids where k = 'rv1')), 'validated again: it keeps its date';
end $$;
set role authenticated;
-- a refusal can be contested; an admin who accepts puts the post online
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'rv2', public.create_post(public.test_post_payload('Cookies géants aux trois chocolats', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{}'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.review_post((select v from public.test_ids where k = 'rv2'), false, 'Prix incohérent avec la description.');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
select public.appeal_action((select id from public.moderation_actions where post_id = (select v from public.test_ids where k = 'rv2') and action = 'remove_post'), 'Le prix est pour le lot de douze, c''est écrit dans la description.');
reset role;
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-000000000001';
insert into public.test_ids select 'rv2_action', id from public.moderation_actions where post_id = (select v from public.test_ids where k = 'rv2') and action = 'remove_post';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.decide_appeal((select v from public.test_ids where k = 'rv2_action'), 'overturned', 'Vu, la description est claire.');
do $$ begin
  assert (select visibility = 'visible' and approved_at is not null from public.posts where id = (select v from public.test_ids where k = 'rv2')), 'accepted appeal: the refused post goes online';
  assert (public.admin_overview()->>'pending_reviews')::int = 1, 'admin overview counts what waits (the Paris post)';
  assert jsonb_array_length(public.moderation_review_queue()) = 1, 'an admin sees every zone';
end $$;
-- an admin publishes without waiting; with the setting off, everybody does
insert into public.test_ids select 'rv_paris_ok', (select v from public.test_ids where k = 'm_paris');
select public.review_post((select v from public.test_ids where k = 'm_paris'), true);
reset role;
update public.profiles set is_admin = false, is_moderator = false, moderation_scope = null, moderation_zone = null where id = '00000000-0000-0000-0000-000000000001';
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-000000000003';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ declare v_id uuid := public.create_post(public.test_post_payload('Brownie maison du jour', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{}'));
begin
  assert (select visibility = 'visible' and approved_at is not null from public.posts where id = v_id), 'an admin''s own publication goes online directly';
end $$;
reset role;
update public.profiles set is_admin = false where id = '00000000-0000-0000-0000-000000000003';
update public.app_settings set value = 'false' where key = 'moderation.review_required';
set role authenticated;
do $$ declare v_id uuid := public.create_post(public.test_post_payload('Madeleines au miel de lavande', array['00000000-0000-0000-0000-000000000003/a.jpg'], '{}'));
begin
  assert (select visibility = 'visible' and approved_at is not null from public.posts where id = v_id), 'validation switched off: online at once';
end $$;
reset role;

-- 0027: reviews. User 2 already exchanged messages with "sweetcakes" (user 3); user 4 never wrote to it.
delete from public.notifications; delete from public.reports; delete from public.moderation_actions; delete from public.blocks;
update public.profiles set is_moderator = true, is_admin = false, moderation_scope = 'department', moderation_zone = '69' where id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert public.review_status((select id from public.shops where slug = 'sweetcakes'))->>'reason' = 'own_shop', 'nobody reviews their own shop';
end $$;
select public.test_expect_error($q$select public.save_review((select id from public.shops where slug = 'sweetcakes'), 5, 'Je suis le meilleur')$q$, 'CANNOT_REVIEW_OWN');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert public.review_status((select id from public.shops where slug = 'sweetcakes')) = '{"can_review": false, "reason": "no_message", "review": null}'::jsonb, 'never wrote: cannot review';
end $$;
select public.test_expect_error($q$select public.save_review((select id from public.shops where slug = 'sweetcakes'), 5, 'Top')$q$, 'REVIEW_NEEDS_EXCHANGE');
insert into public.test_ids select 'rev_conv', public.start_conversation((select id from public.shops where slug = 'sweetcakes'), null, 'text', 'Bonjour, vous livrez à Paris ?');
do $$ begin
  assert public.review_status((select id from public.shops where slug = 'sweetcakes'))->>'reason' = 'no_reply', 'wrote, but the shop has not answered yet';
end $$;
select public.test_expect_error($q$select public.save_review((select id from public.shops where slug = 'sweetcakes'), 5, 'Top')$q$, 'REVIEW_NEEDS_EXCHANGE');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
select public.send_message((select v from public.test_ids where k = 'rev_conv'), 'Oui, en point relais.', null);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.save_review((select id from public.shops where slug = 'sweetcakes'), 6, 'Trop bien')$q$, 'INVALID_RATING');
select public.test_expect_error($q$select public.save_review((select id from public.shops where slug = 'sweetcakes'), 0)$q$, 'INVALID_RATING');
select public.test_expect_error($q$select public.save_review((select id from public.shops where slug = 'sweetcakes'), 4, repeat('a', 501))$q$, 'REVIEW_TOO_LONG');
select public.test_expect_error($q$select public.save_review((select id from public.shops where slug = 'sweetcakes'), 1, 'Il vend des armes de collection')$q$, 'FORBIDDEN_CONTENT');
select public.test_expect_error($q$select public.save_review(gen_random_uuid(), 4)$q$, 'SHOP_NOT_FOUND');
insert into public.test_ids select 'rev2', public.save_review((select id from public.shops where slug = 'sweetcakes'), 4, '  Très bon gâteau, livré à l''heure.  ');
do $$ declare st jsonb := public.review_status((select id from public.shops where slug = 'sweetcakes'));
begin
  assert (select rating_avg = 4.00 and rating_count = 1 from public.shops where slug = 'sweetcakes'), 'the average follows the first review';
  assert (st->>'can_review')::boolean and st->'review'->>'body' = 'Très bon gâteau, livré à l''heure.' and (st->'review'->>'editable')::boolean, 'my review: ' || st::text;
  assert public.save_review((select id from public.shops where slug = 'sweetcakes'), 2) = (select v from public.test_ids where k = 'rev2'), 'one review per person: saving again changes it';
  assert (select rating_avg = 2.00 and rating_count = 1 from public.shops where slug = 'sweetcakes'), 'the average follows the change';
  assert (select body is null and rating = 2 from public.reviews where id = (select v from public.test_ids where k = 'rev2')), 'comment removed';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'rev4', public.save_review((select id from public.shops where slug = 'sweetcakes'), 5, 'Parfait.');
do $$ begin
  assert (select rating_avg = 3.50 and rating_count = 2 from public.shops where slug = 'sweetcakes'), 'average of two reviews';
  assert (select count(*) from public.shop_reviews((select id from public.shops where slug = 'sweetcakes'))) = 2 and (select count(*) from public.shop_reviews((select id from public.shops where slug = 'sweetcakes')) where mine) = 1, 'reviews listed';
  assert (select author_name from public.shop_reviews((select id from public.shops where slug = 'sweetcakes')) where mine) = 'Karim', 'with the name of who wrote them';
end $$;
-- 0062: the shop answers a review; only its owner can, the author is told once
select public.test_expect_error($q$select public.reply_to_review((select v from public.test_ids where k = 'rev4'), 'Merci à moi-même')$q$, 'NOT_ALLOWED');
select set_config('request.jwt.claims', json_build_object('sub', (select owner_id from public.shops where slug = 'sweetcakes'), 'role', 'authenticated', 'app_metadata', json_build_object())::text, false);
select public.test_expect_error($q$select public.reply_to_review(gen_random_uuid(), 'Merci')$q$, 'REVIEW_NOT_FOUND');
select public.test_expect_error($q$select public.reply_to_review((select v from public.test_ids where k = 'rev4'), repeat('a', 501))$q$, 'REVIEW_TOO_LONG');
select public.test_expect_error($q$select public.reply_to_review((select v from public.test_ids where k = 'rev4'), 'Je vends aussi des armes de collection')$q$, 'FORBIDDEN_CONTENT');
select public.reply_to_review((select v from public.test_ids where k = 'rev4'), '  Merci Karim, à bientôt !  ');
select public.reply_to_review((select v from public.test_ids where k = 'rev4'), 'Merci Karim, à très bientôt !');
do $$ declare r record; begin
  select * into r from public.shop_reviews((select id from public.shops where slug = 'sweetcakes')) x where x.id = (select v from public.test_ids where k = 'rev4');
  assert r.reply = 'Merci Karim, à très bientôt !' and r.replied_at is not null, 'the answer is listed with the review, in its last wording';
  assert (select count(*) from public.shop_reviews((select id from public.shops where slug = 'sweetcakes')) x where x.reply is not null) = 1, 'the other review has no answer';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.notifications n where n.user_id = '00000000-0000-0000-0000-000000000004' and n.title like '%a répondu à ton avis') = 1, 'the author is told once, not again when the answer is reworded';
end $$;
set role authenticated;
select public.reply_to_review((select v from public.test_ids where k = 'rev4'), '   ');
do $$ begin
  assert (select reply is null and replied_at is null from public.shop_reviews((select id from public.shops where slug = 'sweetcakes')) x where x.id = (select v from public.test_ids where k = 'rev4')), 'an empty text removes the answer';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.delete_review((select v from public.test_ids where k = 'rev2'))$q$, 'REVIEW_NOT_FOUND');
reset role;
do $$ begin
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title = 'Nouvel avis : 4 sur 5') = 1 and
         (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000003' and title like 'Nouvel avis%') = 2, 'the seller is told about a new review, not about a change';
end $$;
update public.reviews set created_at = now() - interval '8 days' where id = (select v from public.test_ids where k = 'rev4');
set role authenticated;
select public.test_expect_error($q$select public.save_review((select id from public.shops where slug = 'sweetcakes'), 1, 'Je change d''avis')$q$, 'REVIEW_LOCKED');
select public.delete_review((select v from public.test_ids where k = 'rev4'));
do $$ begin
  assert (select rating_avg = 2.00 and rating_count = 1 from public.shops where slug = 'sweetcakes'), 'a deleted review leaves the average';
end $$;
insert into public.test_ids select 'rev4b', public.save_review((select id from public.shops where slug = 'sweetcakes'), 1, 'Arnaque totale, à fuir.');
-- the seller reports the review; a moderator hides it, then restores it
select public.test_expect_error($q$select public.report_target('review', (select v from public.test_ids where k = 'rev4b'), 'harassment')$q$, 'CANNOT_REPORT_OWN');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'rev_report', public.report_target('review', (select v from public.test_ids where k = 'rev4b'), 'harassment', 'Ce client n''a jamais commandé.');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ declare q jsonb := public.moderation_queue();
begin
  assert jsonb_array_length(q) = 1 and q->0->>'target_type' = 'review' and q->0->'review'->>'body' = 'Arnaque totale, à fuir.' and (q->0->'review'->>'rating')::int = 1
         and q->0->'user'->>'id' = '00000000-0000-0000-0000-000000000004' and q->0->'shop'->>'slug' = 'sweetcakes', 'reported review in the queue: ' || q::text;
end $$;
select public.test_expect_error($q$select public.moderate((select v from public.test_ids where k = 'rev_report'), 'hide_post', 'Pas une publication')$q$, 'INVALID_ACTION');
insert into public.test_ids select 'rev_action', public.moderate((select v from public.test_ids where k = 'rev_report'), 'hide_review', 'Accusation sans commande à l''appui.');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{}}', false);
do $$ declare st jsonb := public.review_status((select id from public.shops where slug = 'sweetcakes'));
begin
  assert st->'review'->>'visibility' = 'hidden_by_moderation' and not (st->'review'->>'editable')::boolean, 'its author sees it hidden';
  assert (select count(*) from public.shop_reviews((select id from public.shops where slug = 'sweetcakes'))) = 1, 'a hidden review is not listed';
  assert (select count(*) from public.moderation_actions where action = 'hide_review' and review_id = (select v from public.test_ids where k = 'rev4b')) = 1, 'its author reads the decision';
end $$;
select public.test_expect_error($q$select public.save_review((select id from public.shops where slug = 'sweetcakes'), 5, 'Finalement très bien')$q$, 'REVIEW_LOCKED');
reset role;
do $$ begin
  assert (select rating_avg = 2.00 and rating_count = 1 from public.shops where slug = 'sweetcakes'), 'a hidden review leaves the average';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000004' and title = 'Avis masqué' and body = 'Accusation sans commande à l''appui.') = 1, 'its author is told why';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.revert_moderation((select v from public.test_ids where k = 'rev_action'), 'Commande retrouvée, avis rétabli.');
reset role;
do $$ begin
  assert (select visibility from public.reviews where id = (select v from public.test_ids where k = 'rev4b')) = 'visible' and (select rating_avg = 1.50 and rating_count = 2 from public.shops where slug = 'sweetcakes'), 'restored review counts again';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000004' and title = 'Avis rétabli') = 1, 'restoration notified';
end $$;

-- 0027: referral. User 5 and user 6 are new sellers in Lyon; user 3 ("sweetcakes") is the referrer.
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-000000000005', '+33600000005', now()), ('00000000-0000-0000-0000-000000000006', '+33600000006', now());
insert into storage.objects (bucket_id, name, owner) values ('post-media', '00000000-0000-0000-0000-000000000005/a.jpg', '00000000-0000-0000-0000-000000000005'), ('post-media', '00000000-0000-0000-0000-000000000006/a.jpg', '00000000-0000-0000-0000-000000000006');
update public.app_settings set value = '3' where key = 'quota.referral_bonus';
delete from public.notifications; delete from public.post_credits;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated","app_metadata":{}}', false);
select public.complete_profile('filleul_cinq', 'Lina', 69123);
select public.open_shop('Les douceurs de Lina', p_offer_types => array['creation']::public.post_type[]);
select public.test_expect_error($q$select public.apply_referral('ZZZZZZZZ')$q$, 'REFERRAL_CODE_UNKNOWN');
select public.test_expect_error($q$select public.apply_referral('')$q$, 'REFERRAL_CODE_UNKNOWN');
select public.test_expect_error($q$select public.apply_referral((select referral_code from public.get_my_profile()))$q$, 'REFERRAL_OWN_CODE');
do $$ begin
  assert (public.my_referral()->>'can_apply')::boolean and public.my_referral()->>'referrer' is null and char_length(public.my_referral()->>'code') = 8, 'my code, nothing applied yet';
end $$;
reset role;
insert into public.test_ids values ('ref_code', gen_random_uuid());
do $$ begin perform set_config('test.code', (select referral_code from public.profiles where id = '00000000-0000-0000-0000-000000000003'), false); end $$;
set role authenticated;
select public.apply_referral(' ' || lower(current_setting('test.code')) || ' ');
select public.test_expect_error($q$select public.apply_referral(current_setting('test.code'))$q$, 'REFERRAL_ALREADY_SET');
do $$ declare m jsonb := public.my_referral();
begin
  assert m->>'referrer' = 'Sarah' and not (m->>'can_apply')::boolean and not (m->>'referrer_rewarded')::boolean, 'referrer set: ' || m::text;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ declare m jsonb := public.my_referral();
begin
  assert (m->>'invited')::int = 1 and (m->>'rewarded')::int = 0 and (m->>'credits_earned')::int = 0 and (m->>'bonus')::int = 3, 'referrer side before the first publication: ' || m::text;
end $$;
select public.test_expect_error($q$select public.apply_referral('ZZZZZZZZ')$q$, 'REFERRAL_TOO_LATE');
-- first publication of the referee (validation is off here: online at once): both get 3 publications
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'ref_post', public.create_post(public.test_post_payload('Cannelés bordelais par six', array['00000000-0000-0000-0000-000000000005/a.jpg']));
do $$ begin
  assert (select credits from public.get_post_allowance()) = 3, 'the referee gets the bonus';
  assert (public.my_referral()->>'referrer_rewarded')::boolean, 'reward recorded';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{}}', false);
do $$ declare m jsonb := public.my_referral();
begin
  assert (select credits from public.get_post_allowance()) = 3, 'the referrer gets the bonus';
  assert (m->>'rewarded')::int = 1 and (m->>'credits_earned')::int = 3, 'referrer side after: ' || m::text;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated","app_metadata":{}}', false);
select public.create_post(public.test_post_payload('Financiers aux amandes', array['00000000-0000-0000-0000-000000000005/a.jpg']));
reset role;
do $$ begin
  assert (select coalesce(sum(amount), 0) from public.post_credits where user_id = '00000000-0000-0000-0000-000000000003' and source = 'referral') = 3, 'only the first publication is rewarded';
  assert (select count(*) from public.notifications where kind = 'referral' and user_id in ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005')) = 2, 'both are told';
  assert (select body like 'Lina vient de publier%' from public.notifications where kind = 'referral' and user_id = '00000000-0000-0000-0000-000000000003'), 'the referrer learns who';
end $$;
-- with validation on, the bonus waits for the moderator; a showcase article never counts
update public.app_settings set value = 'true' where key = 'moderation.review_required';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000006","role":"authenticated","app_metadata":{}}', false);
select public.complete_profile('filleul_six', 'Noé', 69123);
select public.open_shop('Chez Noé', p_offer_types => array['object']::public.post_type[]);
select public.apply_referral(current_setting('test.code'));
insert into public.test_ids select 'ref_sc', public.create_post(public.test_post_payload('Granola maison en vitrine', array['00000000-0000-0000-0000-000000000006/a.jpg'], '{"showcase": true}'));
insert into public.test_ids select 'ref_post6', public.create_post(public.test_post_payload('Granola maison au miel', array['00000000-0000-0000-0000-000000000006/a.jpg']));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.review_post((select v from public.test_ids where k = 'ref_sc'), true);
reset role;
do $$ begin
  assert (select rewarded_at is null from public.referrals where referee_id = '00000000-0000-0000-0000-000000000006'), 'no bonus for a showcase article, nor while the publication waits';
end $$;
set role authenticated;
select public.review_post((select v from public.test_ids where k = 'ref_post6'), true);
reset role;
do $$ begin
  assert (select rewarded_at is not null from public.referrals where referee_id = '00000000-0000-0000-0000-000000000006'), 'bonus when the first publication is validated';
  assert (select coalesce(sum(amount), 0) from public.post_credits where user_id = '00000000-0000-0000-0000-000000000003' and source = 'referral') = 6 and
         (select coalesce(sum(amount), 0) from public.post_credits where user_id = '00000000-0000-0000-0000-000000000006' and source = 'referral') = 3, 'credits of the second referral';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.referrals) = 0, 'RLS: the referrals of others are not readable';
end $$;
reset role;
update public.app_settings set value = 'false' where key = 'moderation.review_required';
update public.profiles set is_moderator = false, moderation_scope = null, moderation_zone = null where id = '00000000-0000-0000-0000-000000000001';
-- ---------------------------------------------------------------------------
-- 0028. Video
-- ---------------------------------------------------------------------------
update public.app_settings set value = '10' where key = 'quota.free_daily';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (public.video_settings()->>'enabled')::boolean = false and (public.video_settings()->>'max_seconds')::int = 60, 'video is off by default';
end $$;
select public.test_expect_error($q$select public.video_event('up_1', null, null, 'ready')$q$, 'permission denied');
select public.test_expect_error($q$insert into public.video_uploads (upload_id, user_id) values ('up_x', '00000000-0000-0000-0000-000000000005')$q$, 'permission denied');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Tuto glaçage miroir en vidéo', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "up_1"}]}'))$q$, 'VIDEO_DISABLED');
reset role;
update public.app_settings set value = 'true' where key = 'features.video';
insert into public.video_uploads (upload_id, user_id) values ('up_1', '00000000-0000-0000-0000-000000000005'), ('up_2', '00000000-0000-0000-0000-000000000006'), ('up_3', '00000000-0000-0000-0000-000000000005');
set role authenticated;
do $$ begin
  assert (public.video_settings()->>'enabled')::boolean, 'video is on';
  assert (select count(*) from public.video_uploads) = 2, 'RLS: I only read my own uploads';
end $$;
-- a video must be my own upload; photos and a video do not mix
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Tuto glaçage miroir en vidéo', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "up_2"}]}'))$q$, 'INVALID_MEDIA');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Tuto glaçage miroir en vidéo', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "nope"}]}'))$q$, 'INVALID_MEDIA');
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Tuto glaçage miroir en vidéo', array[]::text[], '{"media": [{"kind": "image", "storage_path": "00000000-0000-0000-0000-000000000005/a.jpg"}, {"kind": "video", "mux_upload_id": "up_1"}]}'))$q$, 'INVALID_MEDIA');
insert into public.test_ids select 'vid_post', public.create_post(public.test_post_payload('Tuto glaçage miroir en vidéo', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "up_1", "width": 1080, "height": 1920}]}'));
select public.test_expect_error($q$select public.create_post(public.test_post_payload('La même vidéo une deuxième fois', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "up_1"}]}'))$q$, 'INVALID_MEDIA');
reset role;
do $$ declare m public.post_media; begin
  select * into m from public.post_media where post_id = (select v from public.test_ids where k = 'vid_post');
  assert m.kind = 'video' and m.mux_upload_id = 'up_1' and m.video_state = 'uploading' and m.storage_path is null and m.width = 1080, 'video media stored: ' || row_to_json(m)::text;
  -- validation is off here: the publication is online, but not shown while the video is not ready
  assert (select visibility from public.posts where id = m.post_id) = 'visible';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert not exists (select 1 from public.feed('for_you', 30) f where f.id = (select v from public.test_ids where k = 'vid_post')), 'not in the feed while the video is not ready';
  assert not exists (select 1 from public.search_posts('glaçage') f where f.id = (select v from public.test_ids where k = 'vid_post')), 'not in the search either';
end $$;
reset role;
-- Mux reports: asset created, then ready. An unknown upload is ignored. States never go back.
do $$ declare m public.post_media; begin
  assert public.video_event('unknown', 'as_0', null, 'processing') = false, 'unknown upload ignored';
  assert public.video_event('up_1', 'as_1', null, 'processing');
  select * into m from public.post_media where mux_upload_id = 'up_1';
  assert m.video_state = 'processing' and m.mux_asset_id = 'as_1', 'processing: ' || row_to_json(m)::text;
  assert public.video_event('', 'as_1', 'pb_1', 'ready', 31.5), 'found by its asset';
  select * into m from public.post_media where mux_upload_id = 'up_1';
  assert m.video_state = 'ready' and m.mux_playback_id = 'pb_1' and m.duration_s = 31.5, 'ready: ' || row_to_json(m)::text;
  perform public.video_event('up_1', 'as_1', null, 'processing');
  assert (select video_state from public.post_media where mux_upload_id = 'up_1') = 'ready', 'a late event does not move the state back';
  assert (select state from public.video_uploads where upload_id = 'up_1') = 'ready';
end $$;
set role authenticated;
do $$ declare r record; begin
  select * into r from public.feed('for_you', 30) f where f.id = (select v from public.test_ids where k = 'vid_post');
  assert found, 'in the feed once ready';
  assert r.media->0->>'kind' = 'video' and r.media->0->>'playback_id' = 'pb_1' and (r.media->0->>'duration_s')::numeric = 31.5 and r.media->0->>'storage_path' is null, 'feed media of a video: ' || r.media::text;
  select * into r from public.feed('for_you', 30) f where f.media->0->>'kind' = 'image' limit 1;
  assert found and r.media->0->>'storage_path' is not null and r.media->0->>'playback_id' is null, 'feed media of a photo unchanged';
  assert exists (select 1 from public.search_posts('glaçage') s where s.id = (select v from public.test_ids where k = 'vid_post') and s.media->0->>'kind' = 'video'), 'in the search once ready';
end $$;
reset role;
-- a video ready before the publication is written is used as it is
do $$ begin
  perform public.video_event('up_3', 'as_3', 'pb_3', 'ready', 12);
end $$;
update public.app_settings set value = 'true' where key = 'moderation.review_required';
update public.profiles set is_moderator = true, moderation_scope = 'all' where id = '00000000-0000-0000-0000-000000000001';
insert into public.video_uploads (upload_id, user_id) values ('up_4', '00000000-0000-0000-0000-000000000005');
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'vid_ready', public.create_post(public.test_post_payload('Montage du number cake en vidéo', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "up_3"}]}'));
insert into public.test_ids select 'vid_wait', public.create_post(public.test_post_payload('Décor en pâte à sucre en vidéo', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "up_4"}]}'));
reset role;
do $$ begin
  assert (select video_state = 'ready' and mux_playback_id = 'pb_3' from public.post_media where post_id = (select v from public.test_ids where k = 'vid_ready')), 'state copied from the upload';
end $$;
-- a moderator cannot put a publication online while its video is not ready
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.review_post((select v from public.test_ids where k = 'vid_ready'), true);
select public.test_expect_error($q$select public.review_post((select v from public.test_ids where k = 'vid_wait'), true)$q$, 'VIDEO_NOT_READY');
reset role;
-- a failed video: final, the author is told once, and it cannot be published again
do $$ begin
  perform public.video_event('up_4', 'as_4', null, 'errored', null, 'invalid input');
  perform public.video_event('up_4', 'as_4', 'pb_4', 'ready', 10);
  assert (select video_state from public.post_media where mux_upload_id = 'up_4') = 'errored', 'errored is final';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000005' and title = 'Vidéo refusée') = 1, 'author told once';
  assert (select visibility from public.posts where id = (select v from public.test_ids where k = 'vid_wait')) = 'pending_review';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Encore la vidéo ratée', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "up_4"}]}'))$q$, 'VIDEO_FAILED');
reset role;
update public.app_settings set value = 'false' where key in ('moderation.review_required', 'features.video');
update public.app_settings set value = '1' where key = 'quota.free_daily';
update public.profiles set is_moderator = false, moderation_scope = null, moderation_zone = null where id = '00000000-0000-0000-0000-000000000001';
-- ---------------------------------------------------------------------------
-- 0029. Arrondissements and delivery
-- ---------------------------------------------------------------------------
do $$ declare names text[]; begin
  select array_agg(c.name) into names from public.search_cities('lyon', 30) c;
  assert names[1] = 'Lyon' and names[2] = 'Lyon 1er' and names[10] = 'Lyon 9e' and array_length(names, 1) = 10, 'commune first, then its arrondissements in order: ' || names::text;
  assert (select count(*) from public.search_cities('paris', 30)) = 21, 'Paris + 20 arrondissements';
  assert (select count(*) from public.search_cities('marseille', 30)) = 17, 'Marseille + 16 arrondissements';
  assert (select c.name from public.search_cities('lyon 3') c limit 1) = 'Lyon 3e', 'typed with a space';
  assert (select c.name from public.search_cities(' Lyon   3e ') c limit 1) = 'Lyon 3e', 'spaces and case ignored';
  assert exists (select 1 from public.search_cities('75116') c where c.name = 'Paris 16e'), 'second postal code of the 16e';
  assert (select array_agg(c.name) from public.search_cities('69003') c) = array['Lyon 3e'], 'postal code of an arrondissement (the test commune only knows 69001 and 69002)';
  assert (select count(*) from public.search_cities('')) = 0 and (select count(*) from public.search_cities('  ')) = 0, 'empty search finds nothing';
  assert (select count(*) from public.cities where parent_id is not null) = 45;
  assert (select round(extensions.ST_Distance(a.location, b.location)) between 1500 and 4000 from public.cities a, public.cities b where a.id = 69383 and b.id = 69123), 'Lyon 3e sits a few km from the centre';
end $$;
select public.test_expect_error($q$insert into public.cities (id, insee_code, name, slug, department, location, parent_id) select 99999, '99999', 'X', 'x', '69', location, 69123 from public.cities where id = 69123$q$, 'cities_district_parent');

-- moderation zones: a commune covers its arrondissements, not the other way round
update public.profiles set is_moderator = true, is_admin = false, moderation_scope = 'city', moderation_zone = '69123' where id = '00000000-0000-0000-0000-000000000001';
do $$ begin
  assert private.mod_scope_ok('00000000-0000-0000-0000-000000000001', '69', 69123), 'own commune';
  assert private.mod_scope_ok('00000000-0000-0000-0000-000000000001', '69', 69383), 'arrondissement of the commune';
  assert not private.mod_scope_ok('00000000-0000-0000-0000-000000000001', '75', 75101), 'not another commune';
end $$;
update public.profiles set moderation_zone = '69383' where id = '00000000-0000-0000-0000-000000000001';
do $$ begin
  assert private.mod_scope_ok('00000000-0000-0000-0000-000000000001', '69', 69383), 'own arrondissement';
  assert not private.mod_scope_ok('00000000-0000-0000-0000-000000000001', '69', 69123), 'an arrondissement does not cover the whole commune';
  assert not private.mod_scope_ok('00000000-0000-0000-0000-000000000001', '69', 69387), 'nor another arrondissement';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"is_moderator":true,"is_admin":false,"mod_scope":"city","mod_zone":"69123"}}', false);
do $$ begin
  assert private.mod_covers('69', 69123) and private.mod_covers('69', 69383) and not private.mod_covers('75', 75101), 'same rule from the token';
end $$;
reset role;
update public.profiles set is_moderator = false, moderation_scope = null, moderation_zone = null where id = '00000000-0000-0000-0000-000000000001';

-- delivery: declared by the owner, checked by the table
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids
  select 'dlv_shop', f.shop_id from public.feed('for_you', 30) f join public.shops s on s.id = f.shop_id where s.city_id = 69123 limit 1;
do $$ begin
  assert (select count(*) from public.test_ids where k = 'dlv_shop') = 1, 'a Lyon shop is in the feed';
  assert (select count(*) from public.feed('for_you', 30) f where f.delivery is not null) = 0, 'no delivery declared yet';
  assert (select count(*) from public.feed('nearby', 30, null, null, 45.5242, 4.8780, 5)) = 0, 'nothing within 5 km of Vienne';
end $$;
update public.shops set delivery_km = 30 where id = (select v from public.test_ids where k = 'dlv_shop'); -- not the owner: touches no row
reset role;
do $$ begin
  assert (select delivery_km is null and pickup and not ships from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), 'another person cannot change it; default = collected on the spot';
end $$;
select public.test_expect_error($q$update public.shops set pickup = false where id = (select v from public.test_ids where k = 'dlv_shop')$q$, 'shops_handover');
select public.test_expect_error($q$update public.shops set delivery_km = 500 where id = (select v from public.test_ids where k = 'dlv_shop')$q$, 'shops_delivery_km_range');
select public.test_expect_error($q$update public.shops set delivery_note = repeat('x', 81) where id = (select v from public.test_ids where k = 'dlv_shop')$q$, 'shops_delivery_note_len');
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), false);
set role authenticated;
update public.shops set pickup = false, delivery_km = 40, delivery_note = 'Gratuit dès 30 €' where owner_id = auth.uid();
reset role;
do $$ begin
  assert (select delivery_km = 40 and not pickup from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), 'the owner sets it';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ declare n integer; begin
  select count(*) into n from public.feed('nearby', 30, null, null, 45.5242, 4.8780, 5) f;
  assert n > 0 and (select bool_and(f.delivery = 'local' and f.shop_id = (select v from public.test_ids where k = 'dlv_shop')) from public.feed('nearby', 30, null, null, 45.5242, 4.8780, 5) f), 'near me also shows what is delivered to me';
  assert (select count(*) from public.search_posts(null, null, null, null, 45.5242, 4.8780, 5)) = 0, 'a plain radius search stays a radius search';
  assert (select count(*) from public.search_posts(null, null, null, null, 45.5242, 4.8780, 5, null, null, null, 'relevance', 24, 0, true))
         = n + (select count(*) from public.posts p where p.shop_id = (select v from public.test_ids where k = 'dlv_shop') and p.is_showcase and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'),
    'delivery filter: what can reach me, whatever the radius (the feed has no showcase article, the search has them since 0056)';
  assert (select count(*) from public.search_posts(null, null, null, null, 43.2965, 5.3698, null, null, null, null, 'relevance', 24, 0, true)) = 0, 'too far to be delivered in Marseille';
  assert (select bool_and(f.delivery = 'local') from public.feed('for_you', 30) f where f.shop_id = (select v from public.test_ids where k = 'dlv_shop')), 'flag in the feed, seen from Lyon';
end $$;
reset role;
update public.shops set delivery_km = 10, ships = true where id = (select v from public.test_ids where k = 'dlv_shop');
set role authenticated;
do $$ begin
  assert (select count(*) from public.feed('nearby', 30, null, null, 45.5242, 4.8780, 5)) = 0, 'Vienne is out of a 10 km round';
  assert (select count(*) > 0 and bool_and(s.delivery = 'ships') from public.search_posts(null, null, null, null, 43.2965, 5.3698, null, null, null, null, 'relevance', 24, 0, true) s), 'parcels reach Marseille';
  assert (select bool_and(f.delivery = 'local') from public.feed('for_you', 30) f where f.shop_id = (select v from public.test_ids where k = 'dlv_shop')), 'local delivery wins over parcel when both apply';
end $$;
reset role;
-- a shop placed in an arrondissement: distances start from there
update public.shops set city_id = 69383, pickup = true, delivery_km = null, ships = false, delivery_note = null where id = (select v from public.test_ids where k = 'dlv_shop');
update public.posts set city_id = 69383, location = (select location from public.cities where id = 69383) where shop_id = (select v from public.test_ids where k = 'dlv_shop');
set role authenticated;
do $$ declare r record; begin
  select * into r from public.feed('for_you', 30) f where f.shop_id = (select v from public.test_ids where k = 'dlv_shop') limit 1;
  assert r.city_name = 'Lyon 3e' and r.distance_km between 1.5 and 4 and r.delivery is null, 'arrondissement shown, distance from its centre: ' || r.city_name || ' ' || r.distance_km;
end $$;
reset role;
update public.shops set city_id = 69123 where id = (select v from public.test_ids where k = 'dlv_shop');
update public.posts set city_id = 69123, location = (select location from public.cities where id = 69123) where shop_id = (select v from public.test_ids where k = 'dlv_shop');
-- ---------------------------------------------------------------------------
-- 0030. Hand-over options, nearest place, directory
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select name from public.nearest_city(45.7600, 4.8600)) = 'Lyon 3e', 'a point in Lyon answers with its arrondissement, got ' || coalesce((select name from public.nearest_city(45.7600, 4.8600)), 'nothing');
  assert (select name from public.nearest_city(48.8530, 2.3499)) like 'Paris %', 'never the whole commune';
  assert (select count(*) from public.nearest_city(51.5074, -0.1278)) = 0, 'nothing in London';
  assert (select count(*) from public.nearest_city(999, 4.86)) = 0, 'a wrong position finds nothing';
  assert (select count(*) from public.feed('for_you', 30) f where f.delivery_free) = 0, 'nothing free yet';
end $$;
reset role;
select public.test_expect_error($q$update public.shops set payment_methods = array['bitcoin'] where id = (select v from public.test_ids where k = 'dlv_shop')$q$, 'shops_payment_methods_known');
select public.test_expect_error($q$update public.shops set delivery_delay = 'someday' where id = (select v from public.test_ids where k = 'dlv_shop')$q$, 'shops_delivery_delay_known');
select public.test_expect_error($q$update public.shops set delivery_fee_cents = -1 where id = (select v from public.test_ids where k = 'dlv_shop')$q$, 'shops_delivery_fee_range');
select public.test_expect_error($q$update public.shops set delivery_free_from_cents = 0 where id = (select v from public.test_ids where k = 'dlv_shop')$q$, 'shops_delivery_free_from_range');
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), false);
set role authenticated;
update public.shops set delivery_km = 40, delivery_fee_cents = 0, delivery_free_from_cents = null, delivery_delay = '48h', payment_methods = array['cash', 'wero'] where owner_id = auth.uid();
reset role;
do $$ begin
  assert (select delivery_fee_cents = 0 and delivery_delay = '48h' and payment_methods = array['cash', 'wero'] from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), 'the owner sets the options';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ declare r record; begin
  assert (select bool_and(f.delivery = 'local' and f.delivery_free) from public.feed('for_you', 30) f where f.shop_id = (select v from public.test_ids where k = 'dlv_shop')), 'free delivery flagged in the feed';
  assert (select bool_and(not f.delivery_free) from public.feed('for_you', 30) f where f.shop_id <> (select v from public.test_ids where k = 'dlv_shop')), 'and only there';
  assert (select count(*) > 0 and bool_and(s.delivery_free) from public.search_posts(null, null, null, null, 45.5242, 4.8780, 5, null, null, null, 'relevance', 24, 0, true) s), 'same flag in the search';
  -- directory: Vienne is 27 km away, out of a 5 km radius, but inside the 40 km round of the shop
  select * into r from public.find_shops(null, null, 45.5242, 4.8780, 5) s where s.id = (select v from public.test_ids where k = 'dlv_shop');
  assert found and r.delivery = 'local' and r.delivery_free and r.distance_km > 5, 'directory lists the shop that delivers to me';
  assert (select count(*) from public.find_shops(null, null, 43.2965, 5.3698, 5) s where s.id = (select v from public.test_ids where k = 'dlv_shop')) = 0, 'not in Marseille';
  select * into r from public.find_shops((select name from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), null, 43.2965, 5.3698) s limit 1;
  assert found and r.delivery is null, 'found by name from Marseille, without a delivery flag';
end $$;
reset role;
update public.shops set delivery_fee_cents = 300 where id = (select v from public.test_ids where k = 'dlv_shop');
set role authenticated;
do $$ begin
  assert (select bool_and(f.delivery = 'local' and not f.delivery_free) from public.feed('for_you', 30) f where f.shop_id = (select v from public.test_ids where k = 'dlv_shop')), 'a paid delivery is not flagged free';
end $$;
reset role;
update public.shops set delivery_km = null, delivery_fee_cents = null, delivery_delay = null, payment_methods = '{}' where id = (select v from public.test_ids where k = 'dlv_shop');
-- ---------------------------------------------------------------------------
-- 0031. What a shop offers
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), false);
set role authenticated;
select public.test_expect_error($q$update public.shops set offer_types = '{}' where owner_id = auth.uid()$q$, 'shops_offer_types_valid');
select public.test_expect_error($q$update public.shops set offer_types = array['rental', 'object']::public.post_type[] where owner_id = auth.uid()$q$, 'shops_offer_types_valid');
update public.shops set offer_types = array['service', 'rental']::public.post_type[] where owner_id = auth.uid();
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ declare r record; begin
  select * into r from public.find_shops(null, null, null, null, 500) s where s.id = (select v from public.test_ids where k = 'dlv_shop');
  assert found and r.offer_types = array['service', 'rental']::public.post_type[], 'directory says what the shop offers';
  assert exists (select 1 from public.find_shops(null, null, null, null, 500, null, 20, 'service') s where s.id = (select v from public.test_ids where k = 'dlv_shop')), 'found among services';
  assert not exists (select 1 from public.find_shops(null, null, null, null, 500, null, 20, 'object') s where s.id = (select v from public.test_ids where k = 'dlv_shop')), 'not among objects';
  assert (select bool_and('object' = any (s.offer_types)) from public.find_shops(null, null, null, null, 500, null, 20, 'object') s), 'type filter';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.shops where cardinality(offer_types) = 0), 'every shop offers something';
end $$;
-- ---------------------------------------------------------------------------
-- 0032. Shop website link, watched by the server
-- ---------------------------------------------------------------------------
insert into public.test_ids (k, v)
select 'lnk_r' || row_number() over (order by p.id), p.id from public.profiles p
 where p.id <> (select owner_id from public.shops where id = (select v from public.test_ids where k = 'dlv_shop'))
   and p.id not in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002')
 order by p.id limit 1;
do $$ begin
  assert (select owner_id from public.shops where id = (select v from public.test_ids where k = 'dlv_shop'))
         not in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002'), 'test users are not the owner';
  assert exists (select 1 from public.test_ids where k = 'lnk_r1'), 'a third person to report';
end $$;
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), false);
set role authenticated;
select public.test_expect_error($q$select public.set_shop_link('javascript:alert(1)')$q$, 'INVALID_LINK');
select public.test_expect_error($q$select public.set_shop_link('https://10.0.0.1/admin')$q$, 'INVALID_LINK');
select public.test_expect_error($q$select public.set_shop_link('https://moi@banque.fr')$q$, 'INVALID_LINK');
select public.test_expect_error($q$select public.set_shop_link('metadata.internal')$q$, 'INVALID_LINK');
select public.test_expect_error($q$select public.set_shop_link('bit.ly/promo')$q$, 'LINK_SHORTENER');
select public.test_expect_error($q$select public.set_shop_link('https://go.bit.ly/promo')$q$, 'LINK_SHORTENER');
select public.test_expect_error($q$select public.link_checks_due(5)$q$, 'permission denied');
select public.test_expect_error($q$select public.link_record_check(gen_random_uuid(), 'https://a.fr/', '{}')$q$, 'permission denied');
select public.test_expect_error($q$insert into public.shop_links (shop_id, url, host, status) select id, 'https://x.fr/', 'x.fr', 'ok' from public.shops where owner_id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$update public.shop_links set status = 'ok'$q$, 'permission denied');
select public.test_expect_error($q$select * from public.link_domains$q$, 'permission denied');
do $$ begin
  assert public.set_shop_link('  http://Www.Ma-Boutique.fr/produits#haut ')->>'url' = 'https://www.ma-boutique.fr/produits', 'cleaned and upgraded to https';
  assert (select status from public.shop_links) = 'pending', 'the owner sees the link waiting for its check';
  assert public.set_shop_link('www.ma-boutique.fr/produits')->>'status' = 'pending', 'the same address again changes nothing';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.shop_links) = 0, 'a link is hidden until checked';
end $$;
select public.test_expect_error($q$select public.open_shop_link((select v from public.test_ids where k = 'dlv_shop'))$q$, 'LINK_UNAVAILABLE');
reset role;
set role service_role;
do $$ declare r record; v_shop uuid := (select v from public.test_ids where k = 'dlv_shop'); begin
  select * into r from public.link_checks_due(10) d where d.shop_id = v_shop;
  assert found and r.site = 'ma-boutique.fr' and r.needs_age, 'due, with the site whose age is looked up';
  assert not exists (select 1 from public.link_checks_due(10) d where d.shop_id = v_shop), 'handed out once';
  assert public.link_record_check(v_shop, 'https://old.example.fr/', '{"reached": true}') is null, 'a result for an old address is ignored';
  assert public.link_record_check(v_shop, r.url, '{"reached": true, "http_status": 200, "final_url": "https://www.ma-boutique.fr/produits", "title": "Ma Boutique", "domain_created": "2015-02-01"}') = 'ok', 'checked: ok';
end $$;
reset role;
do $$ begin
  assert (select next_check_at between now() + interval '22 hours' and now() + interval '26 hours' and page_title = 'Ma Boutique' and fails = 0
            from public.shop_links where shop_id = (select v from public.test_ids where k = 'dlv_shop')), 'next check tomorrow';
  assert exists (select 1 from public.notifications n join public.shops s on s.owner_id = n.user_id
                  where s.id = (select v from public.test_ids where k = 'dlv_shop') and n.title = 'Lien de ta boutique vérifié'), 'the seller is told';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ declare v_shop uuid := (select v from public.test_ids where k = 'dlv_shop'); begin
  assert (select count(*) from public.shop_links where shop_id = v_shop) = 1, 'a checked link is public';
  assert public.open_shop_link(v_shop) = 'https://www.ma-boutique.fr/produits', 'opened through the server';
  perform public.open_shop_link(v_shop);
end $$;
reset role;
do $$ begin
  assert (select clicks from public.shop_links where shop_id = (select v from public.test_ids where k = 'dlv_shop')) = 1, 'one visit per person and per day';
end $$;
-- the site starts landing elsewhere: hidden, sent to the moderators
set role service_role;
do $$ begin
  assert public.link_record_check((select v from public.test_ids where k = 'dlv_shop'), 'https://www.ma-boutique.fr/produits',
    '{"reached": true, "http_status": 200, "final_url": "https://promo-autre-site.com/win"}') = 'review', 'redirect to another site';
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.shop_links) = 0, 'hidden while under review';
end $$;
select public.test_expect_error($q$select public.moderation_link_queue()$q$, 'NOT_ALLOWED');
reset role;
update public.profiles set is_moderator = true, moderation_scope = 'department', moderation_zone = '13' where id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert not exists (select 1 from jsonb_array_elements(public.moderation_link_queue()) e where (e->>'shop_id')::uuid = (select v from public.test_ids where k = 'dlv_shop')), 'other zone';
end $$;
select public.test_expect_error($q$select public.review_shop_link((select v from public.test_ids where k = 'dlv_shop'), true)$q$, 'NOT_ALLOWED');
reset role;
update public.profiles set moderation_zone = '69' where id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
do $$ declare e jsonb; v_shop uuid := (select v from public.test_ids where k = 'dlv_shop'); begin
  select x into e from jsonb_array_elements(public.moderation_link_queue()) x where (x->>'shop_id')::uuid = v_shop;
  assert e is not null and e->>'reason' = 'redirect:promo-autre-site.com' and e->>'final_host' = 'promo-autre-site.com', 'in the queue with the reason';
  perform public.review_shop_link(v_shop, true);
end $$;
reset role;
set role service_role;
do $$ declare v_shop uuid := (select v from public.test_ids where k = 'dlv_shop'); u text := 'https://www.ma-boutique.fr/produits'; begin
  assert public.link_record_check(v_shop, u, '{"reached": true, "final_url": "https://promo-autre-site.com/win"}') = 'ok', 'accepted landing site stays quiet';
  assert public.link_record_check(v_shop, u, '{"reached": false, "error": "timeout"}') = 'ok', 'one failure is forgiven';
  assert public.link_record_check(v_shop, u, '{"reached": false, "error": "timeout"}') = 'ok', 'two too';
  assert public.link_record_check(v_shop, u, '{"reached": false, "error": "http_404"}') = 'broken', 'three in a row: hidden';
  assert (select reason = 'http_404' and next_check_at between now() + interval '5 hours' and now() + interval '7 hours' from public.shop_links where shop_id = v_shop), 'retried in 6 hours';
  assert public.link_record_check(v_shop, u, '{"reached": true, "final_url": "https://www.ma-boutique.fr/produits"}') = 'ok', 'back when it answers';
end $$;
reset role;
-- reports: visible after one, in the queue, hidden from the third person
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), false);
set role authenticated;
select public.test_expect_error($q$select public.report_shop_link((select v from public.test_ids where k = 'dlv_shop'))$q$, 'CANNOT_REPORT_SELF');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.report_shop_link((select v from public.test_ids where k = 'dlv_shop'), 'Demande de payer par coupon');
select public.report_shop_link((select v from public.test_ids where k = 'dlv_shop'));
do $$ begin
  assert (select count(*) from public.shop_links) = 1, 'still visible after one report';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ declare e jsonb; begin
  select x into e from jsonb_array_elements(public.moderation_link_queue()) x where (x->>'shop_id')::uuid = (select v from public.test_ids where k = 'dlv_shop');
  assert e is not null and (e->>'reports')::int = 1 and e->'report_details'->>0 = 'Demande de payer par coupon', 'a reported link reaches the moderators';
end $$;
select public.report_shop_link((select v from public.test_ids where k = 'dlv_shop'));
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', v) from public.test_ids where k = 'lnk_r1'), false);
select public.report_shop_link((select v from public.test_ids where k = 'dlv_shop'));
reset role;
do $$ begin
  assert (select status = 'review' and reason = 'reports' from public.shop_links where shop_id = (select v from public.test_ids where k = 'dlv_shop')), 'hidden from the third report';
end $$;
-- a new address: young domain goes to the moderators; refused, it is blocked for every shop
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), false);
set role authenticated;
do $$ begin
  assert public.set_shop_link('shop.nouveau-site-promo.fr')->>'status' = 'pending', 'a new address starts again';
  assert (select clicks = 0 and reason is null and approved_site is null from public.shop_links), 'with a clean slate';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.shop_link_reports r where r.shop_id = (select v from public.test_ids where k = 'dlv_shop') and r.url = 'https://shop.nouveau-site-promo.fr/') = 0, 'reports belong to the old address';
end $$;
set role service_role;
do $$ begin
  assert public.link_record_check((select v from public.test_ids where k = 'dlv_shop'), 'https://shop.nouveau-site-promo.fr/',
    format('{"reached": true, "final_url": "https://shop.nouveau-site-promo.fr/", "domain_created": "%s"}', current_date - 3)::jsonb) = 'review', 'a 3-day-old domain is reviewed';
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.review_shop_link((select v from public.test_ids where k = 'dlv_shop'), false, 'non')$q$, 'REASON_REQUIRED');
select public.review_shop_link((select v from public.test_ids where k = 'dlv_shop'), false, 'Faux site qui demande des cartes cadeaux');
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'dlv_shop')), false);
do $$ begin
  assert (select status = 'blocked' and reason like 'moderator:Faux site%' from public.shop_links), 'the owner sees why';
end $$;
select public.test_expect_error($q$select public.set_shop_link('https://www.autre-boutique.fr')$q$, 'LINK_LOCKED');
reset role;
do $$ begin
  assert exists (select 1 from public.link_domains where domain = 'shop.nouveau-site-promo.fr' and kind = 'blocked'), 'host blocked for everyone';
  assert not exists (select 1 from public.link_checks_due(50) d where d.shop_id = (select v from public.test_ids where k = 'dlv_shop')), 'no more checks';
end $$;
update public.shop_links set decided_at = now() - interval '2 days' where shop_id = (select v from public.test_ids where k = 'dlv_shop');
set role authenticated;
select public.test_expect_error($q$select public.set_shop_link('https://www.shop.nouveau-site-promo.fr/x')$q$, 'LINK_BLOCKED');
do $$ begin
  assert public.set_shop_link('https://www.etsy.com/shop/test')->>'status' = 'pending', 'another address after a day';
end $$;
reset role;
-- a dangerous page on a platform blocks the link, never the platform
set role service_role;
do $$ declare r record; begin
  select * into r from public.link_checks_due(50) d where d.shop_id = (select v from public.test_ids where k = 'dlv_shop');
  assert found and not r.needs_age and r.site = 'etsy.com', 'no age lookup on a platform';
  assert public.link_record_check(r.shop_id, r.url, '{"reached": true, "final_url": "https://www.etsy.com/shop/test", "threat": "social_engineering"}') = 'blocked', 'Web Risk verdict';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.link_domains where domain like '%etsy.com' and kind = 'blocked'), 'the platform stays allowed';
  assert private.kick_link_check() = false, 'no scheduler call without pg_net and the vault secrets';
  assert private.link_site('a.b.example.co.uk') = 'example.co.uk' and private.link_site('lea.myshopify.com') = 'lea.myshopify.com'
     and private.link_site('www.shop.boutique.fr') = 'boutique.fr', 'site of a host';
end $$;
delete from public.shop_links;
delete from public.link_domains where domain = 'shop.nouveau-site-promo.fr';
update public.profiles set is_moderator = false, moderation_scope = null, moderation_zone = null where id = '00000000-0000-0000-0000-000000000001';
-- ---------------------------------------------------------------------------
-- 0033. Shop studio: half the options free, all with Bizz+
-- ---------------------------------------------------------------------------
insert into public.test_ids (k, v)
select 'studio_shop', s.id from public.shops s
 where s.deleted_at is null and s.owner_id not in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002')
   and (select count(*) from public.posts p where p.shop_id = s.id and p.deleted_at is null) >= 3
 order by s.created_at limit 1;
insert into public.test_ids (k, v)
select 'pin' || row_number() over (order by p.created_at, p.id), p.id from public.posts p
 where p.shop_id = (select v from public.test_ids where k = 'studio_shop') and p.deleted_at is null
 order by p.created_at, p.id limit 3;
insert into public.test_ids (k, v) select 'other_post', p.id from public.posts p
 where p.shop_id <> (select v from public.test_ids where k = 'studio_shop') and p.deleted_at is null limit 1;
do $$ begin
  assert (select count(*) from public.test_ids where k like 'pin%') = 3, 'three posts to pin';
end $$;
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), false);
set role authenticated;
select public.test_expect_error($q$update public.shops set theme = 'fuchsia' where owner_id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$update public.shops set style = '{"font":"script"}' where owner_id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$update public.shops set plus_until = now() + interval '1 year' where owner_id = auth.uid()$q$, 'permission denied');
select public.test_expect_error($q$insert into public.subscriptions (user_id, source, expires_at) values (auth.uid(), 'gift', now() + interval '1 year')$q$, 'permission denied');
select public.test_expect_error($q$select public.save_shop_style('noir', '{}')$q$, 'INVALID_STYLE');
select public.test_expect_error($q$select public.save_shop_style('rose', '{"backdrop":"lava"}')$q$, 'INVALID_STYLE');
select public.test_expect_error($q$select public.save_shop_style('rose', '{"tags":["local","pirate"]}')$q$, 'INVALID_STYLE');
select public.test_expect_error($q$select public.save_shop_style('rose', '{"pinned":["not-a-uuid"]}')$q$, 'INVALID_STYLE');
select public.test_expect_error($q$select public.save_shop_style('rose', format('{"pinned":["%s"]}', (select v from public.test_ids where k = 'other_post'))::jsonb)$q$, 'PINNED_NOT_FOUND');
-- free: half of the options
do $$ declare r jsonb; begin
  r := public.save_shop_style('rose', format('{"backdrop":"tint","pinned":["%s","%s"],"tags":["local","local"],"unknown":1}',
         (select v from public.test_ids where k = 'pin1'), (select v from public.test_ids where k = 'pin1'))::jsonb);
  assert r->>'backdrop' = 'tint' and jsonb_array_length(r->'pinned') = 1 and r->'tags' = '["local"]'::jsonb and not r ? 'unknown', 'cleaned: ' || r::text;
  assert (select theme = 'rose' and style->>'frame' = 'circle' from public.shops where owner_id = auth.uid()), 'saved';
end $$;
-- 0066: Bizz+ options are kept without Bizz+ (the page shows its free version until Bizz+ runs)
do $$ declare r jsonb; begin
  r := public.save_shop_style('fuchsia', '{"font":"script","backdrop":"confetti","tags":["local","eco"],"banner":"Soldes"}');
  assert r->>'font' = 'script' and r->>'backdrop' = 'confetti' and r->>'banner' = 'Soldes' and jsonb_array_length(r->'tags') = 2, 'kept whole: ' || r::text;
  assert (select theme = 'fuchsia' and plus_until is null from public.shops where owner_id = auth.uid()), 'stored without Bizz+';
end $$;
-- 0042: the two big cards are free, and the default of a look that does not say otherwise
do $$ begin
  assert (public.save_shop_style('rose', '{"grid":3}'))->>'grid' = '3', 'three columns, free';
  assert (public.save_shop_style('rose', '{"grid":2}'))->>'grid' = '2', 'two big cards, free';
  assert (public.save_shop_style('rose', '{}'))->>'grid' = '2', 'two big cards by default';
end $$;
select public.test_expect_error($q$select public.admin_grant_plus(auth.uid(), 30)$q$, 'NOT_ALLOWED');
reset role;
-- an admin offers Bizz+
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ declare v_owner uuid := (select owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')); v_end timestamptz; begin
  assert exists (select 1 from public.admin_users((select name from public.shops where owner_id = v_owner), 'all') l where l.id = v_owner and l.plus_until is null), 'found by shop name';
  v_end := public.admin_grant_plus(v_owner, 30, 'Partenaire');
  assert v_end between now() + interval '29 days' and now() + interval '31 days', 'thirty days';
  assert public.admin_grant_plus(v_owner, 30) > v_end + interval '29 days', 'added to the current end';
end $$;
select public.test_expect_error($q$select public.admin_grant_plus('00000000-0000-0000-0000-000000000002', 0)$q$, 'INVALID_DAYS');
reset role;
do $$ begin
  assert (select plus_until > now() + interval '59 days' from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), 'mirrored on the shop';
  assert exists (select 1 from public.notifications n join public.shops s on s.owner_id = n.user_id where s.id = (select v from public.test_ids where k = 'studio_shop') and n.title = 'Bizz+ offert'), 'member told';
end $$;
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), false);
set role authenticated;
do $$ declare r jsonb; begin
  assert (select count(*) from public.subscriptions) = 1, 'the member sees their own Bizz+';
  r := public.save_shop_style('fuchsia', format('{"color2":"soleil","backdrop":"confetti","frame":"flower","font":"script","grid":2,"pinned":["%s","%s","%s"],"tags":["vintage","local","eco"],"banner":"  Nouvelle   collection samedi  ","cover_zoom":true}',
         (select v from public.test_ids where k = 'pin3'), (select v from public.test_ids where k = 'pin1'), (select v from public.test_ids where k = 'pin2'))::jsonb);
  assert r->>'banner' = 'Nouvelle collection samedi' and r->'tags' = '["eco","local","vintage"]'::jsonb and (r->>'grid')::int = 2, 'everything with Bizz+: ' || r::text;
  assert r->'pinned'->>0 = (select v from public.test_ids where k = 'pin3')::text, 'pinned order kept';
end $$;
select public.test_expect_error($q$select public.save_shop_style('fuchsia', '{"banner":"vends cigarette pas cher"}')$q$, 'FORBIDDEN_CONTENT');
select public.test_expect_error($q$select public.save_shop_style('fuchsia', '{"tags":["local","eco","vintage","bio"]}')$q$, 'INVALID_STYLE');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
set role authenticated;
do $$ begin
  assert (select count(*) from public.subscriptions) = 0, 'nobody else sees it';
  assert (select theme = 'fuchsia' and style->>'font' = 'script' and plus_until > now() from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), 'the look and the end date are public';
end $$;
reset role;
-- a deleted article leaves "À la une"
update public.posts set deleted_at = now() where id = (select v from public.test_ids where k = 'pin1');
do $$ begin
  assert (select jsonb_array_length(style->'pinned') = 2 and not style->'pinned' @> to_jsonb(array[(select v from public.test_ids where k = 'pin1')::text])
            from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), 'unpinned';
end $$;
update public.posts set deleted_at = null where id = (select v from public.test_ids where k = 'pin1');
-- Bizz+ ends: the look stays stored
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.admin_end_plus((select owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')));
reset role;
do $$ begin
  assert (select plus_until is null and style->>'font' = 'script' from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), 'look kept, Bizz+ gone';
end $$;
-- a store subscription is not touched by a gift
insert into public.subscriptions (user_id, source, product, expires_at) select owner_id, 'store', 'bizz_plus_monthly', now() + interval '20 days' from public.shops where id = (select v from public.test_ids where k = 'studio_shop');
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.admin_grant_plus((select owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), 30)$q$, 'PLUS_FROM_STORE');
select public.test_expect_error($q$select public.admin_end_plus((select owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')))$q$, 'PLUS_FROM_STORE');
reset role;

-- 0066: header, page colour, card shape, one review at the top; a word to the seller when Bizz+ stops
with r as (
  insert into public.reviews (shop_id, author_id, rating, body)
  select s.id, p.id, 5, 'Parfait, livré à l’heure.'
    from public.shops s, public.profiles p
   where s.id = (select v from public.test_ids where k = 'studio_shop') and p.deleted_at is null and p.id <> s.owner_id
     and not exists (select 1 from public.reviews x where x.shop_id = s.id and x.author_id = p.id)
   limit 1
  returning id)
insert into public.test_ids (k, v) select 'studio_review', id from r;
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), false);
set role authenticated;
select public.test_expect_error($q$select public.save_shop_style('rose', '{"header":"sideways"}')$q$, 'INVALID_STYLE');
select public.test_expect_error($q$select public.save_shop_style('rose', '{"paper":"black"}')$q$, 'INVALID_STYLE');
-- 0067: a night page, a Bizz+ setting like every page colour other than white
do $$ declare r jsonb; begin
  r := public.save_shop_style('citron', '{"paper":"night"}');
  assert r->>'paper' = 'night', 'night page stored: ' || r::text;
end $$;
reset role;
do $$ begin
  assert private.style_plus_features('citron', '{"paper":"night"}') = array['paper'], 'night is Bizz+';
end $$;
set role authenticated;
select public.test_expect_error($q$select public.save_shop_style('rose', '{"cards":"round"}')$q$, 'INVALID_STYLE');
select public.test_expect_error($q$select public.save_shop_style('rose', '{"review":"nope"}')$q$, 'INVALID_STYLE');
select public.test_expect_error($q$select public.save_shop_style('rose', '{"review":"00000000-0000-0000-0000-00000000dead"}')$q$, 'REVIEW_NOT_FOUND');
do $$ declare r jsonb; begin
  r := public.save_shop_style('rose', '{}');
  assert r->>'header' = 'classic' and r->>'paper' = 'white' and r->>'cards' = 'rounded' and r->'review' = 'null'::jsonb, 'defaults: ' || r::text;
  r := public.save_shop_style('rose', format('{"header":"centered","paper":"cream","cards":"polaroid","frame":"arch","backdrop":"grid","review":"%s"}', (select v from public.test_ids where k = 'studio_review'))::jsonb);
  assert r->>'header' = 'centered' and r->>'paper' = 'cream' and r->>'cards' = 'polaroid' and r->>'frame' = 'arch' and r->>'backdrop' = 'grid'
     and r->>'review' = (select v from public.test_ids where k = 'studio_review')::text, 'new settings: ' || r::text;
end $$;
reset role;
do $$ begin
  assert private.style_plus_features('rose', (select style from public.shops where id = (select v from public.test_ids where k = 'studio_shop')))
         = array['backdrop', 'frame', 'header', 'paper', 'cards', 'review'], 'what is Bizz+ in it';
  assert cardinality(private.style_plus_features('rose', '{"backdrop":"tint","frame":"circle","font":"default","grid":2,"pinned":[],"tags":[],"banner":null,"cover_zoom":false,"color2":null}')) = 0, 'a look saved before 0066 uses nothing paid';
  assert cardinality(private.style_plus_features('rose', '{"cards":"square","header":"classic","paper":"white"}')) = 0, 'square cards are free';
end $$;
-- a review that is hidden leaves the top of the page
update public.reviews set visibility = 'hidden_by_moderation' where id = (select v from public.test_ids where k = 'studio_review');
do $$ begin
  assert (select style->'review' = 'null'::jsonb and style->>'header' = 'centered' from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), 'review unpinned, the rest kept';
end $$;
delete from public.reviews where id = (select v from public.test_ids where k = 'studio_review');
-- Bizz+ stops: the seller is told once that the page is back to the standard shop and the look is kept
update public.subscriptions set expires_at = now() - interval '1 minute';
do $$ declare v_owner uuid := (select owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')); begin
  assert (select plus_until <= now() and style->>'paper' = 'cream' from public.shops where owner_id = v_owner), 'no longer Bizz+, look still stored';
  assert private.notify_plus_ended() = 1, 'one seller told';
  assert private.notify_plus_ended() = 0, 'only once';
  assert (select count(*) from public.notifications where user_id = v_owner and title = 'Bizz+ est terminé' and body like 'Ta page est repassée en boutique standard%') = 1, 'told that the look is kept';
end $$;
update public.subscriptions set expires_at = now() + interval '5 days';
do $$ begin
  assert (select ended_notified_at is null from public.subscriptions limit 1), 'Bizz+ that runs again can be announced again';
end $$;
-- 0069: a shop put forward at the top of the Top tab; one spot per city; its figures
do $$ begin
  assert (select count(*) from public.shop_sponsorships) = 0, 'nobody is put forward yet';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.admin_grant_sponsorship('00000000-0000-0000-0000-000000000002', 1)$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select * from public.shop_sponsorships$q$, 'permission denied');
select public.test_expect_error($q$select public.admin_shop_sponsorship('00000000-0000-0000-0000-000000000002')$q$, 'NOT_ALLOWED');
do $$ begin
  assert (select count(*) from public.sponsored_shop()) = 0, 'no card when no spot runs';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.admin_grant_sponsorship((select owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), 0)$q$, 'INVALID_DAYS');
select public.test_expect_error($q$select public.admin_grant_sponsorship((select p.id from public.profiles p where p.deleted_at is null and not exists (select 1 from public.shops s where s.owner_id = p.id) limit 1), 1)$q$, 'NO_SHOP');
do $$ declare v_owner uuid := (select owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')); v_end timestamptz; j jsonb; begin
  v_end := public.admin_grant_sponsorship(v_owner, 1);
  assert v_end between now() + interval '23 hours' and now() + interval '25 hours', 'one day';
  assert public.admin_grant_sponsorship(v_owner, 3) > v_end + interval '71 hours', 'more days are added to the running spot';
  j := public.admin_shop_sponsorship(v_owner);
  assert (j->>'has_shop')::boolean and (j->'last'->>'running')::boolean and j->>'taken_by' is null, 'admin reads it: ' || j::text;
end $$;
reset role;
do $$ declare v_shop uuid := (select v from public.test_ids where k = 'studio_shop'); v_other uuid; begin
  assert (select count(*) from public.shop_sponsorships) = 1, 'more days extend the same spot, they do not open a second one';
  assert exists (select 1 from public.notifications n join public.shops s on s.owner_id = n.user_id where s.id = v_shop and n.title = 'Ta boutique est mise en avant'), 'the seller is told';
  assert exists (select 1 from public.admin_audit a join public.shops s on s.owner_id = a.user_id where s.id = v_shop and a.action = 'sponsor'), 'written in the journal';
  -- another shop of the same city cannot take the spot while it runs
  select s.owner_id into v_other from public.shops s where s.city_id = (select city_id from public.shops where id = v_shop) and s.id <> v_shop and s.deleted_at is null and s.status = 'active' limit 1;
  if v_other is not null then insert into public.test_ids (k, v) values ('sponsor_rival', v_other) on conflict do nothing; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ declare v_rival uuid := (select v from public.test_ids where k = 'sponsor_rival'); begin
  if v_rival is not null then
    begin
      perform public.admin_grant_sponsorship(v_rival, 1);
      raise exception 'a second shop of the same city took the spot';
    exception when others then
      assert sqlerrm = 'SPOT_TAKEN', 'expected SPOT_TAKEN, got ' || sqlerrm;
    end;
    assert public.admin_shop_sponsorship(v_rival)->>'taken_by' is not null, 'the admin sees who holds the spot';
  end if;
end $$;
-- a client near the shop sees the card; views and visits are counted, not those of the owner
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ declare r record; v_city integer := (select city_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')); begin
  select * into r from public.sponsored_shop(null, null, v_city);
  assert r.id = (select v from public.test_ids where k = 'studio_shop') and r.distance_km is not null and jsonb_typeof(r.covers) = 'array', 'the card of the shop put forward';
  assert (select count(*) from public.sponsored_shop(43.2965, 5.3698, null)) = (case when v_city in (select id from public.cities where name like 'Marseille%') then 1 else 0 end), 'not shown far from the shop';
  perform public.record_sponsor_event(r.sponsorship_id, 'view');
  perform public.record_sponsor_event(r.sponsorship_id, 'view');
  perform public.record_sponsor_event(r.sponsorship_id, 'visit');
end $$;
select public.test_expect_error($q$select public.record_sponsor_event(gen_random_uuid(), 'click')$q$, 'INVALID_KIND');
select set_config('request.jwt.claims', (select format('{"sub":"%s","role":"authenticated","app_metadata":{}}', owner_id) from public.shops where id = (select v from public.test_ids where k = 'studio_shop')), false);
do $$ declare m record; begin
  perform public.record_sponsor_event((select id from public.my_sponsorship()), 'view');
  select * into m from public.my_sponsorship();
  assert m.views = 2 and m.visits = 1 and m.new_followers = 0, 'the seller reads the figures, their own look not counted: ' || m.views || '/' || m.visits;
end $$;
-- ended by the admin: no card any more, the figures stay
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.admin_end_sponsorship((select owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')));
do $$ declare j jsonb; begin
  j := public.admin_shop_sponsorship((select owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')));
  assert not (j->'last'->>'running')::boolean and (j->'last'->>'views')::int = 2, 'ended, figures kept: ' || j::text;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert (select count(*) from public.sponsored_shop(null, null, (select city_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop')))) = 0, 'no card once the spot ended';
end $$;
reset role;
delete from public.shop_sponsorships;
delete from public.admin_audit where action in ('sponsor', 'sponsor_end');
delete from public.notifications where title = 'Ta boutique est mise en avant';
delete from public.subscriptions;
update public.shops set theme = 'orange', style = '{}' where id = (select v from public.test_ids where k = 'studio_shop');
update public.profiles set is_admin = false where id = '00000000-0000-0000-0000-000000000001';

-- ===========================================================================
-- 0034. Account management and announcements
-- ===========================================================================
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-000000000001';
insert into public.test_ids (k, v) select 'acct', owner_id from public.shops where id = (select v from public.test_ids where k = 'studio_shop');
insert into public.test_ids (k, v) select 'client', p.id from public.profiles p
  where p.deleted_at is null and p.username is not null and not p.is_admin and p.city_id is not null
    and not exists (select 1 from public.shops s where s.owner_id = p.id) limit 1;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select * from public.admin_users('', 'all')$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_user_detail(auth.uid())$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_announce('all', null, 'Coucou', 'Message pour tous')$q$, 'NOT_ALLOWED');
select public.test_expect_error($q$select public.admin_give_credits(auth.uid(), 5)$q$, 'NOT_ALLOWED');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
do $$ declare
  v_acct uuid := (select v from public.test_ids where k = 'acct');
  c jsonb; d jsonb;
begin
  c := public.admin_user_counts();
  assert (c->>'all')::int >= (c->>'sellers')::int + (c->>'clients')::int and (c->>'sellers')::int > 0 and (c->>'staff')::int >= 1, 'counts: ' || c::text;
  assert (select count(*) from public.admin_users('', 'sellers')) between 1 and 30, 'first page of sellers';
  assert not exists (select 1 from public.admin_users('', 'clients') u where u.shop_name is not null), 'clients have no shop';
  assert exists (select 1 from public.admin_users('', 'staff') u where u.id = auth.uid()), 'staff filter';
  perform public.admin_give_credits(v_acct, 3, 'Geste commercial');
  perform public.admin_message_user(v_acct, 'Bonjour', 'Ta boutique est mise en avant cette semaine.', 'studio');
  perform public.admin_add_note(v_acct, 'Vendeur sérieux, à suivre');
  perform public.admin_sanction(v_acct, 'warn', 'Merci de répondre à tes clients.');
  d := public.admin_user_detail(v_acct);
  assert (d->'stats'->>'credits')::int >= 3, 'credits: ' || (d->'stats')::text;
  assert d->'shop'->>'slug' is not null and d->>'username' is not null, 'identity and shop';
  assert exists (select 1 from jsonb_array_elements(d->'history') h where h->>'kind' = 'note' and h->'details'->>'text' = 'Vendeur sérieux, à suivre'), 'note in the journal';
  assert exists (select 1 from jsonb_array_elements(d->'history') h where h->>'kind' = 'grant_plus'), 'Bizz+ gifts are journaled';
  assert exists (select 1 from jsonb_array_elements(d->'history') h where h->>'origin' = 'moderation' and h->>'kind' = 'warn'), 'the warning is a moderation decision';
end $$;
select public.test_expect_error($q$select public.admin_give_credits((select v from public.test_ids where k = 'acct'), 0)$q$, 'INVALID_AMOUNT');
select public.test_expect_error($q$select public.admin_message_user((select v from public.test_ids where k = 'acct'), 'Bonjour', 'Texte', 'https://evil.example')$q$, 'INVALID_MESSAGE');
select public.test_expect_error($q$select public.admin_message_user((select v from public.test_ids where k = 'acct'), 'B', 'Texte')$q$, 'INVALID_MESSAGE');
select public.test_expect_error($q$select public.admin_sanction(auth.uid(), 'warn', 'Pas sur moi-même')$q$, 'CANNOT_TARGET_ADMIN');
select public.test_expect_error($q$select public.admin_sanction((select v from public.test_ids where k = 'acct'), 'suspend', 'Raison valable', 0)$q$, 'INVALID_DURATION');
select public.test_expect_error($q$select public.admin_sanction((select v from public.test_ids where k = 'acct'), 'warn', 'non')$q$, 'REASON_REQUIRED');
select public.test_expect_error($q$select public.admin_unsuspend((select v from public.test_ids where k = 'acct'))$q$, 'NOT_SUSPENDED');
select public.admin_sanction((select v from public.test_ids where k = 'acct'), 'suspend', 'Annonces trompeuses répétées.', 7);
do $$ declare v_acct uuid := (select v from public.test_ids where k = 'acct'); begin
  assert exists (select 1 from public.admin_users('', 'suspended') u where u.id = v_acct and u.suspended_until > now() + interval '6 days'), 'suspended for a week';
  assert (select shop_status from public.admin_users('', 'suspended') u where u.id = v_acct) = 'suspended', 'shop hidden';
end $$;
select public.admin_unsuspend((select v from public.test_ids where k = 'acct'), null);
reset role;
do $$ declare v_acct uuid := (select v from public.test_ids where k = 'acct'); begin
  assert (select suspended_until is null from public.profiles where id = v_acct), 'suspension lifted';
  assert (select status = 'active' from public.shops where owner_id = v_acct), 'shop back';
  assert exists (select 1 from public.notifications where user_id = v_acct and title = 'Suspension levée'), 'told';
  assert exists (select 1 from public.notifications where user_id = v_acct and title = 'Bonjour' and data->>'open' = 'studio' and data->>'admin' = 'true'), 'message delivered';
  assert exists (select 1 from public.notifications where user_id = v_acct and title = 'Publications offertes'), 'credits told';
  assert (select count(*) from public.admin_audit where user_id = v_acct and action in ('credits', 'message', 'note', 'warn', 'suspend', 'unsuspend')) = 6, 'journal';
end $$;
-- announcements
set role authenticated;
-- 0035: one history line per decision (warn, suspend, lift come from moderation_actions only)
do $$ declare h jsonb := public.admin_user_detail((select v from public.test_ids where k = 'acct'))->'history'; begin
  assert (select count(*) from jsonb_array_elements(h) x where x->>'kind' in ('warn', 'suspend', 'unsuspend', 'suspend_shop', 'unsuspend_shop')) = 3, 'no duplicates: ' || h::text;
  assert not exists (select 1 from jsonb_array_elements(h) x where x->>'origin' = 'admin' and x->>'kind' in ('warn', 'suspend', 'unsuspend')), 'sanctions come from moderation';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.admin_audience_count('department')$q$, 'INVALID_AUDIENCE');
select public.test_expect_error($q$select public.admin_audience_count('martians')$q$, 'INVALID_AUDIENCE');
select public.test_expect_error($q$select public.admin_announce('city', 'abc', 'Lyon', 'Message pour Lyon')$q$, 'INVALID_AUDIENCE');
select public.test_expect_error($q$select public.admin_announce('all', null, 'Coucou', 'Message', null, 31)$q$, 'INVALID_DAYS');
do $$ declare v_n integer; v_count integer := public.admin_audience_count('sellers'); begin
  assert v_count > 0, 'some sellers';
  v_n := public.admin_announce('sellers', 'ignored', 'Nouveau : le studio', 'Personnalise ta page boutique.', 'studio', 3);
  assert v_n = v_count, format('sent to every seller: %s / %s', v_n, v_count);
  assert (select recipients = v_n and zone is null and banner_until > now() + interval '2 days' from public.admin_announcements() where title = 'Nouveau : le studio'), 'stored';
  assert (select count(*) from public.admin_announcements()) = 1, 'history';
  assert public.admin_audience_count('department', (select c.department from public.cities c join public.profiles p on p.city_id = c.id where p.id = (select v from public.test_ids where k = 'client'))) >= 1, 'by department';
end $$;
select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated","app_metadata":{}}', (select v from public.test_ids where k = 'acct')), false);
do $$ declare v_id uuid; begin
  select id into v_id from public.current_announcement();
  assert v_id is not null, 'a seller sees the banner';
  perform public.dismiss_announcement(v_id);
  assert not exists (select 1 from public.current_announcement()), 'closed for good';
end $$;
select public.test_expect_error($q$select count(*) from public.announcements$q$, 'permission denied');
select public.test_expect_error($q$select count(*) from public.admin_audit$q$, 'permission denied');
select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated","app_metadata":{}}', (select v from public.test_ids where k = 'client')), false);
do $$ begin
  assert not exists (select 1 from public.current_announcement()), 'a client is not in the sellers group';
  assert exists (select 1 from public.notifications where title = 'Nouveau : le studio') is false, 'and got no notification';
end $$;
reset role;
insert into public.announcements (audience, title, body, sent_by) select 'all', 'Test ' || g, 'Corps du message', '00000000-0000-0000-0000-000000000001' from generate_series(1, 9) g;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select public.admin_announce('plus', null, 'Encore', 'Un de trop')$q$, 'TOO_MANY_ANNOUNCEMENTS');
select public.admin_end_banner((select id from public.admin_announcements() where title = 'Nouveau : le studio'));
reset role;
do $$ begin
  assert (select banner_until <= now() from public.announcements where title = 'Nouveau : le studio'), 'banner ended';
end $$;
delete from public.announcements;
update public.profiles set is_admin = false where id = '00000000-0000-0000-0000-000000000001';
-- ---------------------------------------------------------------------------
-- 0036. Videos nobody can watch any more go to the bin, then are deleted at Mux
-- ---------------------------------------------------------------------------
update public.app_settings set value = 'true' where key = 'features.video';
update public.app_settings set value = '10' where key = 'quota.free_daily';
insert into public.video_uploads (upload_id, user_id, created_at) values
  ('tr_1', '00000000-0000-0000-0000-000000000005', now()),                       -- its publication will be deleted
  ('tr_2', '00000000-0000-0000-0000-000000000005', now() - interval '2 days'),   -- never used, old
  ('tr_3', '00000000-0000-0000-0000-000000000005', now()),                       -- never used, fresh: publication in progress
  ('tr_4', '00000000-0000-0000-0000-000000000005', now() - interval '2 days'),   -- used by a live publication
  ('tr_5', '00000000-0000-0000-0000-000000000005', now() - interval '2 days');   -- publication refused by moderation
do $$ declare i int; begin
  for i in 1..5 loop perform public.video_event('tr_' || i, 'tras_' || i, 'trpb_' || i, 'ready', 10); end loop;
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated","app_metadata":{}}', false);
insert into public.test_ids select 'tr_post1', public.create_post(public.test_post_payload('Vidéo bientôt supprimée', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "tr_1"}]}'));
insert into public.test_ids select 'tr_post4', public.create_post(public.test_post_payload('Vidéo qui reste en ligne', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "tr_4"}]}'));
insert into public.test_ids select 'tr_post5', public.create_post(public.test_post_payload('Vidéo refusée en modération', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "tr_5"}]}'));
select public.delete_post((select v from public.test_ids where k = 'tr_post1'));
select public.test_expect_error($q$select public.video_trash_claim(5)$q$, 'permission denied');
select public.test_expect_error($q$select count(*) from public.video_trash$q$, 'permission denied');
reset role;
update public.posts set visibility = 'rejected' where id = (select v from public.test_ids where k = 'tr_post5');
do $$ begin
  perform private.sweep_video_trash();
  assert (select reason from public.video_trash where asset_id = 'tras_1') = 'post_deleted', 'deleted publication: its video goes';
  assert (select reason from public.video_trash where asset_id = 'tras_2') = 'unused', 'old unused upload goes';
  assert not exists (select 1 from public.video_trash where asset_id in ('tras_3', 'tras_4', 'tras_5')), 'fresh upload, live and refused publications keep theirs';
  assert not exists (select 1 from public.video_trash where asset_id in ('as_1', 'as_3', 'as_4')), 'earlier videos untouched';
  assert private.sweep_video_trash() = 0, 'nothing added twice';
  assert private.kick_video_trash() = false, 'no Vault here: nothing sent';
end $$;
-- a video in the bin cannot be attached any more
set role authenticated;
select public.test_expect_error($q$select public.create_post(public.test_post_payload('Reprendre la vieille vidéo', array[]::text[], '{"media": [{"kind": "video", "mux_upload_id": "tr_2"}]}'))$q$, 'VIDEO_FAILED');
reset role;
-- the edge function claims what is due, then reports; a failure is tried again later, 10 times at most
set role service_role;
do $$ declare got text[]; begin
  select array_agg(a order by a) into got from public.video_trash_claim(10) a;
  assert got = array['tras_1', 'tras_2'], 'claimed: ' || got::text;
  assert not exists (select 1 from public.video_trash_claim(10)), 'not claimed twice in a row';
  perform public.video_trash_done('tras_1', true);
  perform public.video_trash_done('tras_2', false, 'mux 500: oops');
end $$;
reset role;
do $$ begin
  assert (select done_at is not null and last_error is null from public.video_trash where asset_id = 'tras_1'), 'done';
  assert (select done_at is null and last_error = 'mux 500: oops' and attempts = 1 and next_try_at > now() from public.video_trash where asset_id = 'tras_2'), 'retried later';
  update public.video_trash set next_try_at = now(), attempts = 10 where asset_id = 'tras_2';
end $$;
set role service_role;
do $$ begin assert not exists (select 1 from public.video_trash_claim(10)), 'gives up after 10 tries'; end $$;
reset role;
-- account erased for good: its videos go too
delete from public.video_uploads where upload_id = 'tr_3';
do $$ begin
  assert (select reason from public.video_trash where asset_id = 'tras_3') = 'account_erased', 'erased account: its video goes';
end $$;
-- 0037: a publication expired for more than 30 days loses its video; expired for less, it keeps it
update public.posts set status = 'expired', expires_at = now() - interval '31 days' where id = (select v from public.test_ids where k = 'tr_post4');
update public.posts set status = 'expired', expires_at = now() - interval '10 days' where id = (select v from public.test_ids where k = 'tr_post5');
do $$ begin
  perform private.sweep_video_trash();
  assert (select reason from public.video_trash where asset_id = 'tras_4') = 'post_expired', 'expired for 31 days: its video goes';
  assert not exists (select 1 from public.video_trash where asset_id = 'tras_5'), 'expired for 10 days: kept';
  assert (select video_state = 'ready' and mux_playback_id is not null from public.post_media where mux_asset_id = 'tras_4'), 'still playable until Mux confirms';
end $$;
set role service_role;
select public.video_trash_done('tras_4', true);
reset role;
do $$ begin
  assert (select video_state = 'errored' and mux_playback_id is null from public.post_media where mux_asset_id = 'tras_4'), 'the publication stops pointing to the deleted file';
  assert (select state = 'errored' and playback_id is null and error = 'deleted' from public.video_uploads where asset_id = 'tras_4'), 'upload marked';
  assert (select video_state = 'ready' from public.post_media where mux_asset_id = 'tras_5'), 'the other one untouched';
  assert not exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-000000000005' and title = 'Vidéo refusée' and data->>'post_id' = (select v from public.test_ids where k = 'tr_post4')::text), 'no "video refused" message for an expired one';
end $$;
update public.app_settings set value = 'false' where key = 'features.video';
update public.app_settings set value = '1' where key = 'quota.free_daily';

-- 0038: "rate the shop" reminder, once, a while after the shop's first reply, only without a review
reset role;
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-000000000007', '+33600000007', now());
update public.profiles set username = 'rp_client', display_name = 'Rp' where id = '00000000-0000-0000-0000-000000000007';
update public.shops set status = 'active', deleted_at = null where slug = 'sweetcakes';
with c as (
  insert into public.conversations (shop_id, client_id, seller_id)
  select s.id, '00000000-0000-0000-0000-000000000007', s.owner_id from public.shops s where s.slug = 'sweetcakes'
  returning id)
insert into public.test_ids select 'rp_conv', c.id from c;
insert into public.messages (conversation_id, sender_id, kind, body)
  select c.id, c.client_id, 'text', 'Bonjour, dispo samedi ?' from public.conversations c where c.id = (select v from public.test_ids where k = 'rp_conv');
do $$ begin
  assert private.send_review_prompts() = 0, 'the shop has not answered: nothing';
end $$;
insert into public.messages (conversation_id, sender_id, kind, body)
  select c.id, c.seller_id, 'text', 'Oui, à 14 h.' from public.conversations c where c.id = (select v from public.test_ids where k = 'rp_conv');
do $$ begin
  assert private.send_review_prompts() = 0, 'answered a moment ago: too early';
  assert (select review_prompted_at is null from public.conversations where id = (select v from public.test_ids where k = 'rp_conv')), 'not marked yet';
end $$;
update public.messages set created_at = now() - interval '2 hours' where conversation_id = (select v from public.test_ids where k = 'rp_conv');
do $$ declare n public.notifications;
begin
  assert private.send_review_prompts() = 1, 'answered 2 hours ago: one reminder';
  select * into n from public.notifications where user_id = '00000000-0000-0000-0000-000000000007' and data->>'rate' = 'true';
  assert n.kind = 'system' and n.data->>'conversation_id' = (select v from public.test_ids where k = 'rp_conv')::text and n.data->>'as' = 'client', 'it opens the conversation on the client side: ' || n.data::text;
  assert n.title like 'Note %', 'title names the shop: ' || n.title;
  assert private.send_review_prompts() = 0, 'only once';
  assert (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-000000000007' and data->>'rate' = 'true') = 1, 'no second reminder';
end $$;
-- already reviewed: no reminder
update public.conversations set review_prompted_at = null where id = (select v from public.test_ids where k = 'rp_conv');
insert into public.reviews (shop_id, author_id, rating, conversation_id)
  select c.shop_id, c.client_id, 5, c.id from public.conversations c where c.id = (select v from public.test_ids where k = 'rp_conv');
do $$ begin assert private.send_review_prompts() = 0, 'already reviewed: nothing'; end $$;
-- an exchange more than 7 days old: no reminder
delete from public.reviews where author_id = '00000000-0000-0000-0000-000000000007';
update public.messages set created_at = now() - interval '8 days' where conversation_id = (select v from public.test_ids where k = 'rp_conv');
do $$ begin assert private.send_review_prompts() = 0, 'too old: nothing'; end $$;
-- blocked: no reminder
update public.messages set created_at = now() - interval '2 hours' where conversation_id = (select v from public.test_ids where k = 'rp_conv');
insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-000000000007', (select owner_id from public.shops where slug = 'sweetcakes'));
do $$ begin assert private.send_review_prompts() = 0, 'blocked: nothing'; end $$;
delete from public.blocks where blocker_id = '00000000-0000-0000-0000-000000000007';
-- the delay comes from the admin setting
update public.app_settings set value = '180' where key = 'reviews.prompt_delay_minutes';
do $$ begin assert private.send_review_prompts() = 0, '3 hours asked, 2 hours passed: wait'; end $$;
update public.app_settings set value = '60' where key = 'reviews.prompt_delay_minutes';
do $$ begin assert private.send_review_prompts() = 1, 'back to 1 hour: sent'; end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000007","role":"authenticated","app_metadata":{}}', false);
select public.test_expect_error($q$select private.send_review_prompts()$q$, 'permission denied');
reset role;

-- 0040: the demo publications get 7 days again, the others never
update auth.users set email = 'demo99@bizz.test' where id = (select owner_id from public.shops where slug = 'sweetcakes');
update public.posts set deleted_at = null, status = 'available', visibility = 'visible', expires_at = now() + interval '1 day' where not is_showcase and author_id in (select owner_id from public.shops where slug = 'sweetcakes');
update public.posts set expires_at = now() + interval '1 day' where not is_showcase and deleted_at is null and status <> 'expired' and author_id not in (select owner_id from public.shops where slug = 'sweetcakes');
do $$ declare n integer;
begin
  assert exists (select 1 from public.posts p join public.shops s on s.owner_id = p.author_id where s.slug = 'sweetcakes' and not p.is_showcase), 'the test needs a demo publication';
  n := private.renew_demo_posts();
  assert n > 0, 'demo publications renewed';
  assert not exists (select 1 from public.posts p join auth.users u on u.id = p.author_id
                      where u.email like 'demo%@bizz.test' and not p.is_showcase and p.deleted_at is null and p.status <> 'expired'
                        and p.expires_at < now() + interval '6 days 23 hours'), 'every demo publication has 7 days';
  assert not exists (select 1 from public.posts p join auth.users u on u.id = p.author_id
                      where u.email is distinct from 'demo99@bizz.test' and not p.is_showcase and p.deleted_at is null and p.status <> 'expired'
                        and p.expires_at > now() + interval '2 days'), 'other publications untouched';
  assert private.renew_demo_posts() = 0, 'nothing to do the same day';
end $$;
set role authenticated;
select public.test_expect_error($q$select private.renew_demo_posts()$q$, 'permission denied');
reset role;

-- 0041: the files Mux keeps that the app does not know go to the bin, never a recent or known one
do $$ declare
  v_old double precision := extract(epoch from now() - interval '3 days');
  v_new double precision := extract(epoch from now() - interval '1 hour');
  v_upload text := (select upload_id from public.video_uploads where asset_id = 'tras_5');
  n integer;
begin
  assert v_upload is not null, 'the test needs a known upload';
  n := public.video_orphans_mark(jsonb_build_array(
    jsonb_build_object('id', 'orph_old', 'created_at', v_old::text),
    jsonb_build_object('id', 'orph_recent', 'created_at', v_new::text),
    jsonb_build_object('id', 'tras_5', 'created_at', v_old::text),
    jsonb_build_object('id', 'orph_known_upload', 'upload_id', v_upload, 'created_at', v_old::text),
    jsonb_build_object('id', 'orph_no_date')));
  assert n = 1, 'only the old unknown file: ' || n;
  assert (select reason from public.video_trash where asset_id = 'orph_old') = 'orphan', 'binned as orphan';
  assert not exists (select 1 from public.video_trash where asset_id in ('orph_recent', 'orph_known_upload', 'orph_no_date')), 'recent, known or undated files kept';
  assert not exists (select 1 from public.video_trash where asset_id = 'tras_5'), 'a file in use is not an orphan';
  assert public.video_orphans_mark(jsonb_build_array(jsonb_build_object('id', 'orph_old', 'created_at', v_old::text))) = 0, 'already in the bin';
end $$;
select public.test_expect_error($q$select public.video_orphans_mark('{}'::jsonb)$q$, 'INVALID_ASSETS');
set role authenticated;
select public.test_expect_error($q$select public.video_orphans_mark('[]'::jsonb)$q$, 'permission denied');
reset role;

-- 0043: the usual time a shop takes to answer, median over 30 days, from 3 requests
do $$ declare v_shop uuid; v_seller uuid; v_client uuid; v_conv uuid; v_other uuid; begin
  select s.id, s.owner_id into v_shop, v_seller from public.shops s
   where s.deleted_at is null and not exists (select 1 from public.conversations c where c.shop_id = s.id) order by s.created_at limit 1;
  assert v_shop is not null, 'the test needs a shop without conversation';
  select p.id into v_client from public.profiles p
   where p.id <> v_seller and not exists (select 1 from public.conversations c where c.shop_id = v_shop and c.client_id = p.id) limit 1;
  insert into public.conversations (shop_id, client_id, seller_id) values (v_shop, v_client, v_seller) returning id into v_conv;
  insert into public.messages (conversation_id, sender_id, body, created_at) values
    (v_conv, v_client, 'r1', now() - interval '40 days'),                          -- out of the window
    (v_conv, v_client, 'a', now() - interval '3 days'),
    (v_conv, v_seller, 'b', now() - interval '3 days' + interval '20 minutes'),     -- 20 min
    (v_conv, v_client, 'c', now() - interval '2 days'),
    (v_conv, v_client, 'c2', now() - interval '2 days' + interval '5 minutes'),     -- same request
    (v_conv, v_seller, 'd', now() - interval '2 days' + interval '40 minutes'),     -- 40 min
    (v_conv, v_seller, 'd2', now() - interval '2 days' + interval '50 minutes');
  perform private.refresh_reply_times();
  assert (select reply_minutes from public.shops where id = v_shop) is null, 'two requests: nothing yet';
  insert into public.messages (conversation_id, sender_id, body, created_at) values
    (v_conv, v_client, 'e', now() - interval '30 hours'),
    (v_conv, v_seller, 'f', now() - interval '28 hours'),                            -- 120 min
    (v_conv, v_client, 'h', now() - interval '27 hours'),                            -- never answered: 48 h
    (v_conv, v_client, 'g', now() - interval '2 hours');                             -- same turn as h
  assert private.refresh_reply_times() >= 1, 'a shop changed';
  assert (select reply_minutes from public.shops where id = v_shop) = 80, 'median of 20, 40, 120, 2880: ' || (select reply_minutes from public.shops where id = v_shop);
  assert private.refresh_reply_times() = 0, 'nothing rewritten when nothing changed';
  select id into v_other from public.shops where id <> v_shop and not exists (select 1 from public.conversations c where c.shop_id = shops.id) limit 1;
  assert v_other is null or (select reply_minutes from public.shops where id = v_other) is null, 'no conversation: nothing';
  delete from public.conversations where id = v_conv;
  perform private.refresh_reply_times();
  assert (select reply_minutes from public.shops where id = v_shop) is null, 'cleared once the requests are gone';
end $$;
set role authenticated;
select public.test_expect_error($q$select private.refresh_reply_times()$q$, 'permission denied');
select public.test_expect_error($q$update public.shops set reply_minutes = 1 where owner_id = auth.uid()$q$, 'permission denied');
reset role;

-- 0044: an account deleted more than 30 days ago is erased; its files go to the bin, nobody else's
do $$ declare v_shop uuid; v_seller uuid; v_client uuid; v_conv uuid; v_ref uuid; v_n integer; begin
  select s.id, s.owner_id into v_shop, v_seller from public.shops s where s.deleted_at is null order by s.created_at desc limit 1;
  select p.id into v_client from public.profiles p
   where p.id <> v_seller and p.deleted_at is null and not exists (select 1 from public.conversations c where c.shop_id = v_shop and c.client_id = p.id) limit 1;
  select p.id into v_ref from public.profiles p where p.id not in (v_seller, v_client) limit 1;
  assert v_shop is not null and v_client is not null and v_ref is not null, 'the test needs a shop and two other profiles';
  insert into public.conversations (shop_id, client_id, seller_id) values (v_shop, v_client, v_seller) returning id into v_conv;
  insert into public.messages (conversation_id, sender_id, body) values (v_conv, v_client, 'erase me');
  update public.profiles set referred_by = v_seller where id = v_ref;
  insert into storage.objects (bucket_id, name) values
    ('avatars', v_seller || '/avatar.jpg'), ('post-media', v_seller || '/p1.jpg'),
    ('message-media', v_conv || '/' || v_client || '/m1.jpg'), ('avatars', v_client || '/avatar.jpg');
  update public.profiles set deleted_at = now() - interval '29 days' where id = v_seller;
  assert not private.erase_account(v_seller), 'not before 30 days';
  assert not private.erase_account(v_client), 'never an account still in use';
  update public.profiles set deleted_at = now() - interval '31 days' where id = v_seller;
  assert private.erase_deleted_accounts() >= 1, 'erased by the daily job';
  assert not exists (select 1 from auth.users where id = v_seller), 'auth user gone';
  assert not exists (select 1 from public.profiles where id = v_seller), 'profile gone';
  assert not exists (select 1 from public.shops where id = v_shop), 'shop gone';
  assert not exists (select 1 from public.posts where shop_id = v_shop), 'publications gone';
  assert not exists (select 1 from public.conversations where id = v_conv), 'conversation gone';
  assert (select referred_by from public.profiles where id = v_ref) is null, 'referral link cleared';
  assert exists (select 1 from public.profiles where id = v_client), 'the other person stays';
  select count(*) into v_n from public.storage_trash
   where (bucket, name) in (('avatars', v_seller || '/avatar.jpg'), ('post-media', v_seller || '/p1.jpg'), ('message-media', v_conv || '/' || v_client || '/m1.jpg'));
  assert v_n = 3, 'its three files in the bin: ' || v_n;
  assert not exists (select 1 from public.storage_trash where name = v_client || '/avatar.jpg'), 'not the other person''s avatar';
  select count(*) into v_n from public.storage_trash_claim(100);
  assert v_n = (select count(*) from public.storage_trash), 'everything due is claimed: ' || v_n;
  assert not exists (select 1 from public.storage_trash_claim(10)), 'a claimed file waits before the next try';
  perform public.storage_trash_done('avatars', v_seller || '/avatar.jpg', true);
  assert (select done_at from public.storage_trash where bucket = 'avatars' and name = v_seller || '/avatar.jpg') is not null, 'marked done';
end $$;
set role authenticated;
select public.test_expect_error($q$select * from public.storage_trash_claim(10)$q$, 'permission denied');
select public.test_expect_error($q$select public.storage_trash_done('avatars', 'x', true)$q$, 'permission denied');
select public.test_expect_error($q$select private.erase_account(auth.uid())$q$, 'permission denied');
select public.test_expect_error($q$select * from public.storage_trash$q$, 'permission denied');
reset role;

-- 0045: « Exporter mes données » returns the person's own data, nobody else's
do $$ declare v_me uuid; v_out jsonb; begin
  select p.id into v_me from public.profiles p where p.deleted_at is null
   and exists (select 1 from public.posts x where x.author_id = p.id) limit 1;
  assert v_me is not null, 'the test needs an author';
  insert into auth.identities (user_id, provider) values (v_me, 'phone');
  perform set_config('request.jwt.claims', json_build_object('sub', v_me, 'role', 'authenticated')::text, true);
  v_out := public.export_my_data();
  assert v_out->'profile'->>'username' = (select username from public.profiles where id = v_me), 'own profile';
  assert jsonb_array_length(v_out->'posts') = (select count(*) from public.posts where author_id = v_me), 'all own posts';
  assert v_out->'account'->'sign_in_methods' = '["phone"]'::jsonb, 'sign-in methods';
  assert (select count(*) from public.messages where sender_id = v_me) = jsonb_array_length(v_out->'messages_sent'), 'only own messages';
  perform set_config('request.jwt.claims', '', true);
end $$;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
set role anon;
select public.test_expect_error($q$select public.export_my_data()$q$, 'permission denied');
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', false);
select public.test_expect_error($q$select public.export_my_data()$q$, 'NOT_AUTHENTICATED');
reset role;

-- 0058: a category says which side of the search it is on
do $$ begin
  assert (select sides from public.categories where slug = 'hair') = '{services}', 'hairdressing is a service';
  assert (select sides from public.categories where slug = 'fashion') = '{objects}', 'fashion is bought';
  assert (select sides from public.categories where slug = 'beauty') = '{objects,services}', 'beauty is both: nails are booked, products are bought';
  assert not exists (select 1 from public.categories where parent_id is not null and sides <> '{objects,services}'), 'sub-categories follow their category: none is narrowed';
end $$;
insert into public.categories (slug, label, icon) values ('test-side', 'Catégorie de test', 'package');
do $$ begin
  assert (select sides from public.categories where slug = 'test-side') = '{objects,services}', 'a new category is on both sides';
end $$;
select public.test_expect_error($q$update public.categories set sides = '{}' where slug = 'test-side'$q$, 'categories_sides_known');
select public.test_expect_error($q$update public.categories set sides = '{objects,gifts}' where slug = 'test-side'$q$, 'categories_sides_known');

-- 0060: a shop page keeps a trace of what was published
insert into public.posts (shop_id, author_id, type, title, description, price_mode, price_cents, category_id, city_id, location, published_at, expires_at, visibility, approved_at, status)
select s.id, s.owner_id, 'creation', t.title, 'Test', 'fixed', 1500, (select id from public.categories where slug = 'food'), s.city_id, s.location, t.at, t.at + interval '7 days', t.visibility::public.visibility, t.at, 'expired'
  from public.shops s, (values ('Ancienne fournée', now() - interval '20 days', 'visible'), ('Fournée d''il y a un an', now() - interval '400 days', 'visible'), ('Fournée retirée par la modération', now() - interval '20 days', 'hidden_by_moderation')) as t(title, at, visibility)
 where s.slug = 'sweetcakes';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
set role authenticated;
do $$ declare v_shop uuid := (select id from public.shops where slug = 'sweetcakes'); begin
  assert (select array_agg(title) from public.shop_past_posts(v_shop)) = array['Ancienne fournée'], 'a visitor sees what expired lately: not what is a year old, not what moderation hid, got ' || coalesce((select string_agg(title, ', ') from public.shop_past_posts(v_shop)), 'nothing');
  assert not exists (select 1 from public.posts where title = 'Ancienne fournée'), 'the publication itself still cannot be read by a visitor';
  assert not exists (select 1 from public.shop_past_posts(v_shop) x join public.posts p on p.id = x.id where p.expires_at > now()), 'nothing that is online is listed as past';
end $$;
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
set role anon;
select public.test_expect_error($q$select * from public.shop_past_posts((select id from public.shops limit 1))$q$, 'permission denied');
reset role;
delete from public.posts where title in ('Ancienne fournée', 'Fournée d''il y a un an', 'Fournée retirée par la modération');

-- 0061: opening hours and pause, written by the owner and checked by the table
select set_config('request.jwt.claims', json_build_object('sub', (select owner_id from public.shops where slug = 'sweetcakes'), 'role', 'authenticated', 'app_metadata', json_build_object())::text, false);
set role authenticated;
update public.shops set hours = '{"mon":["09:00","19:00"],"sat":["18:00","01:00"]}' where owner_id = auth.uid();
do $$ begin
  assert (select hours -> 'sat' ->> 1 from public.shops where slug = 'sweetcakes') = '01:00', 'the owner writes its hours, a closing time after midnight included';
end $$;
select public.test_expect_error($q$update public.shops set hours = '{"lundi":["09:00","19:00"]}' where owner_id = auth.uid()$q$, 'INVALID_HOURS');
select public.test_expect_error($q$update public.shops set hours = '{"mon":["9h","19h"]}' where owner_id = auth.uid()$q$, 'INVALID_HOURS');
select public.test_expect_error($q$update public.shops set hours = '{"mon":["09:00","19:00","21:00"]}' where owner_id = auth.uid()$q$, 'INVALID_HOURS');
select public.test_expect_error($q$update public.shops set hours = '{"mon":["09:00","09:00"]}' where owner_id = auth.uid()$q$, 'INVALID_HOURS');
select public.test_expect_error($q$update public.shops set hours = '["09:00","19:00"]' where owner_id = auth.uid()$q$, 'INVALID_HOURS');
select public.test_expect_error($q$update public.shops set back_on = current_date + 7 where owner_id = auth.uid()$q$, 'shops_back_needs_pause');
update public.shops set paused_at = now(), back_on = current_date + 7 where owner_id = auth.uid();
update public.shops set hours = '{}' where owner_id = auth.uid();
do $$ begin
  assert (select hours is null and paused_at is not null and back_on = current_date + 7 from public.shops where slug = 'sweetcakes'), 'an empty week is « not said »; the pause and its date are kept';
end $$;
update public.shops set paused_at = null, back_on = null where owner_id = auth.uid();
-- someone else's shop: the row policy lets nothing through
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
update public.shops set paused_at = now() where slug = 'sweetcakes' and owner_id <> auth.uid();
reset role;
do $$ begin
  assert (select paused_at is null from public.shops where slug = 'sweetcakes') or (select owner_id = '00000000-0000-0000-0000-000000000002' from public.shops where slug = 'sweetcakes'), 'a visitor cannot pause a shop that is not theirs';
end $$;
update public.shops set paused_at = null, back_on = null, hours = null where slug = 'sweetcakes';

-- 0063: the followers of a shop are told when it publishes
insert into public.follows (follower_id, shop_id) select '00000000-0000-0000-0000-000000000002', id from public.shops where slug = 'sweetcakes' on conflict do nothing;
delete from public.notifications where data ->> 'followed' = 'true';
insert into public.posts (shop_id, author_id, type, title, description, price_mode, price_cents, category_id, city_id, location, expires_at, visibility, approved_at)
select s.id, s.owner_id, 'creation', t.title, 'Test', 'fixed', 2450, (select id from public.categories where slug = 'food'), s.city_id, s.location, now() + interval '7 days', 'visible', now()
  from public.shops s, (values ('Tarte du jour'), ('Deuxième fournée')) as t(title) where s.slug = 'sweetcakes';
insert into public.posts (shop_id, author_id, type, title, description, price_mode, price_cents, category_id, city_id, location, expires_at, visibility, approved_at, is_showcase)
select s.id, s.owner_id, 'creation', 'Article de vitrine', 'Test', 'fixed', 900, (select id from public.categories where slug = 'food'), s.city_id, s.location, now() + interval '100 years', 'visible', now(), true
  from public.shops s where s.slug = 'sweetcakes';
do $$ declare n record; begin
  assert (select count(*) from public.notifications where data ->> 'followed' = 'true' and user_id = '00000000-0000-0000-0000-000000000002') = 1, 'one notification for two publications in a row and a showcase article, got ' || (select count(*) from public.notifications where data ->> 'followed' = 'true');
  select * into n from public.notifications where data ->> 'followed' = 'true';
  assert n.title = (select name || ' a publié' from public.shops where slug = 'sweetcakes') and n.body like '% · 24,50 €' and n.data ->> 'post_id' is not null, 'who published, what and how much: ' || n.title || ' / ' || n.body;
  assert not exists (select 1 from public.notifications x join public.shops s on s.owner_id = x.user_id where x.data ->> 'followed' = 'true' and s.slug = 'sweetcakes'), 'the seller is not told about its own publication';
end $$;
delete from public.posts where title in ('Tarte du jour', 'Deuxième fournée', 'Article de vitrine');
delete from public.notifications where data ->> 'followed' = 'true';

-- 0064: « ouvert maintenant », in the time of Paris
do $$
declare
  n timestamp := now() at time zone 'Europe/Paris';
  around jsonb := (select jsonb_object_agg(d, jsonb_build_array(to_char(n - interval '1 hour', 'HH24:MI'), to_char(n + interval '1 hour', 'HH24:MI'))) from unnest(array['mon','tue','wed','thu','fri','sat','sun']) d);
  later jsonb := (select jsonb_object_agg(d, jsonb_build_array(to_char(n + interval '2 hours', 'HH24:MI'), to_char(n + interval '3 hours', 'HH24:MI'))) from unnest(array['mon','tue','wed','thu','fri','sat','sun']) d);
  other_day jsonb := jsonb_build_object(lower(to_char(n + interval '3 days', 'Dy')), jsonb_build_array('00:00', '23:59'));
begin
  assert private.shop_open_now(around, null, null), 'open an hour before and after now, whatever the hour (midnight included)';
  assert not private.shop_open_now(later, null, null), 'not open yet';
  assert not private.shop_open_now(other_day, null, null), 'open another day only';
  assert not private.shop_open_now(null, null, null), 'hours not said: not counted as open';
  assert not private.shop_open_now(around, now(), null), 'paused without a date';
  assert not private.shop_open_now(around, now(), (n + interval '5 days')::date), 'paused until later';
  assert private.shop_open_now(around, now() - interval '9 days', n::date), 'the pause ended today';
  update public.shops set hours = around where slug = 'sweetcakes';
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
set role authenticated;
do $$ begin
  assert (select count(*) from public.find_shops('sweet cake', p_open_now => true)) = 1, 'the open shop is found with « ouvert maintenant »';
  assert (select count(*) from public.find_shops('sweet cake')) = 1, 'and without';
  assert (select count(*) from public.search_posts(p_open_now => true)) between 1 and (select count(*) from public.search_posts()), 'its posts too, and no more than without the filter';
  assert not exists (select 1 from public.search_posts(p_open_now => true) r join public.shops s on s.id = r.shop_id where s.hours is null), 'no post of a shop that did not give its hours';
end $$;
reset role;
update public.shops set paused_at = now() where slug = 'sweetcakes';
set role authenticated;
do $$ begin
  assert (select count(*) from public.find_shops('sweet cake', p_open_now => true)) = 0, 'a paused shop is not « ouvert maintenant »';
  assert (select count(*) from public.find_shops('sweet cake')) = 1, 'but it is still listed';
end $$;
reset role;
update public.shops set paused_at = null, hours = null where slug = 'sweetcakes';
do $$ begin
  assert (select count(*) from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace where ns.nspname = 'public' and p.proname in ('search_posts', 'find_shops')) = 2, 'one search_posts and one find_shops: the old signatures are gone';
end $$;

-- 0065: a shop changes its identifier; the old one keeps leading to it
select set_config('request.jwt.claims', json_build_object('sub', (select owner_id from public.shops where slug = 'sweetcakes'), 'role', 'authenticated', 'app_metadata', json_build_object())::text, false);
set role authenticated;
do $$ begin
  assert not public.is_shop_slug_available('sweetcakes'), 'its own identifier is not « free »: nothing would change';
  assert not public.is_shop_slug_available('ab') and not public.is_shop_slug_available('Sweet Cakes!') and not public.is_shop_slug_available('admin'), 'too short, not allowed, reserved';
  assert not public.is_shop_slug_available((select slug::text from public.shops where slug <> 'sweetcakes' limit 1)), 'another shop has it';
  assert not public.is_shop_slug_available((select username::text from public.profiles where id <> auth.uid() and username is not null limit 1)), 'another person has it as a username';
  assert public.is_shop_slug_available('sweet_cakes_lyon'), 'a free one';
  assert public.rename_shop('sweetcakes') = 'sweetcakes', 'the same identifier: nothing happens';
  assert (select slug_changed_at is null from public.shops where slug = 'sweetcakes'), 'and the 30 days do not start';
end $$;
select public.test_expect_error($q$select public.rename_shop('admin')$q$, 'INVALID_USERNAME');
select public.test_expect_error($q$select public.rename_shop((select slug::text from public.shops where owner_id <> auth.uid() limit 1))$q$, 'USERNAME_TAKEN');
select public.rename_shop(' Sweet_Cakes_Lyon ');
do $$ begin
  assert (select slug::text from public.shops where owner_id = auth.uid()) = 'sweet_cakes_lyon', 'renamed, in lower case';
  assert (select s.slug::text from public.shop_slug_history h join public.shops s on s.id = h.shop_id where h.slug = 'sweetcakes') = 'sweet_cakes_lyon', 'the old identifier leads to the shop';
end $$;
select public.test_expect_error($q$select public.rename_shop('sweet_cakes_69')$q$, 'SLUG_CHANGED_RECENTLY');
-- someone else cannot take the old identifier
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  assert not public.is_shop_slug_available('sweetcakes'), 'the old identifier is kept for its shop';
  assert (select count(*) from public.shop_slug_history where slug = 'sweetcakes') = 1, 'anyone signed in can follow an old link';
end $$;
reset role;
-- the tests above and below know the shop as « sweetcakes »: it takes it back (the 30 days are lifted by hand)
update public.shops set slug_changed_at = null where slug = 'sweet_cakes_lyon';
select set_config('request.jwt.claims', json_build_object('sub', (select owner_id from public.shops where slug = 'sweet_cakes_lyon'), 'role', 'authenticated', 'app_metadata', json_build_object())::text, false);
set role authenticated;
select public.rename_shop('sweetcakes');
reset role;
do $$ begin
  assert (select count(*) from public.shops where slug = 'sweetcakes') = 1 and not exists (select 1 from public.shop_slug_history where slug = 'sweetcakes'), 'taken back: no longer an old identifier';
  assert (select s.slug::text from public.shop_slug_history h join public.shops s on s.id = h.shop_id where h.slug = 'sweet_cakes_lyon') = 'sweetcakes', 'and the one it left leads to it';
end $$;
delete from public.shop_slug_history;
update public.shops set slug_changed_at = null where slug = 'sweetcakes';

-- 0059: what a shop is follows how it works; nobody writes `kinds` any more
update public.shops set pickup = true, delivery_km = null, ships = false where slug = 'sweetcakes';
do $$ begin
  assert (select kinds from public.shops where slug = 'sweetcakes') = '{store}', 'pickup only: the client comes';
end $$;
update public.shops set pickup = false, delivery_km = 10, ships = true where slug = 'sweetcakes';
do $$ begin
  assert (select kinds from public.shops where slug = 'sweetcakes') = '{online,home}', 'delivers and sends: at home and from a distance';
end $$;
update public.shops set kinds = '{store}' where slug = 'sweetcakes';
do $$ begin
  assert (select kinds from public.shops where slug = 'sweetcakes') = '{online,home}', 'a kind written by hand is put back to what the shop does';
  assert not exists (select 1 from public.shops s where s.kinds <> array_remove(array[case when s.pickup then 'store' end, case when s.ships then 'online' end, case when s.delivery_km is not null then 'home' end], null)), 'every shop agrees with itself';
end $$;
update public.shops set pickup = true, delivery_km = null, ships = false where slug = 'sweetcakes';
set role authenticated;
do $$ begin
  assert (select sides from public.categories where slug = 'hair') = '{services}', 'a signed-in person reads the sides';
end $$;
reset role;

-- 0070: a seller is told when someone follows the shop
delete from public.follows where shop_id = (select id from public.shops where slug = 'sweetcakes');
delete from public.notifications where kind = 'follow';
insert into public.follows (follower_id, shop_id) select '00000000-0000-0000-0000-000000000002', id from public.shops where slug = 'sweetcakes';
do $$
declare v_owner uuid := (select owner_id from public.shops where slug = 'sweetcakes');
begin
  assert (select count(*) from public.notifications where user_id = v_owner and kind = 'follow') = 1, 'a new follower is told to the seller';
  assert (select data ->> 'shop_slug' from public.notifications where user_id = v_owner and kind = 'follow') = 'sweetcakes', 'the notification leads to the shop';
  assert (select body from public.notifications where user_id = v_owner and kind = 'follow') like '% suit ta boutique.', 'it names the follower';
end $$;
-- leaving and following again within the week says nothing more
delete from public.follows where follower_id = '00000000-0000-0000-0000-000000000002' and shop_id = (select id from public.shops where slug = 'sweetcakes');
insert into public.follows (follower_id, shop_id) select '00000000-0000-0000-0000-000000000002', id from public.shops where slug = 'sweetcakes';
do $$ begin
  assert (select count(*) from public.notifications where kind = 'follow') = 1, 'the same person following again is not told twice in a week';
end $$;
-- the owner following their own shop is not told
delete from public.notifications where kind = 'follow';
insert into public.follows (follower_id, shop_id) select owner_id, id from public.shops where slug = 'sweetcakes' on conflict do nothing;
do $$ begin
  assert (select count(*) from public.notifications where kind = 'follow') = 0, 'nobody is told about their own follow';
end $$;
delete from public.follows where follower_id = (select owner_id from public.shops where slug = 'sweetcakes');

-- 0072: the home feed is ranked for each person. THIS BLOCK STAYS LAST: it takes every earlier publication
-- out of the feed, so that the order below depends on nothing but the five publications it creates.
reset role;
alter table public.posts disable trigger user;
update public.posts set expires_at = now() - interval '1 hour' where expires_at > now();
alter table public.posts enable trigger user;
insert into auth.users (id, phone, phone_confirmed_at) values ('00000000-0000-0000-0000-000000000072', '+33600000072', now());
create function public.test_rank_post(p_key text, p_shop text, p_cat text, p_age interval, p_views int default 0, p_likes int default 0) returns void language sql as $f$
  with t as (select p.* from public.posts p join public.shops s on s.id = p.shop_id where s.slug = p_shop order by p.created_at limit 1),
  ins as (
    insert into public.posts (shop_id, author_id, type, title, description, hashtags, price_mode, price_cents, currency, category_id, city_id, location,
                              status, visibility, published_at, bumped_at, expires_at, submitted_at, views_count, likes_count)
    select t.shop_id, t.author_id, t.type, 'Rank ' || p_key, 'Classement', array['rk'], t.price_mode, t.price_cents, t.currency, (select c.id from public.categories c where c.slug = p_cat), t.city_id, t.location,
           'available', 'visible', now() - p_age, now() - p_age, now() + interval '5 days', now() - p_age, p_views, p_likes
      from t
    returning id)
  insert into public.test_ids select 'rk_' || p_key, id from ins
$f$;
/** The keys of the ranked test publications, in the order the feed gives them. */
create function public.test_rank_order(p_tab text default 'for_you', p_anchor timestamptz default null, p_prefix text default 'rk_') returns text language sql as $f$
  select coalesce(string_agg(substr(t.k, length(p_prefix) + 1), ',' order by f.rank_ts desc, f.id desc), '')
    from public.feed(p_tab, 30, null, null, null, null, 30, null, p_anchor) f join public.test_ids t on t.v = f.id where t.k like p_prefix || '%'
$f$;
-- two of one shop (1 h and 2 h old), one of a second shop (6 h), two of a third (8 h and 9 h)
select public.test_rank_post('s1', 'sweetcakes', 'food', interval '1 hour');
select public.test_rank_post('s2', 'sweetcakes', 'food', interval '2 hours');
select public.test_rank_post('d1', 'drip_vintage', 'fashion', interval '6 hours');
select public.test_rank_post('f1', 'filleul_cinq', 'home', interval '8 hours');
select public.test_rank_post('f2', 'filleul_cinq', 'fashion', interval '9 hours');
grant execute on function public.test_rank_order(text, timestamptz, text) to authenticated;

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000072","role":"authenticated","app_metadata":{}}', false);
do $$ begin
  -- someone new, nothing known of them: the most recent first, but one shop does not fill the top
  assert public.test_rank_order() = 's1,d1,f1,s2,f2', 'a second publication of the same shop steps back, got ' || public.test_rank_order();
  assert public.test_rank_order('nearby') = '', 'no place known: nothing « nearby »';
end $$;
reset role;
update public.app_settings set value = '0' where key = 'feed.same_shop_hours';
set role authenticated;
do $$ begin
  assert public.test_rank_order() = 's1,s2,d1,f1,f2', 'the weight is a setting: at 0 the shops are no longer spread, got ' || public.test_rank_order();
end $$;
reset role;
update public.app_settings set value = '10' where key = 'feed.same_shop_hours';
select public.test_expect_error($q$update public.app_settings set value = '"beaucoup"' where key = 'feed.taste_hours'$q$, 'INVALID_SETTING');
select public.test_expect_error($q$update public.app_settings set value = '721' where key = 'feed.taste_hours'$q$, 'INVALID_SETTING_VALUE');
select public.test_expect_error($q$update public.app_settings set value = '1.5' where key = 'feed.taste_hours'$q$, 'INVALID_SETTING_VALUE');
set role authenticated;
do $$ begin
  assert private.feed_weight('feed.taste_hours', 1) = 18 and private.feed_weight('feed.unknown', 5) = 5, 'a weight is read from its setting, or is its default';
  assert private.feed_weight('quota.free_daily', 7) = 7, 'the weight reader reads nothing but the feed settings';
end $$;

-- a like: the category and the shop of what was liked move up
insert into public.likes (user_id, post_id) values (auth.uid(), (select v from public.test_ids where k = 'rk_d1'));
do $$ begin
  assert (select count(*) from private.my_feed_taste() t where t.category_id = (select c.id from public.categories c where c.slug = 'fashion') and t.share between 0.3 and 0.4) = 1, 'one like: a third of a full taste for the category';
  assert (select count(*) from private.my_feed_shops()) = 1, 'and the shop is remembered';
  assert public.test_rank_order() = 'd1,s1,f2,s2,f1', 'what I like comes first: the liked shop, then the same category elsewhere, got ' || public.test_rank_order();
end $$;

-- seen before this visit: it steps back, and the next one of the shop takes its place
reset role;
insert into public.post_views (post_id, viewer_id, viewed_hour, viewed_at)
select v, '00000000-0000-0000-0000-000000000072', date_trunc('hour', now() - interval '2 hours'), now() - interval '2 hours'
  from public.test_ids where k in ('rk_d1', 'rk_s1');
set role authenticated;
do $$
declare v_all uuid[]; v_paged uuid[] := '{}'; v_ts timestamptz; v_id uuid; r record; v_anchor timestamptz := now();
begin
  assert public.test_rank_order() = 's2,f2,f1,d1,s1', 'what was already seen goes to the end, got ' || public.test_rank_order();
  -- a visit that began three hours ago: what was seen since does not count, what was published since is not in it
  assert public.test_rank_order('for_you', now() - interval '3 hours') = 'd1,f2,f1', 'the order of a visit is frozen at its start, got ' || public.test_rank_order('for_you', now() - interval '3 hours');
  -- page after page: everything once, in the order of the whole list
  select array_agg(f.id order by f.rank_ts desc, f.id desc) into v_all from public.feed('for_you', 30, null, null, null, null, 30, null, v_anchor) f;
  loop
    select count(*) into r from public.feed('for_you', 2, v_ts, v_id, null, null, 30, null, v_anchor);
    exit when r.count = 0;
    for r in select f.id, f.rank_ts from public.feed('for_you', 2, v_ts, v_id, null, null, 30, null, v_anchor) f order by f.rank_ts desc, f.id desc loop
      v_paged := v_paged || r.id; v_ts := r.rank_ts; v_id := r.id;
    end loop;
  end loop;
  assert array_length(v_all, 1) = 5 and v_paged = v_all, 'pages of two give the whole list once, in order';
  -- « Abonnements » stays by date, whatever was seen or liked
  insert into public.follows (follower_id, shop_id) select auth.uid(), id from public.shops where slug in ('filleul_cinq', 'drip_vintage');
  assert public.test_rank_order('following') = 'd1,f1,f2', 'the followed shops by date, got ' || public.test_rank_order('following');
end $$;

-- what pleases, and what nobody has seen yet
reset role;
update public.app_settings set value = '0' where key = 'feed.same_shop_hours';
select public.test_rank_post('hot',  'sweetcakes', 'beauty', interval '30 hours', 64, 20);
select public.test_rank_post('cold', 'sweetcakes', 'beauty', interval '30 hours', 64, 0);
select public.test_rank_post('new',  'sweetcakes', 'beauty', interval '30 hours', 0, 0);
update public.test_ids set k = replace(k, 'rk_', 'rq_') where k in ('rk_hot', 'rk_cold', 'rk_new');
set role authenticated;
do $$
declare v_hot timestamptz; v_cold timestamptz; v_new timestamptz;
begin
  select f.rank_ts into v_hot from public.feed('for_you', 30) f where f.id = (select v from public.test_ids where k = 'rq_hot');
  select f.rank_ts into v_cold from public.feed('for_you', 30) f where f.id = (select v from public.test_ids where k = 'rq_cold');
  select f.rank_ts into v_new from public.feed('for_you', 30) f where f.id = (select v from public.test_ids where k = 'rq_new');
  assert v_hot - v_cold between interval '11 hours' and interval '12 hours', 'same age, same views: the one people like is almost 12 h ahead, got ' || (v_hot - v_cold);
  assert v_new - v_cold between interval '7 hours' and interval '9 hours', 'not seen yet: a chance before being judged, got ' || (v_new - v_cold);
  assert public.test_rank_order('for_you', null, 'rq_') = 'hot,new,cold', 'liked, then new, then seen without pleasing';
end $$;
reset role;
update public.app_settings set value = '10' where key = 'feed.same_shop_hours';
-- the settings are the team's: someone signed in reads none of them directly
set role authenticated;
do $$ begin
  assert (select count(*) from public.app_settings where key like 'feed.%') = 0, 'the weights are not readable by the app';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.app_settings where key like 'feed.%' and jsonb_typeof(value) = 'number' and description like 'Accueil : %') = 10, 'ten weights, each a number with its label';
end $$;
SQL

$PSQL -c "drop database $DB" >/dev/null
echo "OK: migrations + smoke tests passed"
