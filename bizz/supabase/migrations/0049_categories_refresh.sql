-- Bizz: categories redone from what is actually sold in France (2026-12-06).
-- Based on the category trees of Leboncoin, Vinted, Etsy, Planity, Treatwell, Yoojo, AlloVoisins,
-- StarOfService and Superprof (see docs/00-decisions.md). 9 categories added (plats et traiteur,
-- bien-être, bijoux, livres et collection, animaux, ménage, déménagement, cours, photo et digital),
-- several renamed, and new icons (keys of src/ui/categoryIcons.tsx). Existing rows keep their id,
-- so no publication changes category, except the demo ones moved below.

insert into public.categories (slug, label, icon, sort_order, is_active) values
  ('food',      'Pâtisserie et douceurs',     'cupcake',      1, true),
  ('traiteur',  'Plats et traiteur',          'pot',          2, true),
  ('hair',      'Coiffure et barbier',        'hair-dryer',   3, true),
  ('beauty',    'Beauté et ongles',           'nail-polish',  4, true),
  ('wellness',  'Bien-être et massage',       'stones',       5, true),
  ('fashion',   'Mode et sneakers',           'sneaker',      6, true),
  ('jewelry',   'Bijoux et accessoires',      'ring',         7, true),
  ('handmade',  'Créations fait-main',        'yarn',         8, true),
  ('home',      'Maison, déco et jardin',     'plant',        9, true),
  ('tech',      'High-tech et jeux vidéo',    'headphones',  10, true),
  ('culture',   'Livres, jeux et collection', 'book',        11, true),
  ('kids',      'Enfants et bébé',            'baby-bottle', 12, true),
  ('pets',      'Animaux',                    'paw',         13, true),
  ('cleaning',  'Ménage et aide à domicile',  'spray',       14, true),
  ('services',  'Bricolage et travaux',       'drill',       15, true),
  ('moving',    'Déménagement et transport',  'truck',       16, true),
  ('lessons',   'Cours et coaching',          'board',       17, true),
  ('creative',  'Photo, vidéo et digital',    'camera',      18, true),
  ('events',    'Événements et mariage',      'balloons',    19, true),
  ('vehicles',  'Auto, moto et vélo',         'car',         20, true),
  ('sport',     'Sport et loisirs',           'kettlebell',  21, true),
  ('rental',    'Locations',                  'key',         22, true),
  ('other',     'Autre',                      'box',         99, true)
on conflict (slug) do update set label = excluded.label, icon = excluded.icon, sort_order = excluded.sort_order, is_active = true;

-- Demo publications (accounts demo…@bizz.test, see supabase/seed/demo.sql) that now have a better home.
-- Real accounts are left alone: sellers choose their category when they edit a publication.
update public.posts p
   set category_id = c.id
  from public.categories c,
       (values ('Brunch à domicile pour 6 personnes', 'traiteur'),
               ('Brunch sucré pour 4',                 'traiteur'),
               ('Ménage à domicile 2 h',               'cleaning'),
               ('Photographe événement',               'creative'),
               ('Bracelet perles personnalisé',        'jewelry'),
               ('Lunettes de soleil rétro',            'jewelry'),
               ('Sac à main en cuir fait main',        'jewelry'),
               ('Coaching sportif à domicile',         'lessons'),
               ('Lot de 20 cartons de déménagement',   'moving')) as m(title, slug)
 where c.slug = m.slug and p.title = m.title
   and exists (select 1 from public.shops s join auth.users u on u.id = s.owner_id
                where s.id = p.shop_id and u.email like 'demo%@bizz.test');
