-- 0058: a category says which side it is on (2026-12-24).
--
-- The search home has two doors, « Objets » (what you buy: objects and creations) and « Services » (what you book:
-- services and rentals). A seller who offers only services was still shown every category when choosing the
-- specialties of the shop or the category of a post. Each category now carries its sides, and the app offers a
-- seller the categories of the sides the shop is on.
--
-- This is a list the app reads to shorten a choice, not a rule: nothing is refused on the server, and what a shop
-- already chose stays. A category added later is on both sides until someone says otherwise.

alter table public.categories
  add column sides text[] not null default '{objects,services}',
  add constraint categories_sides_known check (cardinality(sides) > 0 and sides <@ array['objects', 'services']);

comment on column public.categories.sides is 'The sides of the search a category belongs to: objects (bought), services (booked), or both.';

update public.categories set sides = '{objects}'
 where parent_id is null and slug in ('food', 'fashion', 'jewelry', 'handmade', 'home', 'culture', 'sport');

update public.categories set sides = '{services}'
 where parent_id is null and slug in ('hair', 'wellness', 'cleaning', 'services', 'moving', 'lessons', 'creative', 'events', 'rental');
