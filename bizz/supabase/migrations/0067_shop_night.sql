-- 0067_shop_night.sql — A night page for shops (owner's request, 2026-12-24).
--
-- `shops.style.paper` takes one more value: `night`, a dark page with light text (Bizz+, like every page
-- colour other than white: `style_plus_features` already counts any paper that is not white).
-- The rest of `clean_shop_style` is the one of 0066, unchanged.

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
  if v_paper not in ('white', 'tint', 'cream', 'night') then raise exception 'INVALID_STYLE'; end if;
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

revoke execute on all functions in schema private from public, anon;
