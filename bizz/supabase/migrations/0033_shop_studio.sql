-- 0033 Shop studio: free shops customise about half of their page, Bizz+ shops all of it.
--
-- * `subscriptions`: one row per person with Bizz+. Filled by the store purchases later (step 9, RevenueCat)
--   and, until then and for gifts, by an admin. `shops.plus_until` mirrors the end date so that anyone
--   can see that a shop is Bizz+ (badge) and the page can show its full look.
-- * `shops.style`: the look of the page (second colour, background, avatar frame, name font, grid,
--   pinned articles, labels, scrolling banner, cover zoom). Written only through `save_shop_style`,
--   which refuses a Bizz+ option without Bizz+ (PLUS_REQUIRED). The colour (`theme`) moves there too.
-- * When Bizz+ ends nothing is deleted: the app shows the free version of the look until it comes back.

-- ---------------------------------------------------------------------------
-- Bizz+
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  source      text not null,                -- 'store' (in-app purchase, step 9) or 'gift' (offered by an admin)
  product     text,
  expires_at  timestamptz not null,
  granted_by  uuid references public.profiles(id) on delete set null,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint subscriptions_source check (source in ('store', 'gift')),
  constraint subscriptions_note check (note is null or char_length(note) <= 200)
);
alter table public.subscriptions enable row level security;
grant select on public.subscriptions to authenticated;
create policy subscriptions_select_own on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));

alter table public.shops
  add column plus_until timestamptz,
  add column style      jsonb not null default '{}'::jsonb;

create function private.sync_shop_plus() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.shops set plus_until = null where owner_id = old.user_id;
    return null;
  end if;
  update public.shops set plus_until = new.expires_at where owner_id = new.user_id and plus_until is distinct from new.expires_at;
  return null;
end $$;
create trigger subscriptions_sync_shop after insert or update or delete on public.subscriptions
  for each row execute function private.sync_shop_plus();

-- a shop opened while Bizz+ is already running gets it at once
create function private.shop_plus_on_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.plus_until := (select s.expires_at from public.subscriptions s where s.user_id = new.owner_id);
  return new;
end $$;
create trigger shops_plus_on_insert before insert on public.shops
  for each row execute function private.shop_plus_on_insert();

-- ---------------------------------------------------------------------------
-- Colours: 6 free, 12 more with Bizz+. The colour is now saved with the rest of the look.
-- ---------------------------------------------------------------------------
alter table public.shops drop constraint shops_theme_known;
alter table public.shops add constraint shops_theme_known check (theme in (
  'orange', 'citron', 'ciel', 'rose', 'menthe', 'lilas',
  'corail', 'mangue', 'soleil', 'peche', 'pomme', 'emeraude', 'lagon', 'azur', 'lavande', 'fuchsia', 'sable', 'argent'));
revoke update (theme) on public.shops from authenticated;

create function private.free_colors() returns text[] language sql immutable set search_path = '' as $$
  select array['orange', 'citron', 'ciel', 'rose', 'menthe', 'lilas']
$$;
create function private.all_colors() returns text[] language sql immutable set search_path = '' as $$
  select array['orange', 'citron', 'ciel', 'rose', 'menthe', 'lilas',
               'corail', 'mangue', 'soleil', 'peche', 'pomme', 'emeraude', 'lagon', 'azur', 'lavande', 'fuchsia', 'sable', 'argent']
$$;

/**
 * Checks and cleans a look sent by the app. Unknown keys are dropped, unknown values refused
 * (INVALID_STYLE), pinned articles must belong to the shop (PINNED_NOT_FOUND), the banner follows
 * the community rules (FORBIDDEN_CONTENT). Returns the stored form.
 */
