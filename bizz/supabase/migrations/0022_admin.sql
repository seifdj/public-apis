-- 0022_admin.sql — Step 11: admin space.
--
-- * admin_overview(): the numbers of the first screen.
-- * admin_team(), admin_find_users(), admin_set_moderator(), admin_remove_moderator(): the moderation team.
-- * admin_settings(), admin_update_setting(): quotas, displayed prices, feature switches. Every change is
--   validated by a trigger (type, bounds), whatever the path, because functions read these values live.
-- * admin_categories(), admin_save_category(); admin_keywords(), admin_add_keyword(), admin_remove_keyword().
--
-- As for moderation, the admin right is read from the profiles table at call time, not from the token.
-- Naming an admin stays a database operation (spec: "Admin : défini en base").

-- ---------------------------------------------------------------------------
-- Settings: a wrong value would break publishing for everyone, so it cannot be stored.
-- ---------------------------------------------------------------------------
create or replace function private.app_settings_validate() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_min integer; v_max integer; v_num numeric;
begin
  if new.key is distinct from old.key then raise exception 'INVALID_SETTING'; end if;
  if jsonb_typeof(new.value) is distinct from jsonb_typeof(old.value) then raise exception 'INVALID_SETTING'; end if;

  if jsonb_typeof(new.value) = 'number' then
    v_num := (new.value #>> '{}')::numeric;
    select b.lo, b.hi into v_min, v_max from (values
      ('quota.free_daily', 0, 20), ('quota.bizzplus_daily', 1, 50), ('quota.credit_validity_days', 1, 365),
      ('quota.post_expiry_days', 7, 365), ('quota.founder_limit', 0, 100000), ('quota.referral_bonus', 0, 50),
      ('moderation.auto_hide_threshold', 2, 100), ('showcase.max_items', 1, 100)
    ) as b(key, lo, hi) where b.key = new.key;
    if v_num <> trunc(v_num) or v_num < coalesce(v_min, 0) or v_num > coalesce(v_max, 100000) then raise exception 'INVALID_SETTING_VALUE'; end if;
  elsif jsonb_typeof(new.value) = 'object' then
    -- a price: only the text shown in the app can change here; the amount charged is set in the stores
    if (new.value - 'display') is distinct from (old.value - 'display') then raise exception 'INVALID_SETTING'; end if;
    if jsonb_typeof(new.value->'display') is distinct from 'string' or char_length(btrim(new.value->>'display')) not between 1 and 24 then raise exception 'INVALID_SETTING_VALUE'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger app_settings_validate before update on public.app_settings
  for each row execute function private.app_settings_validate();

create or replace function public.admin_settings()
returns table (key text, value jsonb, description text, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return query select s.key, s.value, s.description, s.updated_at from public.app_settings s order by s.key;
end $$;

/** Changes one setting. For a price, p_value is the new displayed text. Takes effect at once: nothing is cached server side. */
create or replace function public.admin_update_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_old jsonb;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_admin_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  select s.value into v_old from public.app_settings s where s.key = p_key for update;
  if not found then raise exception 'SETTING_NOT_FOUND'; end if;
  if jsonb_typeof(v_old) = 'object' and jsonb_typeof(p_value) = 'string' then
    update public.app_settings set value = jsonb_set(v_old, '{display}', to_jsonb(btrim(p_value #>> '{}'))), updated_by = v_uid where key = p_key;
  else
    update public.app_settings set value = p_value, updated_by = v_uid where key = p_key;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Overview
-- ---------------------------------------------------------------------------
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := private.paris_today();
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles p where p.deleted_at is null),
    'users_7d', (select count(*) from public.profiles p where p.deleted_at is null and p.created_at >= now() - interval '7 days'),
    'shops', (select count(*) from public.shops s where s.deleted_at is null and s.status = 'active'),
    -- active seller: an active shop with at least one article still listed
    'sellers_active', (select count(*) from public.shops s where s.deleted_at is null and s.status = 'active'
                         and exists (select 1 from public.posts p where p.shop_id = s.id and p.deleted_at is null and p.visibility = 'visible'
                                        and p.status in ('available', 'reserved') and p.expires_at > now())),
    'posts_today', (select count(*) from public.posts p where p.deleted_at is null and not p.is_showcase and private.paris_day(p.published_at) = v_today),
    'posts_7d', (select count(*) from public.posts p where p.deleted_at is null and not p.is_showcase and private.paris_day(p.published_at) >= v_today - 6),
    'showcase_items', (select count(*) from public.posts p where p.deleted_at is null and p.is_showcase),
    'messages_today', (select count(*) from public.messages m where private.paris_day(m.created_at) = v_today),
    'revenue_month_cents', null,   -- purchases arrive with step 9
    'open_reports', (select count(*) from public.reports r where r.status = 'open'),
    'pending_appeals', (select count(*) from public.moderation_actions a where a.appeal_status = 'appealed'),
    'moderators', (select count(*) from public.profiles p where p.is_moderator and p.deleted_at is null),
    'suspended', (select count(*) from public.profiles p where p.suspended_until is not null and p.suspended_until > now()),
    'hidden_posts', (select count(*) from public.posts p where p.deleted_at is null and p.visibility = 'hidden_by_moderation')
  );
end $$;

-- ---------------------------------------------------------------------------
-- Moderation team
-- ---------------------------------------------------------------------------
create or replace function public.admin_team() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.is_admin desc, x.display_name), '[]'::jsonb)
      from (
        select p.id, p.display_name, p.username::text as username, p.avatar_url, p.is_admin, p.is_moderator,
               p.moderation_scope, p.moderation_zone,
               case when p.moderation_scope = 'city' then (select c.name from public.cities c where c.id::text = p.moderation_zone) end as zone_city,
               (select count(*) from public.moderation_actions a where a.moderator_id = p.id and a.created_at >= now() - interval '30 days')::integer as decisions_30d,
               (select max(a.created_at) from public.moderation_actions a where a.moderator_id = p.id) as last_decision_at
          from public.profiles p
         where (p.is_moderator or p.is_admin) and p.deleted_at is null
      ) x
  );
