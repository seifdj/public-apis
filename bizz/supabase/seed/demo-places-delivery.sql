-- Demo shops: arrondissements and delivery, so both show up while testing.
-- Hand-written (demo.sql is generated). Idempotent. Only shops of demo accounts are touched.
-- Removed with the demo accounts: delete from auth.users where email like 'demo%@bizz.test';

-- 1. Demo shops of Paris, Lyon and Marseille move into an arrondissement (their posts follow).
with demo_shops as (
  select s.id, s.city_id, row_number() over (partition by s.city_id order by s.slug) as n
    from public.shops s join auth.users u on u.id = s.owner_id
   where u.email like 'demo%@bizz.test' and s.city_id in (75056, 69123, 13055)
), target as (
  select d.id as shop_id,
         (select c.id from public.cities c
           where c.parent_id = d.city_id
             and c.district = 1 + ((d.n * 5) % (select count(*) from public.cities x where x.parent_id = d.city_id))::int) as city_id
    from demo_shops d
), moved as (
  update public.shops s set city_id = t.city_id from target t where s.id = t.shop_id returning s.id, s.city_id
)
update public.posts p set city_id = m.city_id, location = (select c.location from public.cities c where c.id = m.city_id)
  from moved m where p.shop_id = m.id;

-- 2. A mix of ways to hand over an order, of delivery terms and of payment methods.
--    Some shops say nothing about delay or payment, so the ready-made questions show up too.
with demo_shops as (
  select s.id, row_number() over (order by s.slug) as n
    from public.shops s join auth.users u on u.id = s.owner_id
   where u.email like 'demo%@bizz.test'
)
update public.shops s
   set pickup = (d.n % 5) <> 2,
       delivery_km = case d.n % 5 when 1 then 10 when 2 then 20 when 4 then 30 end,
       ships = (d.n % 5) in (3, 4),
       delivery_fee_cents = case d.n % 5 when 1 then 0 when 2 then 300 when 4 then 490 end,
       delivery_free_from_cents = case d.n % 5 when 2 then 3000 end,
       delivery_delay = case d.n % 5 when 1 then 'same_day' when 2 then '48h' when 4 then 'week' end,
       delivery_note = case d.n % 5 when 2 then 'Livraison le samedi' when 4 then 'Colis suivi' end,
       payment_methods = case d.n % 4 when 0 then array['cash'] when 1 then array['cash', 'wero'] when 2 then array['cash', 'card', 'paypal'] else '{}'::text[] end
  from demo_shops d where s.id = d.id;
