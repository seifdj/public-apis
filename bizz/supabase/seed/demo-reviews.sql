-- Demo reviews between the demo accounts, so that every demo shop shows a star rating.
-- Hand-written (demo.sql is generated). Idempotent. Removed with the demo accounts:
--   delete from auth.users where email like 'demo%@bizz.test';
-- Only demo shops are rated, only by demo accounts; real accounts are never touched.
with demo as (
  select p.id, row_number() over (order by p.username) as k
    from public.profiles p join auth.users u on u.id = p.id
   where u.email like 'demo%@bizz.test'
), shops as (
  select s.id, s.owner_id, row_number() over (order by s.slug) as n
    from public.shops s join auth.users u on u.id = s.owner_id
   where u.email like 'demo%@bizz.test'
), total as (
  select count(*) as c from demo
)
insert into public.reviews (shop_id, author_id, rating, body, created_at, updated_at)
select s.id, d.id,
       (case (d.k * 3 + s.n) % 10 when 0 then 3 when 1 then 4 when 2 then 4 when 3 then 4 else 5 end)::smallint,
       (array['Très bien, je recommande.', 'Réponse rapide et sérieux.', 'Conforme aux photos.', null, 'Super contact, à l''heure.', null, 'Bon rapport qualité prix.'])[1 + (d.k + s.n) % 7],
       now() - make_interval(days => ((d.k * 5 + s.n * 3) % 40)::int + 1),
       now() - make_interval(days => ((d.k * 5 + s.n * 3) % 40)::int + 1)
  from shops s
  join demo d on d.id <> s.owner_id
  cross join total t
 -- between 3 and 9 reviewers per shop, a different set for each
 where ((d.k + s.n * 7) % t.c) < 3 + (s.n % 7)
on conflict (shop_id, author_id) do nothing;
