-- 0018_seller_stats.sql — Step 7: seller space. Daily statistics and the dashboard.
--
-- Raw views (post_views, one row per person, post and hour) are kept three days. Every ten minutes
-- a job rewrites the daily totals of today and yesterday (idempotent), then purges the older raw
-- rows. The dashboard reads the daily tables for old days and the raw rows for the last two days,
-- so its numbers are exact at any time, not ten minutes late.

create table public.post_stats_daily (
  post_id uuid not null references public.posts(id) on delete cascade,
  day     date not null,
  views   integer not null default 0,
  primary key (post_id, day)
);
create table public.shop_stats_daily (
  shop_id       uuid not null references public.shops(id) on delete cascade,
  day           date not null,
  views         integer not null default 0,
  messages      integer not null default 0,   -- messages received from clients
  new_followers integer not null default 0,
  primary key (shop_id, day)
);
create index post_stats_daily_day on public.post_stats_daily (day);

-- No direct access: sellers read their numbers through seller_dashboard() and post_stats().
alter table public.post_stats_daily enable row level security;
alter table public.shop_stats_daily enable row level security;

/** Paris calendar day of a timestamp. */
create or replace function private.paris_day(p_at timestamptz) returns date
language sql immutable set search_path = '' as $$
  select (p_at at time zone 'Europe/Paris')::date
$$;

/** Views of a shop's posts per post and day since p_from: rolled-up days, plus live counts for today and yesterday. */
create or replace function private.shop_views(p_shop_id uuid, p_from date)
returns table (post_id uuid, day date, views integer)
language sql stable security definer set search_path = '' as $$
  select d.post_id, d.day, d.views
    from public.post_stats_daily d join public.posts p on p.id = d.post_id
   where p.shop_id = p_shop_id and d.day >= p_from and d.day < private.paris_today() - 1
  union all
  select v.post_id, private.paris_day(v.viewed_hour), count(*)::integer
    from public.post_views v join public.posts p on p.id = v.post_id
   where p.shop_id = p_shop_id
     and private.paris_day(v.viewed_hour) >= greatest(p_from, private.paris_today() - 1)
   group by 1, 2
$$;

/** Every ten minutes: daily totals of today and yesterday, post counters, purge of old raw views. */
create or replace function private.rollup_stats() returns void
language plpgsql security definer set search_path = '' as $$
declare v_from date := private.paris_today() - 1;
begin
  insert into public.post_stats_daily (post_id, day, views)
  select v.post_id, private.paris_day(v.viewed_hour), count(*)
    from public.post_views v
   where private.paris_day(v.viewed_hour) >= v_from
   group by 1, 2
  on conflict (post_id, day) do update set views = excluded.views;

  insert into public.shop_stats_daily (shop_id, day, views, messages, new_followers)
  select x.shop_id, x.day, sum(x.views), sum(x.messages), sum(x.new_followers)
    from (
      select p.shop_id, d.day, d.views, 0 as messages, 0 as new_followers
        from public.post_stats_daily d join public.posts p on p.id = d.post_id where d.day >= v_from
      union all
      select c.shop_id, private.paris_day(m.created_at), 0, 1, 0
        from public.messages m join public.conversations c on c.id = m.conversation_id
       where m.sender_id = c.client_id and private.paris_day(m.created_at) >= v_from
      union all
      select f.shop_id, private.paris_day(f.created_at), 0, 0, 1
        from public.follows f where private.paris_day(f.created_at) >= v_from
    ) x
   group by 1, 2
  on conflict (shop_id, day) do update set views = excluded.views, messages = excluded.messages, new_followers = excluded.new_followers;

  -- Counters shown in "Mes publications" (the only writer of these two columns).
  update public.posts p set views_count = s.total
    from (select d.post_id, sum(d.views)::integer as total from public.post_stats_daily d
           where d.post_id in (select post_id from public.post_stats_daily where day >= v_from) group by 1) s
   where p.id = s.post_id and p.views_count is distinct from s.total;
  update public.posts p set conversations_count = s.total
    from (select m.post_id, count(distinct m.conversation_id)::integer as total from public.messages m
           where m.post_id is not null group by 1) s
   where p.id = s.post_id and p.conversations_count is distinct from s.total;

  delete from public.post_views where viewed_hour < now() - interval '3 days';
