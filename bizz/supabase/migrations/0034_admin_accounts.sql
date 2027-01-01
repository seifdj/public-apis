-- 0034_admin_accounts.sql — Full account management for admins, and messages to users.
--
-- * admin_users(), admin_user_counts(): every account, searchable and filtered (sellers, clients, Bizz+, suspended…).
-- * admin_user_detail(): one account: profile, shop, figures, Bizz+, credits, sanctions, and the admin journal.
-- * Actions on an account, each written to `admin_audit`: offer Bizz+ (grant/end, from 0033, now journaled),
--   offer publication credits, send a message (notification + push), warn, suspend, lift a suspension,
--   leave an internal note.
-- * Announcements: a message to a group (everyone, sellers, clients, Bizz+, a department, a city), as a
--   notification + push, and optionally as a banner in the app for a few days. Ten per day at most.
--
-- As everywhere, the admin right is read from the profiles table at call time.

-- ---------------------------------------------------------------------------
-- Journal of admin actions (internal notes included). Read through admin_user_detail only.
-- ---------------------------------------------------------------------------
create table public.admin_audit (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid references public.profiles(id) on delete set null,
  user_id    uuid references public.profiles(id) on delete cascade,
  action     text not null,
  details    jsonb not null default '{}',
  created_at timestamptz not null default now(),
  constraint admin_audit_action check (action in ('grant_plus', 'end_plus', 'credits', 'message', 'warn', 'suspend', 'unsuspend', 'note', 'announce'))
);
create index admin_audit_user on public.admin_audit (user_id, created_at desc);
create index admin_audit_admin on public.admin_audit (admin_id) where admin_id is not null;
create index admin_audit_recent on public.admin_audit (created_at desc);
alter table public.admin_audit enable row level security;   -- no policy: functions only

create function private.admin_log(p_user uuid, p_action text, p_details jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit (admin_id, user_id, action, details) values (auth.uid(), p_user, p_action, coalesce(p_details, '{}'));
$$;

/** Screens a notification may open; anything else opens nothing. Kept in sync with notificationTarget() in the app. */
create function private.admin_open_ok(p_open text) returns boolean
language sql immutable set search_path = '' as $$
  select p_open is null or p_open in ('studio', 'publish', 'publish_more', 'referral', 'search')
$$;

/** Admin, not targeting themselves or another admin (for sanctions). */
create function private.admin_check_target(p_user uuid, p_sanction boolean) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.profiles where id = p_user and deleted_at is null) then raise exception 'USER_NOT_FOUND'; end if;
  if p_sanction and (p_user = auth.uid() or private.is_admin_db(p_user)) then raise exception 'CANNOT_TARGET_ADMIN'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Groups of people (accounts, and announcements)
-- ---------------------------------------------------------------------------
/**
 * The people of a group. p_audience: all, sellers (an active shop), clients (no shop), plus (Bizz+ running),
 * department (p_zone = code, from the person's city), city (p_zone = city id). Deleted accounts never.
 */
create function private.audience_users(p_audience text, p_zone text) returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_audience not in ('all', 'sellers', 'clients', 'plus', 'department', 'city') then raise exception 'INVALID_AUDIENCE'; end if;
  if p_audience in ('department', 'city') and nullif(btrim(coalesce(p_zone, '')), '') is null then raise exception 'INVALID_AUDIENCE'; end if;
  return query
    select p.id from public.profiles p
      left join public.cities c on c.id = p.city_id
     where p.deleted_at is null and p.username is not null
       and case p_audience
             when 'all' then true
             when 'sellers' then exists (select 1 from public.shops s where s.owner_id = p.id and s.deleted_at is null and s.status = 'active')
             when 'clients' then not exists (select 1 from public.shops s where s.owner_id = p.id and s.deleted_at is null)
             when 'plus' then exists (select 1 from public.subscriptions x where x.user_id = p.id and x.expires_at > now())
             when 'department' then c.department = upper(btrim(p_zone))
             when 'city' then p.city_id::text = btrim(p_zone)
           end;
