-- 0069_sponsored_shop.sql — A shop put forward at the top of the Top tab (owner's request, 2026-12-25).
--
-- First way for Bizz to earn: a seller's shop is shown above the ranking of the Top tab, with the word
-- « Sponsorisé », to the people who look around its city. The ranking itself is untouched under it.
--   - One spot per city: while a shop of a city is put forward, no other shop of that city can be.
--   - Shown within 30 km of the shop; if two spots reach the same person, the closest shop is shown.
--   - For now an admin gives the spot (to try it with a few shops before in-app purchases exist);
--     `source` says whether it was given or bought, as for Bizz+.
--   - What it brings is counted: how many times the card was seen, how many times the shop was opened
--     from it, and the followers gained while it ran. The seller and the admin read the same figures.

create table public.shop_sponsorships (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  city_id     integer not null references public.cities(id),   -- the city of the shop when the spot was given
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz not null,
  source      text not null default 'gift',
  granted_by  uuid references public.profiles(id) on delete set null,
  views       integer not null default 0,
  visits      integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint shop_sponsorships_source check (source in ('gift', 'store')),
  constraint shop_sponsorships_period check (ends_at > starts_at)
);
create index shop_sponsorships_running on public.shop_sponsorships (ends_at);
create index shop_sponsorships_shop on public.shop_sponsorships (shop_id, ends_at desc);
create index shop_sponsorships_city on public.shop_sponsorships (city_id, ends_at desc);
create index shop_sponsorships_granted_by on public.shop_sponsorships (granted_by) where granted_by is not null;
-- read and written through the functions below only
alter table public.shop_sponsorships enable row level security;
revoke all on public.shop_sponsorships from anon, authenticated;

/** The shop put forward around where I look, if any: its spot is running and it sits within 30 km. With its three latest pictures. */
create function public.sponsored_shop(
  p_lat double precision default null,
  p_lng double precision default null,
  p_city_id integer default null
) returns table (
  sponsorship_id uuid, id uuid, slug text, name text, avatar_url text, theme text, tagline text, owner_id uuid,
  city_name text, distance_km numeric, rating_avg numeric, rating_count integer, following boolean, covers jsonb
)
language sql stable security definer set search_path = '' as $$
  with params as (
    select (select auth.uid()) as uid, private.search_origin(p_lat, p_lng, p_city_id) as origin
  )
  select sp.id, s.id, s.slug::text, s.name, s.avatar_url, s.theme, s.tagline, s.owner_id,
         c.name, round((extensions.ST_Distance(s.location, params.origin) / 1000.0)::numeric, 1),
         s.rating_avg, s.rating_count,
         exists (select 1 from public.follows f where f.follower_id = params.uid and f.shop_id = s.id),
         coalesce((select jsonb_agg(x.cover)
                     from (select (select jsonb_build_object('kind', m.kind, 'storage_path', m.storage_path, 'playback_id', m.mux_playback_id)
                                     from public.post_media m
                                    where m.post_id = p.id and (m.kind <> 'video' or m.video_state = 'ready')
                                    order by m.position limit 1) as cover
                             from public.posts p
                            where p.shop_id = s.id and p.deleted_at is null and p.visibility = 'visible'
                              and (p.is_showcase or (p.status = 'available' and p.expires_at > now()))
                            order by p.published_at desc
                            limit 3) x
                    where x.cover is not null), '[]'::jsonb)
    from public.shop_sponsorships sp
    join public.shops s on s.id = sp.shop_id
    join public.cities c on c.id = s.city_id
    cross join params
   where sp.starts_at <= now() and sp.ends_at > now()
     and s.status = 'active' and s.deleted_at is null
     and params.uid is not null and params.origin is not null
     and not private.is_blocked_between(params.uid, s.owner_id)
     and extensions.ST_DWithin(s.location, params.origin, 30000)
   order by extensions.ST_Distance(s.location, params.origin), sp.starts_at
   limit 1
$$;

/** Counts one view of the card, or one opening of the shop from it. The owner looking at their own card is not counted. */
create function public.record_sponsor_event(p_id uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_kind is null or p_kind not in ('view', 'visit') then raise exception 'INVALID_KIND'; end if;
  update public.shop_sponsorships sp
     set views = sp.views + (p_kind = 'view')::integer,
         visits = sp.visits + (p_kind = 'visit')::integer
   where sp.id = p_id and sp.starts_at <= now() and sp.ends_at > now()
     and not exists (select 1 from public.shops s where s.id = sp.shop_id and s.owner_id = auth.uid());
end $$;

/** The spot of my shop while it runs: until when, and what it brought so far. */
create function public.my_sponsorship()
returns table (id uuid, city_name text, starts_at timestamptz, ends_at timestamptz, views integer, visits integer, new_followers integer)
language sql stable security definer set search_path = '' as $$
  select sp.id, c.name, sp.starts_at, sp.ends_at, sp.views, sp.visits,
         (select count(*)::integer from public.follows f where f.shop_id = sp.shop_id and f.created_at >= sp.starts_at and f.created_at < sp.ends_at)
    from public.shop_sponsorships sp
    join public.shops s on s.id = sp.shop_id
    join public.cities c on c.id = sp.city_id
   where s.owner_id = (select auth.uid()) and s.deleted_at is null
     and sp.starts_at <= now() and sp.ends_at > now()
   order by sp.ends_at desc
   limit 1
$$;

-- ---------------------------------------------------------------------------
-- Admin: give the spot, end it, read what it brings
-- the journal of what admins do to an account learns the two new actions
alter table public.admin_audit drop constraint admin_audit_action;
alter table public.admin_audit add constraint admin_audit_action check (action in (
  'grant_plus', 'end_plus', 'credits', 'message', 'warn', 'suspend', 'unsuspend', 'note', 'announce', 'sponsor', 'sponsor_end'));

-- ---------------------------------------------------------------------------
/** For the account page: the city of the shop, its running spot with its figures (or its last one), and who holds the city's spot otherwise. */
create function public.admin_shop_sponsorship(p_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shops;
  v_last jsonb;
  v_taken text;
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  select * into s from public.shops where owner_id = p_user_id and deleted_at is null;
  if not found then return jsonb_build_object('has_shop', false); end if;
  select jsonb_build_object('id', sp.id, 'starts_at', sp.starts_at, 'ends_at', sp.ends_at, 'running', sp.starts_at <= now() and sp.ends_at > now(),
                            'views', sp.views, 'visits', sp.visits,
                            'new_followers', (select count(*) from public.follows f where f.shop_id = sp.shop_id and f.created_at >= sp.starts_at and f.created_at < sp.ends_at))
    into v_last
    from public.shop_sponsorships sp where sp.shop_id = s.id order by sp.ends_at desc limit 1;
  select o.name into v_taken
    from public.shop_sponsorships sp join public.shops o on o.id = sp.shop_id
   where sp.city_id = s.city_id and sp.shop_id <> s.id and sp.starts_at <= now() and sp.ends_at > now()
   order by sp.ends_at desc limit 1;
  return jsonb_build_object('has_shop', true, 'city', (select c.name from public.cities c where c.id = s.city_id), 'last', v_last, 'taken_by', v_taken);
end $$;

/** Puts the shop of this account forward for some days (added to the current end if its spot is already running). One spot per city: SPOT_TAKEN. */
create function public.admin_grant_sponsorship(p_user_id uuid, p_days integer) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  s public.shops;
  v_end timestamptz;
  v_city text;
begin
  perform private.admin_check_target(p_user_id, false);
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'INVALID_DAYS'; end if;
  select * into s from public.shops where owner_id = p_user_id and deleted_at is null and status = 'active' for update;
  if not found then raise exception 'NO_SHOP'; end if;
  if exists (select 1 from public.shop_sponsorships sp
              where sp.city_id = s.city_id and sp.shop_id <> s.id and sp.starts_at <= now() and sp.ends_at > now()) then
    raise exception 'SPOT_TAKEN';
  end if;
  update public.shop_sponsorships sp
     set ends_at = sp.ends_at + make_interval(days => p_days)
   where sp.id = (select x.id from public.shop_sponsorships x where x.shop_id = s.id and x.starts_at <= now() and x.ends_at > now() order by x.ends_at desc limit 1)
  returning sp.ends_at into v_end;
  if v_end is null then
    insert into public.shop_sponsorships (shop_id, city_id, ends_at, source, granted_by)
    values (s.id, s.city_id, now() + make_interval(days => p_days), 'gift', auth.uid())
    returning ends_at into v_end;
  end if;
  select c.name into v_city from public.cities c where c.id = s.city_id;
  insert into public.notifications (user_id, kind, title, body, data)
  values (p_user_id, 'system', 'Ta boutique est mise en avant',
          'Elle apparaît en tête de l’onglet Top autour de ' || v_city || ', avec la mention « Sponsorisé », jusqu’au '
          || to_char(v_end at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI') || '.',
          jsonb_build_object('sponsored', true));
  perform private.admin_log(p_user_id, 'sponsor', jsonb_build_object('days', p_days, 'until', v_end));
  return v_end;
end $$;

/** Ends the running spot of this account's shop now. Its figures are kept. */
create function public.admin_end_sponsorship(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.admin_check_target(p_user_id, false);
  update public.shop_sponsorships sp set ends_at = now()
   where sp.shop_id in (select s.id from public.shops s where s.owner_id = p_user_id)
     and sp.starts_at < now() and sp.ends_at > now();
  if found then perform private.admin_log(p_user_id, 'sponsor_end', '{}'::jsonb); end if;
end $$;

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.sponsored_shop(double precision, double precision, integer) to authenticated;
grant execute on function public.record_sponsor_event(uuid, text) to authenticated;
grant execute on function public.my_sponsorship() to authenticated;
grant execute on function public.admin_shop_sponsorship(uuid) to authenticated;
grant execute on function public.admin_grant_sponsorship(uuid, integer) to authenticated;
grant execute on function public.admin_end_sponsorship(uuid) to authenticated;