end $$;

/** Everything the seller dashboard shows, for my shop. */
create or replace function public.seller_dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_shop public.shops;
  v_today date := private.paris_today();
  v_result jsonb;
begin
  select * into v_shop from public.shops s where s.owner_id = v_uid and s.deleted_at is null;
  if v_shop.id is null then raise exception 'NO_SHOP'; end if;

  with views as (select * from private.shop_views(v_shop.id, v_today - 13)),
  days as (
    select g::date as day, coalesce((select sum(v.views) from views v where v.day = g::date), 0)::integer as views
      from generate_series(v_today - 6, v_today, interval '1 day') g
  ),
  per_post as (select post_id, sum(views)::integer as views_7d from views where day >= v_today - 6 group by 1),
  top as (
    select p.id, p.title, p.status, p.expires_at, p.price_cents, p.price_mode, p.likes_count, p.saves_count,
           coalesce(pp.views_7d, 0) as views_7d,
           (select count(distinct m.conversation_id) from public.messages m where m.post_id = p.id)::integer as requests,
           (select pm.storage_path from public.post_media pm where pm.post_id = p.id and pm.kind = 'image' order by pm.position limit 1) as cover_path
      from public.posts p left join per_post pp on pp.post_id = p.id
     where p.shop_id = v_shop.id and p.deleted_at is null
     order by coalesce(pp.views_7d, 0) desc, p.published_at desc
     limit 5
  )
  select jsonb_build_object(
    'views_7d', (select coalesce(sum(views), 0) from views where day >= v_today - 6),
    'views_prev_7d', (select coalesce(sum(views), 0) from views where day < v_today - 6),
    'messages_7d', (select count(*) from public.messages m join public.conversations c on c.id = m.conversation_id
                     where c.shop_id = v_shop.id and m.sender_id = c.client_id and private.paris_day(m.created_at) >= v_today - 6),
    'followers', v_shop.followers_count,
    'new_followers_7d', (select count(*) from public.follows f where f.shop_id = v_shop.id and private.paris_day(f.created_at) >= v_today - 6),
    'pending_requests', (select count(*) from public.conversations c where c.seller_id = v_uid and c.is_request_pending),
    'unread', (select coalesce(sum(c.seller_unread), 0) from public.conversations c where c.seller_id = v_uid),
    'days', (select jsonb_agg(jsonb_build_object('day', d.day, 'views', d.views) order by d.day) from days d),
    'top_posts', coalesce((select jsonb_agg(to_jsonb(t)) from top t), '[]'::jsonb)
  ) into v_result;
  return v_result;
end $$;

/** Numbers of one of my posts. */
create or replace function public.post_stats(p_post_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_post public.posts;
  v_today date := private.paris_today();
begin
  select * into v_post from public.posts p where p.id = p_post_id and p.author_id = auth.uid() and p.deleted_at is null;
  if v_post.id is null then raise exception 'POST_NOT_FOUND'; end if;
  return (
    with views as (select * from private.shop_views(v_post.shop_id, date '2000-01-01') where post_id = v_post.id)
    select jsonb_build_object(
      'views_total', (select coalesce(sum(views), 0) from views),
      'views_7d', (select coalesce(sum(views), 0) from views where day >= v_today - 6),
      'likes', v_post.likes_count,
      'saves', v_post.saves_count,
      'requests', (select count(distinct m.conversation_id) from public.messages m where m.post_id = v_post.id)
    )
  );
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-rollup-stats', '*/10 * * * *', 'select private.rollup_stats()');
  end if;
end $$;

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.seller_dashboard() to authenticated;
grant execute on function public.post_stats(uuid) to authenticated;