end $$;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
/** One account in the list (search by pseudo, name or shop; filter; 30 per page). */
create function public.admin_users(p_query text default null, p_filter text default 'all', p_offset integer default 0)
returns table (id uuid, username text, display_name text, avatar_url text, city_name text, created_at timestamptz,
               shop_name text, shop_slug text, shop_status text, plus_until timestamptz, suspended_until timestamptz,
               is_admin boolean, is_moderator boolean, phone_verified boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := private.immutable_unaccent(lower(btrim(coalesce(p_query, ''))));
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if p_filter not in ('all', 'sellers', 'clients', 'plus', 'suspended', 'new', 'staff') then raise exception 'INVALID_FILTER'; end if;
  return query
    select p.id, p.username::text, p.display_name, p.avatar_url, c.name, p.created_at,
           sh.name, sh.slug::text, sh.status::text, sub.expires_at, p.suspended_until, p.is_admin, p.is_moderator, p.phone_verified
      from public.profiles p
      left join public.cities c on c.id = p.city_id
      left join public.shops sh on sh.owner_id = p.id and sh.deleted_at is null
      left join public.subscriptions sub on sub.user_id = p.id
     where p.deleted_at is null and p.username is not null
       and (v_q = '' or p.username::text like replace(v_q, ' ', '_') || '%'
            or private.immutable_unaccent(lower(p.display_name)) like '%' || v_q || '%'
            or private.immutable_unaccent(lower(coalesce(sh.name, ''))) like '%' || v_q || '%')
       and case p_filter
             when 'all' then true
             when 'sellers' then sh.id is not null and sh.status = 'active'
             when 'clients' then sh.id is null
             when 'plus' then sub.expires_at > now()
             when 'suspended' then p.suspended_until > now()
             when 'new' then p.created_at >= now() - interval '7 days'
             when 'staff' then p.is_admin or p.is_moderator
           end
     order by (v_q <> '' and p.username::text = v_q) desc, p.created_at desc
     limit 30 offset greatest(coalesce(p_offset, 0), 0);
end $$;

create function public.admin_user_counts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return (
    select jsonb_build_object(
      'all', count(*),
      'sellers', count(*) filter (where exists (select 1 from public.shops s where s.owner_id = p.id and s.deleted_at is null and s.status = 'active')),
      'clients', count(*) filter (where not exists (select 1 from public.shops s where s.owner_id = p.id and s.deleted_at is null)),
      'plus', count(*) filter (where exists (select 1 from public.subscriptions x where x.user_id = p.id and x.expires_at > now())),
      'suspended', count(*) filter (where p.suspended_until > now()),
      'new', count(*) filter (where p.created_at >= now() - interval '7 days'),
      'staff', count(*) filter (where p.is_admin or p.is_moderator))
      from public.profiles p where p.deleted_at is null and p.username is not null);
end $$;

/** Everything about one account, for its admin page. */
create function public.admin_user_detail(p_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
  sh public.shops;
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  select * into p from public.profiles where id = p_user_id and deleted_at is null;
  if not found then raise exception 'USER_NOT_FOUND'; end if;
  select * into sh from public.shops where owner_id = p_user_id and deleted_at is null;
  return jsonb_build_object(
    'id', p.id, 'username', p.username::text, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
    'created_at', p.created_at, 'phone_verified', p.phone_verified, 'is_admin', p.is_admin, 'is_moderator', p.is_moderator,
    'suspended_until', case when p.suspended_until > now() then p.suspended_until end,
    'last_sign_in_at', (select to_jsonb(u)->>'last_sign_in_at' from auth.users u where u.id = p.id),   -- read as json: the local test stub of auth.users has no such column
    'city', (select c.name || ' (' || c.department || ')' from public.cities c where c.id = p.city_id),
    'shop', case when sh.id is null then null else jsonb_build_object(
      'id', sh.id, 'name', sh.name, 'slug', sh.slug::text, 'status', sh.status, 'is_founder', sh.is_founder,
      'followers', sh.followers_count, 'rating_avg', sh.rating_avg, 'rating_count', sh.rating_count, 'created_at', sh.created_at) end,
    'stats', jsonb_build_object(
      'posts_live', (select count(*) from public.posts x where x.author_id = p.id and x.deleted_at is null and x.visibility = 'visible' and x.status in ('available', 'reserved') and x.expires_at > now()),
      'posts_total', (select count(*) from public.posts x where x.author_id = p.id and x.deleted_at is null),
      'posts_hidden', (select count(*) from public.posts x where x.author_id = p.id and x.deleted_at is null and x.visibility = 'hidden_by_moderation'),
      'reports_open', (select count(*) from public.reports r where r.status = 'open' and (r.shop_id = sh.id or r.message_id in (select m.id from public.messages m where m.sender_id = p.id))),
      'reports_total', (select count(*) from public.reports r where r.shop_id = sh.id or r.message_id in (select m.id from public.messages m where m.sender_id = p.id)),
      'sanctions', (select count(*) from public.moderation_actions a where a.target_user_id = p.id and a.action in ('hide_post', 'remove_post', 'delete_message', 'suspend_shop', 'warn', 'hide_review')),
      'messages_30d', (select count(*) from public.messages m where m.sender_id = p.id and m.created_at >= now() - interval '30 days'),
      'credits', coalesce((select sum(c.remaining) from public.post_credits c where c.user_id = p.id and c.remaining > 0 and c.expires_at > now()), 0)),
    'plus', (select jsonb_build_object('until', x.expires_at, 'source', x.source, 'active', x.expires_at > now()) from public.subscriptions x where x.user_id = p.id),
    -- the admin journal and the moderation decisions about this person, newest first
    'history', coalesce((
      select jsonb_agg(h order by h.at desc) from (
        select 'admin' as origin, a.action as kind, a.details, a.created_at as at,
               (select q.display_name from public.profiles q where q.id = a.admin_id) as by_name
          from public.admin_audit a where a.user_id = p.id
        union all
        select 'moderation', m.action::text, jsonb_build_object('reason', m.reason, 'until', m.suspended_until, 'reverted', m.reverted_at is not null, 'appeal', m.appeal_status), m.created_at,
               (select q.display_name from public.profiles q where q.id = m.moderator_id)
          from public.moderation_actions m where m.target_user_id = p.id and m.action <> 'ignore'
        order by 4 desc limit 40) h), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------------
-- Actions on an account
-- ---------------------------------------------------------------------------
/** Bizz+ offered: same as 0033, written to the journal. */
create or replace function public.admin_grant_plus(p_user_id uuid, p_days integer, p_note text default null) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_end timestamptz;
begin
  perform private.admin_check_target(p_user_id, false);
  if p_days is null or p_days < 1 or p_days > 366 then raise exception 'INVALID_DAYS'; end if;
  if exists (select 1 from public.subscriptions where user_id = p_user_id and source = 'store' and expires_at > now()) then
    raise exception 'PLUS_FROM_STORE';
  end if;
  insert into public.subscriptions as s (user_id, source, expires_at, granted_by, note)
  values (p_user_id, 'gift', now() + make_interval(days => p_days), v_uid, nullif(left(btrim(coalesce(p_note, '')), 200), ''))
  on conflict (user_id) do update
     set source = 'gift',
         expires_at = greatest(s.expires_at, now()) + make_interval(days => p_days),
         granted_by = v_uid, note = coalesce(excluded.note, s.note), updated_at = now()
  returning expires_at into v_end;
  insert into public.notifications (user_id, kind, title, body, data)
  values (p_user_id, 'system', 'Bizz+ offert', 'Tu as Bizz+ jusqu’au ' || to_char(v_end at time zone 'Europe/Paris', 'DD/MM/YYYY')
          || '. Toutes les options du Studio boutique sont débloquées.', jsonb_build_object('plus', true));
  perform private.admin_log(p_user_id, 'grant_plus', jsonb_build_object('days', p_days, 'until', v_end));
  return v_end;
end $$;

create or replace function public.admin_end_plus(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.admin_check_target(p_user_id, false);
  if exists (select 1 from public.subscriptions where user_id = p_user_id and source = 'store' and expires_at > now()) then
    raise exception 'PLUS_FROM_STORE';
  end if;
  delete from public.subscriptions where user_id = p_user_id and source = 'gift';
  if found then perform private.admin_log(p_user_id, 'end_plus'); end if;
end $$;

-- the account list replaces the Bizz+ search of 0033
drop function public.admin_plus_lookup(text);

/** Publication credits offered (1 to 100), valid for the usual credit validity. */
create function public.admin_give_credits(p_user_id uuid, p_amount integer, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.admin_check_target(p_user_id, false);
  if p_amount is null or p_amount < 1 or p_amount > 100 then raise exception 'INVALID_AMOUNT'; end if;
  perform private.grant_post_credits(p_user_id, p_amount, 'admin', nullif(left(btrim(coalesce(p_note, '')), 200), ''));
  insert into public.notifications (user_id, kind, title, body, data)
  values (p_user_id, 'system', 'Publications offertes',
          case when p_amount > 1 then p_amount || ' publications offertes par l’équipe Bizz.' else '1 publication offerte par l’équipe Bizz.' end,
          jsonb_build_object('admin', true, 'open', 'publish'));
  perform private.admin_log(p_user_id, 'credits', jsonb_build_object('amount', p_amount));
end $$;

/** A message from the Bizz team to one person: a notification (with push), and it may open a screen. */
create function public.admin_message_user(p_user_id uuid, p_title text, p_body text, p_open text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
begin
  perform private.admin_check_target(p_user_id, false);
  if char_length(v_title) not between 2 and 60 or char_length(v_body) not between 2 and 500 then raise exception 'INVALID_MESSAGE'; end if;
  if not private.admin_open_ok(p_open) then raise exception 'INVALID_MESSAGE'; end if;
  insert into public.notifications (user_id, kind, title, body, data)
  values (p_user_id, 'system', v_title, v_body, jsonb_strip_nulls(jsonb_build_object('admin', true, 'open', p_open)));
  perform private.admin_log(p_user_id, 'message', jsonb_strip_nulls(jsonb_build_object('title', v_title, 'body', v_body, 'open', p_open)));
end $$;

/** Where a decision about this person is filed (the zone of their shop, else of their city). */
create function private.admin_target_zone(p_user uuid, out department text, out city_id integer, out shop_id uuid)
language sql stable security definer set search_path = '' as $$
  select c.department, c.id, sh.id
    from public.profiles p
    left join public.shops sh on sh.owner_id = p.id and sh.deleted_at is null
    join public.cities c on c.id = coalesce(sh.city_id, p.city_id)
   where p.id = p_user
$$;

/** Warning or suspension, as a moderation decision: the person is told why and can contest it. */
create function public.admin_sanction(p_user_id uuid, p_action text, p_reason text, p_days integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_reason text := left(btrim(coalesce(p_reason, '')), 500);
  v_until timestamptz;
  z record;
begin
  perform private.admin_check_target(p_user_id, true);
  if p_action not in ('warn', 'suspend') then raise exception 'INVALID_ACTION'; end if;
  if char_length(v_reason) < 5 then raise exception 'REASON_REQUIRED'; end if;
  select * into z from private.admin_target_zone(p_user_id);
  if z.department is null then raise exception 'USER_NOT_FOUND'; end if;
  if p_action = 'suspend' then
    if p_days is null or p_days < 1 or p_days > 365 then raise exception 'INVALID_DURATION'; end if;
    v_until := now() + make_interval(days => p_days);
    update public.profiles set suspended_until = greatest(coalesce(suspended_until, v_until), v_until) where id = p_user_id;
    update public.shops set status = 'suspended' where owner_id = p_user_id and status = 'active';
  end if;
  insert into public.moderation_actions (moderator_id, action, target_type, target_user_id, shop_id, reason, suspended_until, department, city_id)
  values (auth.uid(), case when p_action = 'warn' then 'warn' else 'suspend_shop' end::public.moderation_action_kind, 'shop', p_user_id, z.shop_id,
          v_reason, v_until, z.department, z.city_id);
  perform private.admin_log(p_user_id, p_action, jsonb_strip_nulls(jsonb_build_object('reason', v_reason, 'days', p_days)));
end $$;

/** Lifts the running suspension(s). */
create function public.admin_unsuspend(p_user_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_reason text := coalesce(nullif(left(btrim(coalesce(p_reason, '')), 500), ''), 'Ta suspension est levée. Ton compte et ta boutique sont de nouveau actifs.');
  a record;
  v_done boolean := false;
begin
  perform private.admin_check_target(p_user_id, true);
  if char_length(v_reason) < 5 then raise exception 'REASON_REQUIRED'; end if;
  for a in select m.id from public.moderation_actions m
            where m.target_user_id = p_user_id and m.action = 'suspend_shop' and m.reverted_at is null order by m.created_at loop
    perform private.revert_action(a.id, auth.uid(), v_reason);
    v_done := true;
  end loop;
  if not v_done then
    -- suspended without a decision on file (should not happen): lift it anyway
    if not exists (select 1 from public.profiles where id = p_user_id and suspended_until > now()) then raise exception 'NOT_SUSPENDED'; end if;
    update public.profiles set suspended_until = null where id = p_user_id;
    update public.shops set status = 'active' where owner_id = p_user_id and status = 'suspended';
  end if;
  perform private.admin_log(p_user_id, 'unsuspend', jsonb_build_object('reason', v_reason));
end $$;

/** A note only admins see, on the account page. */
create function public.admin_add_note(p_user_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_text text := btrim(coalesce(p_text, ''));
begin
  perform private.admin_check_target(p_user_id, false);
  if char_length(v_text) not between 2 and 500 then raise exception 'INVALID_NOTE'; end if;
  perform private.admin_log(p_user_id, 'note', jsonb_build_object('text', v_text));
end $$;

-- ---------------------------------------------------------------------------
-- Announcements
-- ---------------------------------------------------------------------------
create table public.announcements (
  id           uuid primary key default gen_random_uuid(),
  audience     text not null,
  zone         text,
  title        text not null,
  body         text not null,
  open         text,
  banner_until timestamptz,          -- shown as a banner in the app until then (null: notification only)
  recipients   integer not null default 0,
  sent_by      uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  constraint announcements_audience check (audience in ('all', 'sellers', 'clients', 'plus', 'department', 'city')),
  constraint announcements_title check (char_length(title) between 2 and 60),
  constraint announcements_body check (char_length(body) between 2 and 500)
);
create index announcements_recent on public.announcements (created_at desc);
create index announcements_banner on public.announcements (banner_until) where banner_until is not null;
create index announcements_sent_by on public.announcements (sent_by) where sent_by is not null;
alter table public.announcements enable row level security;   -- functions only

create table public.announcement_dismissals (
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (announcement_id, user_id)
);
create index announcement_dismissals_user on public.announcement_dismissals (user_id);
alter table public.announcement_dismissals enable row level security;   -- functions only

/** How many people a group holds, before sending. */
create function public.admin_audience_count(p_audience text, p_zone text default null) returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return (select count(*) from private.audience_users(p_audience, p_zone));
end $$;

/** Sends an announcement to a group; p_banner_days 0 = notification only, 1 to 30 = also a banner in the app. */
create function public.admin_announce(p_audience text, p_zone text, p_title text, p_body text, p_open text default null, p_banner_days integer default 0) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_zone text := nullif(upper(btrim(coalesce(p_zone, ''))), '');
  v_id uuid;
  v_count integer;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_admin_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  if char_length(v_title) not between 2 and 60 or char_length(v_body) not between 2 and 500 or not private.admin_open_ok(p_open) then raise exception 'INVALID_MESSAGE'; end if;
  if p_banner_days is null or p_banner_days < 0 or p_banner_days > 30 then raise exception 'INVALID_DAYS'; end if;
  if p_audience not in ('department', 'city') then v_zone := null; end if;
  if p_audience = 'city' and (v_zone !~ '^[0-9]+$' or not exists (select 1 from public.cities where id = v_zone::integer)) then raise exception 'INVALID_AUDIENCE'; end if;
  if (select count(*) from public.announcements where created_at > now() - interval '24 hours') >= 10 then raise exception 'TOO_MANY_ANNOUNCEMENTS'; end if;

  insert into public.announcements (audience, zone, title, body, open, banner_until, sent_by)
  values (p_audience, v_zone, v_title, v_body, p_open, case when p_banner_days > 0 then now() + make_interval(days => p_banner_days) end, v_uid)
  returning id into v_id;
  insert into public.notifications (user_id, kind, title, body, data)
  select a.u, 'system', v_title, v_body, jsonb_strip_nulls(jsonb_build_object('admin', true, 'open', p_open, 'announcement_id', v_id))
    from private.audience_users(p_audience, v_zone) as a(u);
  get diagnostics v_count = row_count;
  update public.announcements set recipients = v_count where id = v_id;
  perform private.admin_log(null, 'announce', jsonb_build_object('announcement_id', v_id, 'audience', p_audience, 'recipients', v_count));
  return v_count;
end $$;

create function public.admin_announcements()
returns table (id uuid, audience text, zone text, zone_label text, title text, body text, open text, banner_until timestamptz,
               recipients integer, dismissed integer, sent_by_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return query
    select a.id, a.audience, a.zone,
           case when a.audience = 'city' then (select c.name from public.cities c where c.id::text = a.zone) else a.zone end,
           a.title, a.body, a.open, a.banner_until, a.recipients,
           (select count(*)::integer from public.announcement_dismissals d where d.announcement_id = a.id),
           (select q.display_name from public.profiles q where q.id = a.sent_by), a.created_at
      from public.announcements a order by a.created_at desc limit 50;
end $$;

/** Stops showing an announcement as a banner (notifications already sent stay). */
create function public.admin_end_banner(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  update public.announcements set banner_until = now() where id = p_id and banner_until > now();
end $$;

/** The banner the signed-in person should see now (newest of their groups, not closed by them), or nothing. */
create function public.current_announcement()
returns table (id uuid, title text, body text, open text)
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  return query
    select a.id, a.title, a.body, a.open
      from public.announcements a
     where a.banner_until > now()
       and not exists (select 1 from public.announcement_dismissals d where d.announcement_id = a.id and d.user_id = v_uid)
       and v_uid in (select private.audience_users(a.audience, a.zone))
     order by a.created_at desc limit 1;
end $$;

create function public.dismiss_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  insert into public.announcement_dismissals (announcement_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- Grants + footer
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.admin_users(text, text, integer), public.admin_user_counts(), public.admin_user_detail(uuid),
  public.admin_give_credits(uuid, integer, text), public.admin_message_user(uuid, text, text, text), public.admin_sanction(uuid, text, text, integer),
  public.admin_unsuspend(uuid, text), public.admin_add_note(uuid, text), public.admin_audience_count(text, text),
  public.admin_announce(text, text, text, text, text, integer), public.admin_announcements(), public.admin_end_banner(uuid),
  public.current_announcement(), public.dismiss_announcement(uuid), public.admin_grant_plus(uuid, integer, text), public.admin_end_plus(uuid)
  to authenticated;
