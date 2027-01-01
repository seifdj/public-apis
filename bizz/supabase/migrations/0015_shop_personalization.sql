-- 0015_shop_personalization.sql
-- A seller can personalise the shop page: a colour theme and a short tagline, on top of the cover
-- photo (shops.cover_url, already there since 0007, stored in the avatars bucket).
-- The theme is a key; the app maps it to a colour (src/theme/theme.ts, shopThemes).

alter table public.shops
  add column theme   text not null default 'orange',
  add column tagline text;

alter table public.shops
  add constraint shops_theme_known check (theme in ('orange', 'citron', 'ciel', 'rose', 'menthe', 'lilas')),
  add constraint shops_tagline_len check (tagline is null or char_length(tagline) between 1 and 60);

-- Column-level grant, like the other fields the owner may edit (0007). RLS still limits rows to the owner.
grant update (theme, tagline) on public.shops to authenticated;