end $$;

/** People to name: by pseudo or name, at least two characters. */
create or replace function public.admin_find_users(p_query text)
returns table (id uuid, username text, display_name text, avatar_url text, city_name text, is_moderator boolean, is_admin boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := private.immutable_unaccent(lower(btrim(coalesce(p_query, ''))));
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if char_length(v_q) < 2 then return; end if;
  return query
    select p.id, p.username::text, p.display_name, p.avatar_url, c.name, p.is_moderator, p.is_admin
      from public.profiles p left join public.cities c on c.id = p.city_id
     where p.deleted_at is null and p.username is not null
       and (p.username::text like replace(v_q, ' ', '_') || '%' or private.immutable_unaccent(lower(p.display_name)) like '%' || v_q || '%')
     order by (p.username::text = v_q) desc, p.display_name
     limit 12;
end $$;

/** Names a moderator or changes their zone: all of France, one department (code), or one city (id). */
create or replace function public.admin_set_moderator(p_user_id uuid, p_scope public.moderation_scope, p_zone text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_zone text := nullif(upper(btrim(coalesce(p_zone, ''))), '');
  v_was boolean;
  v_label text;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_admin_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  select p.is_moderator into v_was from public.profiles p where p.id = p_user_id and p.deleted_at is null for update;
  if not found then raise exception 'USER_NOT_FOUND'; end if;

  if p_scope = 'all' then
    v_zone := null; v_label := 'toute la France';
  elsif p_scope = 'department' then
    if v_zone is null or not exists (select 1 from public.cities c where c.department = v_zone) then raise exception 'INVALID_ZONE'; end if;
    v_label := 'le département ' || v_zone;
  else
    if v_zone is null or v_zone !~ '^[0-9]+$' then raise exception 'INVALID_ZONE'; end if;
    select c.name into v_label from public.cities c where c.id = v_zone::integer;
    if v_label is null then raise exception 'INVALID_ZONE'; end if;
  end if;

  update public.profiles set is_moderator = true, moderation_scope = p_scope, moderation_zone = v_zone where id = p_user_id;
  insert into public.notifications (user_id, kind, title, body, data)
  values (p_user_id, 'system', case when v_was then 'Ta zone de modération a changé' else 'Tu rejoins l’équipe de modération' end,
          'Tu modères maintenant ' || v_label || '. L’espace modérateur est dans ton profil.', jsonb_build_object('staff', true));
end $$;

create or replace function public.admin_remove_moderator(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_admin_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  update public.profiles set is_moderator = false, moderation_scope = null, moderation_zone = null where id = p_user_id and is_moderator;
  if not found then raise exception 'USER_NOT_FOUND'; end if;
  insert into public.notifications (user_id, kind, title, body, data)
  values (p_user_id, 'system', 'Fin de ta mission de modération', 'Tu ne fais plus partie de l’équipe de modération. Merci pour ton aide.', jsonb_build_object('staff', false));
end $$;

-- ---------------------------------------------------------------------------
-- Categories: added, renamed, reordered, switched off. Never deleted (articles point to them).
-- ---------------------------------------------------------------------------
select setval(pg_get_serial_sequence('public.categories', 'id'), greatest((select max(id) from public.categories), 1));

create or replace function public.admin_categories()
returns table (id smallint, slug text, label text, icon text, sort_order smallint, is_active boolean, posts integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return query
    select c.id, c.slug, c.label, c.icon, c.sort_order, c.is_active,
           (select count(*) from public.posts p where p.category_id = c.id and p.deleted_at is null)::integer
      from public.categories c where c.parent_id is null order by c.sort_order, c.label;
end $$;

/** p_id null creates a category (placed last unless p_sort_order is given); otherwise updates it. */
create or replace function public.admin_save_category(p_id smallint, p_label text, p_is_active boolean default true, p_sort_order smallint default null) returns smallint
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_label text := btrim(coalesce(p_label, ''));
  v_slug text;
  v_id smallint;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_admin_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  if char_length(v_label) not between 2 and 40 then raise exception 'INVALID_LABEL'; end if;

  if p_id is null then
    v_slug := btrim(regexp_replace(private.immutable_unaccent(lower(v_label)), '[^a-z0-9]+', '_', 'g'), '_');
    if v_slug = '' then raise exception 'INVALID_LABEL'; end if;
    if exists (select 1 from public.categories c where c.slug = v_slug or lower(c.label) = lower(v_label)) then raise exception 'CATEGORY_EXISTS'; end if;
    insert into public.categories (slug, label, icon, sort_order, is_active)
    values (v_slug, v_label, 'package', coalesce(p_sort_order, (select coalesce(max(c.sort_order), 0) + 1 from public.categories c)), coalesce(p_is_active, true))
    returning id into v_id;
  else
    if exists (select 1 from public.categories c where c.id <> p_id and lower(c.label) = lower(v_label)) then raise exception 'CATEGORY_EXISTS'; end if;
    update public.categories c set label = v_label, is_active = coalesce(p_is_active, c.is_active), sort_order = coalesce(p_sort_order, c.sort_order)
     where c.id = p_id returning c.id into v_id;
    if v_id is null then raise exception 'CATEGORY_NOT_FOUND'; end if;
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Forbidden keywords: "block" refuses the publication, "flag" publishes it and queues it for moderators.
-- ---------------------------------------------------------------------------
create or replace function public.admin_keywords()
returns table (id integer, term text, severity text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return query select k.id, k.term, k.severity, k.created_at from public.banned_keywords k order by k.severity, k.term;
end $$;

/** Adds a keyword, or changes the severity of an existing one. */
create or replace function public.admin_add_keyword(p_term text, p_severity text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_term text := lower(regexp_replace(btrim(coalesce(p_term, '')), '\s+', ' ', 'g'));
  v_id integer;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_admin_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  if char_length(v_term) not between 2 and 60 then raise exception 'INVALID_KEYWORD'; end if;
  if p_severity not in ('block', 'flag') then raise exception 'INVALID_KEYWORD'; end if;
  insert into public.banned_keywords (term, severity, created_by) values (v_term, p_severity, v_uid)
  on conflict (term) do update set severity = excluded.severity
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_remove_keyword(p_id integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  delete from public.banned_keywords where id = p_id;
  if not found then raise exception 'KEYWORD_NOT_FOUND'; end if;
end $$;

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_team() to authenticated;
grant execute on function public.admin_find_users(text) to authenticated;
grant execute on function public.admin_set_moderator(uuid, public.moderation_scope, text) to authenticated;
grant execute on function public.admin_remove_moderator(uuid) to authenticated;
grant execute on function public.admin_settings() to authenticated;
grant execute on function public.admin_update_setting(text, jsonb) to authenticated;
grant execute on function public.admin_categories() to authenticated;
grant execute on function public.admin_save_category(smallint, text, boolean, smallint) to authenticated;
grant execute on function public.admin_keywords() to authenticated;
grant execute on function public.admin_add_keyword(text, text) to authenticated;
grant execute on function public.admin_remove_keyword(integer) to authenticated;
