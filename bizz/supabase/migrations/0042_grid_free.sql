-- 0042_grid_free.sql — The two big cards of the shop page are free (owner's request, 2026-12-05).
--
-- The shop page draws its grid as three rounded columns or two big cards with the title and the price.
-- Until now the two big cards were a Bizz+ option; they are now open to every shop and are the default
-- of a look that does not say otherwise. Three columns stay available, also for free.
--   - `clean_shop_style`: a look without `grid` is stored with 2 (was 3).
--   - `style_plus_features`: `grid` is no longer a Bizz+ option, so `save_shop_style` accepts it without Bizz+.
-- Shops that already saved a look keep the grid stored in it.

create or replace function private.clean_shop_style(p jsonb, p_shop_id uuid) returns jsonb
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

  return jsonb_build_object('color2', v_color2, 'backdrop', v_backdrop, 'frame', v_frame, 'font', v_font, 'grid', v_grid,
                            'pinned', to_jsonb(v_pinned), 'tags', to_jsonb(v_tags), 'banner', v_banner, 'cover_zoom', v_zoom);
end $$;

/** The Bizz+ options a look uses (same list as `plusFeatures` in src/lib/shopStyle.ts). The grid is free since 0042. */
create or replace function private.style_plus_features(p_theme text, s jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array_remove(array[
    case when not (p_theme = any (private.free_colors())) then 'color' end,
    case when s->>'color2' is not null then 'color2' end,
    case when s->>'backdrop' not in ('plain', 'tint') then 'backdrop' end,
    case when s->>'frame' <> 'circle' then 'frame' end,
    case when s->>'font' <> 'default' then 'font' end,
    case when jsonb_array_length(s->'pinned') > 1 then 'pinned' end,
    case when jsonb_array_length(s->'tags') > 1 then 'tags' end,
    case when s->>'banner' is not null then 'banner' end,
    case when (s->>'cover_zoom')::boolean then 'cover_zoom' end
  ], null)
$$;

revoke execute on all functions in schema private from public, anon;
