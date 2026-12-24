-- 0066_shop_ambiences.sql — More ways to dress a shop page, and a look that is never lost (owner's request, 2026-12-24).
--
-- New settings of `shops.style`:
--   - `header`  how the top of the page is laid out: classic, centered (the picture and the name in the middle),
--               tall (a larger cover). Free: classic.
--   - `paper`   the colour of the page itself: white, tint (a pale wash of the shop colour), cream. Free: white.
--   - `cards`   the shape of the articles: rounded, square, polaroid, relief. Free: rounded and square.
--   - `review`  one review of the shop shown at the top of the page (Bizz+).
--   - one more frame (arch) and one more pattern (grid), both Bizz+.
--
-- The rule about Bizz+ changes side. Until now `save_shop_style` refused a Bizz+ option without Bizz+
-- (PLUS_REQUIRED), so a free shop that tried the full look lost it when saving. It now keeps everything:
-- the look is stored whole, and the page shows its free version until Bizz+ runs (`effectiveLook` in
-- src/lib/shopStyle.ts, which already did so for a subscription that ended). Nothing is deleted when the
-- subscription stops, and the seller is told once, by a notification.

create or replace function private.clean_shop_style(p jsonb, p_shop_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb := coalesce(p, '{}'::jsonb);
  v_color2 text := nullif(v->>'color2', '');
  v_backdrop text := coalesce(nullif(v->>'backdrop', ''), 'plain');
  v_frame text := coalesce(nullif(v->>'frame', ''), 'circle');
  v_font text := coalesce(nullif(v->>'font', ''), 'default');
  v_header text := coalesce(nullif(v->>'header', ''), 'classic');
  v_paper text := coalesce(nullif(v->>'paper', ''), 'white');
  v_cards text := coalesce(nullif(v->>'cards', ''), 'rounded');
  v_review_text text := nullif(v->>'review', '');
  v_review uuid;
  v_grid integer;
  v_pinned uuid[];
  v_tags text[];
  v_banner text := nullif(regexp_replace(btrim(coalesce(v->>'banner', '')), '\s+', ' ', 'g'), '');
  v_zoom boolean := coalesce((v->>'cover_zoom')::boolean, false);
begin
  if jsonb_typeof(v) <> 'object' then raise exception 'INVALID_STYLE'; end if;
  if v_color2 is not null and not (v_color2 = any (private.all_colors())) then raise exception 'INVALID_STYLE'; end if;
  if v_backdrop not in ('plain', 'tint', 'dots', 'stripes', 'waves', 'confetti', 'grid') then raise exception 'INVALID_STYLE'; end if;
  if v_frame not in ('circle', 'squircle', 'cut', 'flower', 'sticker', 'arch') then raise exception 'INVALID_STYLE'; end if;
  if v_font not in ('default', 'poster', 'chic', 'script', 'retro') then raise exception 'INVALID_STYLE'; end if;
  if v_header not in ('classic', 'centered', 'tall') then raise exception 'INVALID_STYLE'; end if;
  if v_paper not in ('white', 'tint', 'cream') then raise exception 'INVALID_STYLE'; end if;
  if v_cards not in ('rounded', 'square', 'polaroid', 'relief') then raise exception 'INVALID_STYLE'; end if;
  if coalesce(v->>'grid', '2') not in ('2', '3') or coalesce(v->>'cover_zoom', 'false') not in ('true', 'false') then raise exception 'INVALID_STYLE'; end if;
  v_grid := coalesce((v->>'grid')::integer, 2);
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

  -- the review shown at the top: one of this shop, visible, with words in it
  if v_review_text is not null then
    if v_review_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'INVALID_STYLE'; end if;
    v_review := v_review_text::uuid;
    if not exists (select 1 from public.reviews r where r.id = v_review and r.shop_id = p_shop_id and r.visibility = 'visible' and r.body is not null) then
      raise exception 'REVIEW_NOT_FOUND';
    end if;
  end if;

  return jsonb_build_object('color2', v_color2, 'backdrop', v_backdrop, 'frame', v_frame, 'font', v_font, 'grid', v_grid,
                            'pinned', to_jsonb(v_pinned), 'tags', to_jsonb(v_tags), 'banner', v_banner, 'cover_zoom', v_zoom,
                            'header', v_header, 'paper', v_paper, 'cards', v_cards, 'review', v_review);
end $$;

/** The Bizz+ options a look uses (same list as `plusFeatures` in src/lib/shopStyle.ts). A look saved before 0066 has none of the new keys: they count as free. */
create or replace function private.style_plus_features(p_theme text, s jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array_remove(array[
    case when not (p_theme = any (private.free_colors())) then 'color' end,
    case when s->>'color2' is not null then 'color2' end,
    case when s->>'backdrop' not in ('plain', 'tint') then 'backdrop' end,
    case when s->>'frame' <> 'circle' then 'frame' end,
    case when s->>'font' <> 'default' then 'font' end,
    case when s->>'header' <> 'classic' then 'header' end,
    case when s->>'paper' <> 'white' then 'paper' end,
    case when s->>'cards' not in ('rounded', 'square') then 'cards' end,
    case when jsonb_array_length(s->'pinned') > 1 then 'pinned' end,
    case when jsonb_array_length(s->'tags') > 1 then 'tags' end,
    case when s->>'banner' is not null then 'banner' end,
    case when (s->>'cover_zoom')::boolean then 'cover_zoom' end,
    case when s->>'review' is not null then 'review' end
  ], null)
$$;

/**
 * Saves the colour and the look of my shop, whole. Bizz+ options are kept without Bizz+: the page shows
 * its free version until the subscription runs, so a look that was tried is never lost.
 */
create or replace function public.save_shop_style(p_theme text, p_style jsonb) returns jsonb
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
  update public.shops set theme = p_theme, style = v_style where id = s.id;
  return v_style;
end $$;

-- a review that is hidden or deleted leaves the top of the page by itself (the app also skips a review it cannot see)
create function private.unpin_hidden_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_shop uuid;
begin
  if tg_op = 'DELETE' then
    v_id := old.id; v_shop := old.shop_id;
  elsif new.visibility <> 'visible' or new.body is null then
    v_id := new.id; v_shop := new.shop_id;
  end if;
  if v_id is not null then
    update public.shops set style = jsonb_set(style, '{review}', 'null'::jsonb)
     where id = v_shop and style->>'review' = v_id::text;
  end if;
  return null;
end $$;
create trigger reviews_unpin_hidden after update of visibility, body or delete on public.reviews
  for each row execute function private.unpin_hidden_review();

-- ---------------------------------------------------------------------------
-- When Bizz+ stops: the page goes back to the standard shop by itself; the seller is told once.
-- ---------------------------------------------------------------------------
alter table public.subscriptions add column ended_notified_at timestamptz;
-- subscriptions that ended before this migration are not announced after the fact
update public.subscriptions set ended_notified_at = now() where expires_at <= now();

-- Bizz+ that runs again can be announced again when it stops
create function private.subscription_rearm() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.expires_at > now() then new.ended_notified_at := null; end if;
  return new;
end $$;
create trigger subscriptions_rearm before update of expires_at on public.subscriptions
  for each row execute function private.subscription_rearm();

/** Tells each seller whose Bizz+ just stopped, once: the page shows the standard shop, the look is kept. */
create function private.notify_plus_ended() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer := 0;
  sub record;
begin
  for sub in
    select s.user_id,
           exists (select 1 from public.shops sh
                    where sh.owner_id = s.user_id and sh.deleted_at is null
                      and cardinality(private.style_plus_features(sh.theme, sh.style)) > 0) as styled
      from public.subscriptions s
     where s.expires_at <= now() and s.ended_notified_at is null
     for update of s skip locked
  loop
    insert into public.notifications (user_id, kind, title, body, data)
    values (sub.user_id, 'system', 'Bizz+ est terminé',
            case when sub.styled
                 then 'Ta page est repassée en boutique standard. Ton style est gardé : il revient dès que tu reprends Bizz+.'
                 else 'Tes options Bizz+ sont en pause. Tu peux reprendre Bizz+ quand tu veux.' end,
            jsonb_build_object('plus', false));
    update public.subscriptions set ended_notified_at = now() where user_id = sub.user_id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-plus-ended', '12 * * * *', 'select private.notify_plus_ended()');
  end if;
end $$;

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.save_shop_style(text, jsonb) to authenticated;
