-- Bizz: two food categories (2026-12-07): « Snack et fast-food » and « Restaurants », right after
-- « Plats et traiteur ». Icons drawn in src/ui/categoryIcons.tsx (`burger`, `cutlery`). The categories
-- after them move down two places; nothing else changes.

update public.categories set sort_order = sort_order + 2
 where sort_order >= 3 and sort_order < 99
   and not exists (select 1 from public.categories where slug in ('snack', 'restaurant'));

insert into public.categories (slug, label, icon, sort_order, is_active) values
  ('snack',      'Snack et fast-food', 'burger',  3, true),
  ('restaurant', 'Restaurants',        'cutlery', 4, true)
on conflict (slug) do update set label = excluded.label, icon = excluded.icon, sort_order = excluded.sort_order, is_active = true;