create function private.clean_shop_style(p jsonb, p_shop_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb := coalesce(p, '{}'::jsonb);
  v_color2 text := nullif(v->>'color2', '');
  v_backdrop text := coalesce(nullif(v->>'backdrop', ''), 'plain');
  v_frame text := coalesce(nullif(v->>'frame', ''), 'circle');
  v_font text := coalesce(nullif(v->>'font', ''), 'default');
  v_grid integer;
  v_pinned uuid[];
  v_tags text[];
  v_banner text := nullif(regexp_replace(btrim(coalesce(v->>'banner', '')), '\s+', ' ', 'g'), '');
  v_zoom boolean := coalesce((v->>'cover_zoom')::boolean, false);
begin
  if jsonb_typeof(v) <> 'object' then raise exception 'INVALID_STYLE'; end if;
  if v_color2 is not null and not (v_color2 = any (private.all_colors())) then raise exception 'INVALID_STYLE'; end if;
  if v_backdrop not in ('plain', 'tint', 'dots', 'stripes', 'waves', 'confetti') then raise exception 'INVALID_STYLE'; end if;
  if v_frame not in ('circle', 'squircle', 'cut', 'flower', 'sticker') then raise exception 'INVALID_STYLE'; end if;
  if v_font not in ('default', 'poster', 'chic', 'script', 'retro') then raise exception 'INVALID_STYLE'; end if;
  if coalesce(v->>'grid', '3') not in ('2', '3') or coalesce(v->>'cover_zoom', 'false') not in ('true', 'false') then raise exception 'INVALID_STYLE'; end if;
  v_grid := coalesce((v->>'grid')::integer, 3);
  if v_grid not in (2, 3) then raise exception 'INVALID_STYLE'; end if;

  if v ? 'pinned' and jsonb_typeof(v->'pinned') = 'array' then
    if exists (select 1 from jsonb_array_elements(v->'pinned') e
                where jsonb_typeof(e) <> 'string' or e #>> '{}' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
      raise exception 'INVALID_STYLE';
    end if;
    select array_agg(x.id order by x.n) into v_pinned
      from (select distinct on (e.value) e.value::uuid as id, e.ord as n
              from jsonb_array_elements_text(v->'pinned') with ordinality e(value, ord)
             order by e.value, e.ord) x;
  end if;
  v_pinned := coalesce(v_pinned, '{}');
  if cardinality(v_pinned) > 3 then raise exception 'INVALID_STYLE'; end if;
  if exists (select 1 from unnest(v_pinned) u(id)
              where not exists (select 1 from public.posts p where p.id = u.id and p.shop_id = p_shop_id and p.deleted_at is null)) then
    raise exception 'PINNED_NOT_FOUND';
  end if;

  if v ? 'tags' and jsonb_typeof(v->'tags') = 'array' then
    select array_agg(t order by t) into v_tags from (select distinct jsonb_array_elements_text(v->'tags') as t) x;
  end if;
  v_tags := coalesce(v_tags, '{}');
  if cardinality(v_tags) > 3 or exists (select 1 from unnest(v_tags) t where t not in (
       'handmade', 'local', 'made_in_france', 'custom', 'second_hand', 'vintage', 'organic', 'eco', 'fast_delivery', 'new_weekly', 'gift_ideas', 'small_batch')) then
    raise exception 'INVALID_STYLE';
  end if;

  if v_banner is not null then
    if char_length(v_banner) > 80 then raise exception 'INVALID_STYLE'; end if;
    if private.find_banned_keyword(v_banner, 'block') is not null then raise exception 'FORBIDDEN_CONTENT'; end if;
  end if;

  return jsonb_build_object('color2', v_color2, 'backdrop', v_backdrop, 'frame', v_frame, 'font', v_font, 'grid', v_grid,
                            'pinned', to_jsonb(v_pinned), 'tags', to_jsonb(v_tags), 'banner', v_banner, 'cover_zoom', v_zoom);
end $$;

/** The Bizz+ options a look uses (same list as `plusFeatures` in src/lib/shopStyle.ts). */
create function private.style_plus_features(p_theme text, s jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array_remove(array[
    case when not (p_theme = any (private.free_colors())) then 'color' end,
    case when s->>'color2' is not null then 'color2' end,
    case when s->>'backdrop' not in ('plain', 'tint') then 'backdrop' end,
    case when s->>'frame' <> 'circle' then 'frame' end,
    case when s->>'font' <> 'default' then 'font' end,
    case when (s->>'grid')::integer <> 3 then 'grid' end,
    case when jsonb_array_length(s->'pinned') > 1 then 'pinned' end,
    case when jsonb_array_length(s->'tags') > 1 then 'tags' end,
    case when s->>'banner' is not null then 'banner' end,
    case when (s->>'cover_zoom')::boolean then 'cover_zoom' end
  ], null)
$$;

/** Saves the colour and the look of my shop. A Bizz+ option without Bizz+ is refused: PLUS_REQUIRED. */
create function public.save_shop_style(p_theme text, p_style jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.shops;
  v_style jsonb;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into s from public.shops where owner_id = v_uid and deleted_at is null for update;
  if not found then raise exception 'NO_SHOP'; end if;
  if p_theme is null or not (p_theme = any (private.all_colors())) then raise exception 'INVALID_STYLE'; end if;
  v_style := private.clean_shop_style(p_style, s.id);
  if cardinality(private.style_plus_features(p_theme, v_style)) > 0 and (s.plus_until is null or s.plus_until <= now()) then
    raise exception 'PLUS_REQUIRED';
  end if;
  update public.shops set theme = p_theme, style = v_style where id = s.id;
  return v_style;
end $$;

-- a deleted or hidden post leaves "À la une" by itself (the app also skips posts it cannot see)
create function private.unpin_deleted_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update public.shops
       set style = jsonb_set(style, '{pinned}', coalesce((select jsonb_agg(e) from jsonb_array_elements(style->'pinned') e where e #>> '{}' <> new.id::text), '[]'::jsonb))
     where id = new.shop_id and style->'pinned' @> to_jsonb(array[new.id::text]);
  end if;
  return null;
end $$;
create trigger posts_unpin_deleted after update of deleted_at on public.posts
  for each row execute function private.unpin_deleted_post();

-- ---------------------------------------------------------------------------
-- Admin: offer Bizz+ (promotions, partners, tests) until the store purchases exist.
-- ---------------------------------------------------------------------------
create function public.admin_plus_lookup(p_query text)
returns table (id uuid, username text, display_name text, avatar_url text, shop_name text, plus_until timestamptz, plus_source text)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := private.immutable_unaccent(lower(btrim(coalesce(p_query, ''))));
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if char_length(v_q) < 2 then return; end if;
  return query
    select p.id, p.username::text, p.display_name, p.avatar_url, sh.name, sub.expires_at, sub.source
      from public.profiles p
      left join public.shops sh on sh.owner_id = p.id and sh.deleted_at is null
      left join public.subscriptions sub on sub.user_id = p.id
     where p.deleted_at is null and p.username is not null
       and (p.username::text like replace(v_q, ' ', '_') || '%' or private.immutable_unaccent(lower(p.display_name)) like '%' || v_q || '%'
            or private.immutable_unaccent(lower(coalesce(sh.name, ''))) like '%' || v_q || '%')
     order by (p.username::text = v_q) desc, (sh.id is not null) desc, p.display_name
     limit 12;
end $$;

/** Adds days of Bizz+ (from today, or from the current end if it is still running). */
create function public.admin_grant_plus(p_user_id uuid, p_days integer, p_note text default null) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_end timestamptz;
begin
  if not private.is_admin_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  if p_days is null or p_days < 1 or p_days > 366 then raise exception 'INVALID_DAYS'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id and deleted_at is null) then raise exception 'USER_NOT_FOUND'; end if;
  if exists (select 1 from public.subscriptions where user_id = p_user_id and source = 'store' and expires_at > now()) then
    raise exception 'PLUS_FROM_STORE';   -- a paying member: their store subscription manages the dates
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
  return v_end;
end $$;

create function public.admin_end_plus(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  if exists (select 1 from public.subscriptions where user_id = p_user_id and source = 'store' and expires_at > now()) then
    raise exception 'PLUS_FROM_STORE';
  end if;
  delete from public.subscriptions where user_id = p_user_id and source = 'gift';
end $$;

-- ---------------------------------------------------------------------------
-- Grants + footer
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.save_shop_style(text, jsonb) to authenticated;
grant execute on function public.admin_plus_lookup(text) to authenticated;
grant execute on function public.admin_grant_plus(uuid, integer, text) to authenticated;
grant execute on function public.admin_end_plus(uuid) to authenticated;
