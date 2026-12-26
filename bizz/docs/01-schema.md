# 01 — Schéma de base de données

Postgres 15+ sur Supabase. Extensions : `postgis`, `pg_trgm`, `unaccent`, `pg_cron`, `citext`, `pgcrypto`.
Tout ce qui suit sera découpé en migrations dans `supabase/migrations/` (une par étape du plan).

Conventions :
- `id uuid primary key default gen_random_uuid()` partout, sauf les tables de liaison (clé composite).
- `created_at timestamptz not null default now()`, `updated_at` tenu à jour par un trigger.
- Prix en **centimes** (`integer`), devise `EUR` en dur dans une colonne `currency` pour plus tard.
- Position : `geography(Point, 4326)`, index GiST.
- Suppression logique (`deleted_at`) pour `posts`, `shops`, `profiles` ; suppression physique pour les tables de liaison.

## 1. Vue d'ensemble des relations

```
auth.users 1─1 profiles 1─0..1 shops 1─n posts 1─n post_media
                 │                 │          │
                 │                 │          ├─n likes, saves, comments(opt), post_stats_daily
                 │                 │          └─n boosts
                 │                 ├─n follows (follower = profiles)
                 │                 ├─n reviews
                 │                 └─n conversations 1─n messages
                 ├─n reports ─0..1 moderation_actions
                 ├─n blocks
                 ├─n post_credits, daily_post_usage, subscriptions, purchases
                 ├─n referrals, search_alerts, device_tokens, notifications
                 └─n moderation_actions (en tant que modérateur)
categories (arbre à 2 niveaux)   cities (référentiel INSEE)   app_settings (clé/valeur)   banned_keywords
```

## 2. Types énumérés

```sql
create type user_role        as enum ('client', 'seller');
create type active_mode      as enum ('client', 'seller');
create type moderation_scope as enum ('all', 'department', 'city');
create type shop_status      as enum ('active', 'hidden', 'suspended');
create type post_type        as enum ('object', 'service', 'creation', 'rental');
create type price_mode       as enum ('fixed', 'on_quote');
create type post_status      as enum ('available', 'reserved', 'sold', 'expired');  -- statut vendeur
create type visibility       as enum ('visible', 'hidden_by_moderation', 'removed'); -- statut modération
create type media_kind       as enum ('image', 'video');
create type video_state      as enum ('uploading', 'processing', 'ready', 'errored');
create type message_kind     as enum ('text', 'image', 'availability_request', 'system');
create type report_target    as enum ('post', 'shop', 'message', 'review');
create type report_reason    as enum ('forbidden_item', 'counterfeit', 'scam', 'adult', 'harassment', 'spam', 'wrong_category', 'other');
create type report_status    as enum ('open', 'handled');
create type moderation_action_kind as enum ('ignore', 'hide_post', 'unhide_post', 'remove_post', 'suspend_shop', 'unsuspend_shop', 'warn', 'delete_message');
create type appeal_status    as enum ('none', 'appealed', 'upheld', 'overturned');
create type credit_source    as enum ('pack', 'referral', 'founder', 'admin', 'compensation');
create type subscription_status as enum ('active', 'grace_period', 'billing_issue', 'cancelled', 'expired');
create type store            as enum ('app_store', 'play_store');
create type purchase_kind    as enum ('pack', 'subscription', 'boost');
create type boost_kind       as enum ('bump', 'featured_24h');
create type boost_source     as enum ('paid', 'bizzplus_weekly');
create type notification_kind as enum ('message', 'follow', 'like', 'availability_request', 'search_alert', 'moderation', 'referral', 'system');
```

## 3. Tables

### 3.1 Comptes

(`cities` est créée avant `profiles` dans les migrations ; elle est décrite en 3.2 pour la lecture.)

```sql
create table profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  username          citext unique not null check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name      text not null check (char_length(display_name) between 1 and 40),
  avatar_url        text,
  phone_verified    boolean not null default false,
  role              user_role not null default 'client',
  active_mode       active_mode not null default 'client',
  is_moderator      boolean not null default false,
  is_admin          boolean not null default false,
  moderation_scope  moderation_scope,          -- null si pas modérateur
  moderation_zone   text,                      -- code département ('69') ou code INSEE ville ('69123')
  city_id           integer references cities(id),
  location          geography(Point, 4326),    -- dernière position connue, optionnelle
  referral_code     text unique not null default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  referred_by       uuid references profiles(id),
  terms_accepted_at timestamptz,
  suspended_until   timestamptz,
  deleted_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (is_moderator = false or moderation_scope is not null),
  check (active_mode = 'client' or role = 'seller')
);

create table device_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references profiles(id) on delete cascade,
  expo_token    text not null unique,
  platform      text not null check (platform in ('ios', 'android')),
  last_seen_at  timestamptz not null default now(),
  created_at    timestamptz not null default now()
);

create table blocks (
  blocker_id  uuid not null references profiles(id) on delete cascade,
  blocked_id  uuid not null references profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
```

### 3.2 Référentiels

```sql
create table cities (
  id            integer primary key,          -- code INSEE converti ('69123' -> 69123)
  insee_code    text unique not null,
  name          text not null,
  slug          text not null,
  department    text not null,                -- '69', '2A'
  region        text,
  postal_codes  text[] not null,
  population    integer,
  location      geography(Point, 4326) not null
);
create index cities_name_trgm on cities using gin (slug gin_trgm_ops);
create index cities_location on cities using gist (location);

create table categories (
  id          smallserial primary key,
  slug        text unique not null,
  label       text not null,                   -- libellé FR
  parent_id   smallint references categories(id),
  icon        text not null,                   -- nom d'icône Lucide
  sort_order  smallint not null default 0,
  is_active   boolean not null default true,
  audience    boolean not null default false   -- 0054 : les annonces disent pour qui (Femme, Homme, Mixte)
);

create table banned_keywords (
  id        serial primary key,
  term      text unique not null,
  severity  text not null check (severity in ('block', 'flag')),  -- block = refus, flag = publié mais signalé
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table app_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_by  uuid references profiles(id),
  updated_at  timestamptz not null default now()
);
-- Valeurs initiales (seed) :
--  quota.free_daily = 1, quota.bizzplus_daily = 5, quota.credit_validity_days = 30
--  quota.post_expiry_days = 7 (60 avant 0039), quota.founder_limit = 500, quota.referral_bonus = 3
--  pricing.pack_3 = {"credits":3,"display":"0,99 €","rc_product":"bizz_pack_3"}
--  pricing.pack_10, pricing.bizzplus_monthly, pricing.boost_bump, pricing.boost_featured
--  features.comments = false, features.moderation_zones = true, features.video = false
--  features.sms = false (0052 : tant qu'il est faux, publier ne demande pas de numéro vérifié)
--  moderation.auto_hide_threshold = 5   (masquage automatique à 5 signalements distincts)
```

### 3.3 Boutiques et publications

```sql
create table shops (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid unique not null references profiles(id) on delete cascade,
  slug            citext unique not null,      -- = username au moment de la création
  name            text not null check (char_length(name) between 2 and 40),
  bio             text check (char_length(bio) <= 300),
  avatar_url      text,
  cover_url       text,
  city_id         integer not null references cities(id),
  location        geography(Point, 4326) not null, -- copié de cities, modifiable
  instagram       text, snapchat text, tiktok text, whatsapp text,
  status          shop_status not null default 'active',
  is_founder      boolean not null default false,
  founder_rank    integer unique,
  -- compteurs dénormalisés, tenus par triggers
  followers_count integer not null default 0,
  posts_count     integer not null default 0,
  rating_avg      numeric(3,2),
  rating_count    integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);

create table posts (
  id              uuid primary key default gen_random_uuid(),
  shop_id         uuid not null references shops(id) on delete cascade,
  author_id       uuid not null references profiles(id),
  type            post_type not null,
  title           text not null check (char_length(title) between 3 and 80),
  description     text check (char_length(description) <= 1000),
  hashtags        text[] not null default '{}',
  price_mode      price_mode not null default 'fixed',
  price_cents     integer check (price_cents is null or price_cents >= 0),
  currency        char(3) not null default 'EUR',
  category_id     smallint not null references categories(id),
  city_id         integer not null references cities(id),
  location        geography(Point, 4326) not null,
  status          post_status not null default 'available',
  visibility      visibility not null default 'visible',
  published_at    timestamptz not null default now(),
  bumped_at       timestamptz not null default now(),   -- modifié par un boost "remonter"
  expires_at      timestamptz not null,                 -- published_at + quota.post_expiry_days
  likes_count     integer not null default 0,
  saves_count     integer not null default 0,
  views_count     integer not null default 0,
  conversations_count integer not null default 0,
  search_vector   tsvector generated always as (
                    setweight(to_tsvector('french', unaccent(coalesce(title, ''))), 'A') ||
                    setweight(to_tsvector('french', unaccent(array_to_string(hashtags, ' '))), 'B') ||
                    setweight(to_tsvector('french', unaccent(coalesce(description, ''))), 'C')
                  ) stored,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  check (price_mode = 'on_quote' or price_cents is not null)
);

create table post_media (
  id              uuid primary key default gen_random_uuid(),
  post_id         uuid not null references posts(id) on delete cascade,
  kind            media_kind not null,
  position        smallint not null default 0,
  storage_path    text,                -- images : chemin dans le bucket post-media
  width           integer, height integer,
  blurhash        text,
  -- vidéo (Mux)
  mux_upload_id   text, mux_asset_id text, mux_playback_id text,
  video_state     video_state,
  duration_s      numeric(6,2),
  created_at      timestamptz not null default now(),
  unique (post_id, position),
  check ((kind = 'image' and storage_path is not null) or (kind = 'video' and mux_upload_id is not null))
);
-- Règle "1 à 10 photos OU 1 vidéo" vérifiée dans create_post(), pas en contrainte.
```

### 3.4 Interactions

```sql
create table follows (
  follower_id uuid not null references profiles(id) on delete cascade,
  shop_id     uuid not null references shops(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, shop_id)
);
create table likes (
  user_id uuid not null references profiles(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create table saves (
  user_id uuid not null references profiles(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

-- Optionnel, derrière features.comments (voir 00-decisions)
create table comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references posts(id) on delete cascade,
  author_id  uuid not null references profiles(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 300),
  visibility visibility not null default 'visible',
  created_at timestamptz not null default now()
);

create table post_views (          -- brut, purgé par pg_cron après agrégation
  post_id    uuid not null references posts(id) on delete cascade,
  viewer_id  uuid references profiles(id) on delete set null,
  viewed_at  timestamptz not null default now()
);
create table post_stats_daily (
  post_id   uuid not null references posts(id) on delete cascade,
  day       date not null,
  views     integer not null default 0,
  primary key (post_id, day)
);
create table shop_stats_daily (
  shop_id        uuid not null references shops(id) on delete cascade,
  day            date not null,
  views          integer not null default 0,
  messages       integer not null default 0,
  new_followers  integer not null default 0,
  primary key (shop_id, day)
);
```

### 3.5 Messagerie

```sql
create table conversations (
  id                uuid primary key default gen_random_uuid(),
  post_id           uuid references posts(id) on delete set null,
  shop_id           uuid not null references shops(id) on delete cascade,
  client_id         uuid not null references profiles(id) on delete cascade,
  seller_id         uuid not null references profiles(id) on delete cascade, -- = shops.owner_id, dénormalisé pour la RLS
  last_message_at   timestamptz,
  last_message_preview text,
  client_unread     integer not null default 0,
  seller_unread     integer not null default 0,
  is_request_pending boolean not null default false,  -- "demande à traiter" côté vendeur
  created_at        timestamptz not null default now(),
  unique (post_id, client_id),
  check (client_id <> seller_id)
);

create table messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id       uuid not null references profiles(id) on delete cascade,
  kind            message_kind not null default 'text',
  body            text check (char_length(body) <= 2000),
  media_path      text,
  read_at         timestamptz,
  visibility      visibility not null default 'visible',
  created_at      timestamptz not null default now()
);
```

### 3.6 Avis, signalements, modération

```sql
create table reviews (
  id              uuid primary key default gen_random_uuid(),
  shop_id         uuid not null references shops(id) on delete cascade,
  author_id       uuid not null references profiles(id) on delete cascade,
  conversation_id uuid not null references conversations(id),
  rating          smallint not null check (rating between 1 and 5),
  body            text check (char_length(body) <= 500),
  visibility      visibility not null default 'visible',
  created_at      timestamptz not null default now(),
  unique (shop_id, author_id)
);

create table reports (
  id            uuid primary key default gen_random_uuid(),
  reporter_id   uuid not null references profiles(id) on delete cascade,
  target_type   report_target not null,
  post_id       uuid references posts(id) on delete cascade,
  shop_id       uuid references shops(id) on delete cascade,     -- toujours rempli (boutique concernée), pour le routage par zone
  message_id    uuid references messages(id) on delete cascade,
  review_id     uuid references reviews(id) on delete cascade,
  reason        report_reason not null,
  details       text check (char_length(details) <= 500),
  department    text not null,     -- snapshot de la zone de la boutique au moment du signalement
  city_id       integer not null,
  status        report_status not null default 'open',
  handled_by    uuid references profiles(id),
  handled_at    timestamptz,
  action_id     uuid,              -- -> moderation_actions.id (FK ajoutée après création de la table)
  created_at    timestamptz not null default now(),
  unique nulls not distinct (reporter_id, target_type, post_id, shop_id, message_id, review_id)  -- 1 signalement par cible et par personne (PG15+)
);

create table moderation_actions (
  id            uuid primary key default gen_random_uuid(),
  moderator_id  uuid not null references profiles(id),
  action        moderation_action_kind not null,
  target_type   report_target not null,
  post_id       uuid references posts(id) on delete set null,
  shop_id       uuid not null references shops(id) on delete cascade,
  message_id    uuid references messages(id) on delete set null,
  reason        text not null check (char_length(reason) between 5 and 500),  -- envoyé au prestataire (DSA)
  suspended_until timestamptz,                       -- pour suspend_shop
  reports_closed  integer not null default 0,
  appeal_status   appeal_status not null default 'none',
  appeal_text     text check (char_length(appeal_text) <= 1000),
  appeal_decided_by uuid references profiles(id),
  appeal_decided_at timestamptz,
  created_at    timestamptz not null default now()
);
alter table reports add foreign key (action_id) references moderation_actions(id);
```

### 3.7 Monétisation

```sql
create table daily_post_usage (
  user_id  uuid not null references profiles(id) on delete cascade,
  day      date not null,            -- jour Paris
  count    integer not null default 0,
  primary key (user_id, day)
);

create table post_credits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  source      credit_source not null,
  amount      integer not null check (amount > 0),
  remaining   integer not null check (remaining >= 0),
  expires_at  timestamptz not null,
  purchase_id uuid,                  -- -> purchases.id
  note        text,
  created_at  timestamptz not null default now()
);

create table purchases (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references profiles(id) on delete cascade,
  rc_event_id       text unique not null,   -- idempotence du webhook RevenueCat
  rc_transaction_id text,
  store             store not null,
  product_id        text not null,          -- bizz_pack_3, bizz_plus_monthly, bizz_boost_bump...
  kind              purchase_kind not null,
  price_cents       integer,
  currency          char(3),
  raw_event         jsonb not null,
  created_at        timestamptz not null default now()
);
alter table post_credits add foreign key (purchase_id) references purchases(id);

create table subscriptions (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid unique not null references profiles(id) on delete cascade,
  store                store not null,
  product_id           text not null,
  status               subscription_status not null,
  current_period_start timestamptz not null,
  current_period_end   timestamptz not null,
  weekly_bump_used_at  timestamptz,        -- la remontée offerte par semaine
  rc_original_app_user_id text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table boosts (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references posts(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  kind        boost_kind not null,
  source      boost_source not null,
  city_id     integer references cities(id),       -- featured_24h : ville ciblée
  category_id smallint references categories(id),  -- featured_24h : catégorie ciblée
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz not null,                -- bump : = starts_at ; featured : +24 h
  purchase_id uuid references purchases(id),
  created_at  timestamptz not null default now()
);

create table referrals (
  id           uuid primary key default gen_random_uuid(),
  referrer_id  uuid not null references profiles(id) on delete cascade,
  referee_id   uuid unique not null references profiles(id) on delete cascade,
  code_used    text not null,
  rewarded_at  timestamptz,      -- rempli à la première publication du filleul
  created_at   timestamptz not null default now(),
  check (referrer_id <> referee_id)
);
```

### 3.8 Recherche et notifications

```sql
create table search_alerts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references profiles(id) on delete cascade,
  query         text,
  category_id   smallint references categories(id),
  type          post_type,
  city_id       integer references cities(id),
  radius_km     smallint check (radius_km between 1 and 200),
  price_min_cents integer, price_max_cents integer,
  is_active     boolean not null default true,
  last_notified_at timestamptz,
  created_at    timestamptz not null default now()
);

create table notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  kind       notification_kind not null,
  title      text not null,
  body       text,
  data       jsonb not null default '{}',   -- {post_id, conversation_id, shop_id, action_id...}
  read_at    timestamptz,
  pushed_at  timestamptz,
  created_at timestamptz not null default now()
);
```

## 4. Index

```sql
-- Feed et recherche
create index posts_feed            on posts (visibility, status, bumped_at desc) where deleted_at is null;
create index posts_shop            on posts (shop_id, published_at desc);
create index posts_category_recent on posts (category_id, bumped_at desc) where visibility = 'visible' and status = 'available';
create index posts_city            on posts (city_id, bumped_at desc);
create index posts_location        on posts using gist (location);
create index posts_search          on posts using gin (search_vector);
create index posts_title_trgm      on posts using gin (title gin_trgm_ops);
create index posts_expires         on posts (expires_at) where status <> 'expired';
create index post_media_post       on post_media (post_id, position);
-- Social
create index follows_shop          on follows (shop_id);
create index likes_post            on likes (post_id);
create index saves_user            on saves (user_id, created_at desc);
create index shops_location        on shops using gist (location);
create index shops_city            on shops (city_id) where status = 'active';
-- Messagerie
create index conversations_client  on conversations (client_id, last_message_at desc nulls last);
create index conversations_seller  on conversations (seller_id, last_message_at desc nulls last);
create index conversations_pending on conversations (seller_id) where is_request_pending;
create index messages_conv         on messages (conversation_id, created_at);
-- Modération
create index reports_open_zone     on reports (status, department, created_at) where status = 'open';
create index reports_open_city     on reports (status, city_id) where status = 'open';
create index reports_target_post   on reports (post_id) where post_id is not null;
create index moderation_actions_recent on moderation_actions (created_at desc);
create index moderation_actions_shop   on moderation_actions (shop_id, created_at desc);
-- Monétisation
create index post_credits_user     on post_credits (user_id, expires_at) where remaining > 0;
create index boosts_active         on boosts (kind, ends_at) where kind = 'featured_24h';
create index boosts_post           on boosts (post_id);
-- Divers
create index notifications_user    on notifications (user_id, created_at desc) where read_at is null;
create index post_views_rollup     on post_views (viewed_at);
create index search_alerts_active  on search_alerts (category_id, city_id) where is_active;
```

## 5. Sécurité : claims et helpers

### 5.1 Custom Access Token Hook

```sql
create or replace function auth_hook_add_claims(event jsonb) returns jsonb
language plpgsql stable as $$
declare p record; claims jsonb;
begin
  select role, is_moderator, is_admin, moderation_scope, moderation_zone, phone_verified
    into p from public.profiles where id = (event->>'user_id')::uuid;
  claims := event->'claims';
  claims := jsonb_set(claims, '{app_metadata,role}', to_jsonb(coalesce(p.role::text, 'client')));
  claims := jsonb_set(claims, '{app_metadata,is_moderator}', to_jsonb(coalesce(p.is_moderator, false)));
  claims := jsonb_set(claims, '{app_metadata,is_admin}', to_jsonb(coalesce(p.is_admin, false)));
  claims := jsonb_set(claims, '{app_metadata,mod_scope}', to_jsonb(coalesce(p.moderation_scope::text, '')));
  claims := jsonb_set(claims, '{app_metadata,mod_zone}', to_jsonb(coalesce(p.moderation_zone, '')));
  return jsonb_set(event, '{claims}', claims);
end $$;
```

### 5.2 Helpers (schéma `private`, non exposés via l'API)

```sql
create schema private;
create function private.uid() returns uuid language sql stable as $$ select auth.uid() $$;
create function private.is_admin() returns boolean language sql stable as
  $$ select coalesce((auth.jwt()->'app_metadata'->>'is_admin')::boolean, false) $$;
create function private.is_moderator() returns boolean language sql stable as
  $$ select private.is_admin() or coalesce((auth.jwt()->'app_metadata'->>'is_moderator')::boolean, false) $$;

-- Un modérateur voit-il cette zone ?
create function private.mod_covers(dept text, city integer) returns boolean language sql stable as $$
  select private.is_admin()
      or (private.is_moderator() and (
            (auth.jwt()->'app_metadata'->>'mod_scope') = 'all'
         or ((auth.jwt()->'app_metadata'->>'mod_scope') = 'department' and (auth.jwt()->'app_metadata'->>'mod_zone') = dept)
         or ((auth.jwt()->'app_metadata'->>'mod_scope') = 'city'       and (auth.jwt()->'app_metadata'->>'mod_zone') = city::text)))
$$;

create function private.owns_shop(sid uuid) returns boolean language sql stable security definer as
  $$ select exists (select 1 from shops where id = sid and owner_id = auth.uid()) $$;

create function private.is_blocked_between(a uuid, b uuid) returns boolean language sql stable security definer as
  $$ select exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)) $$;

create function private.paris_today() returns date language sql stable as
  $$ select (now() at time zone 'Europe/Paris')::date $$;

create function private.setting(k text) returns jsonb language sql stable security definer as
  $$ select value from app_settings where key = k $$;
```

## 6. Policies RLS par rôle

`alter table ... enable row level security` sur **toutes** les tables.

**Droits (mise à jour après la création du projet, migration `0006`)** : Supabase accorde par défaut tous les droits sur `public` à `anon` et `authenticated`. Ces droits par défaut sont retirés. `anon` n'a aucun droit. `authenticated` reçoit des `grant` explicites par table, par colonne pour `profiles`, et par fonction. Aucune vue `security definer`. Le trigger de protection des colonnes se base sur le rôle SQL courant (`authenticated`), pas sur les claims, pour que les fonctions serveur puissent modifier les colonnes protégées. Aucune policy pour `anon` : l'app exige une session (même pour lire le feed, on crée une session anonyme Supabase si besoin, à décider à l'étape 4).

Légende : **C** = client connecté, **V** = vendeur (propriétaire de la boutique), **M** = modérateur (dans sa zone), **A** = admin, **—** = interdit, **srv** = uniquement via fonction `security definer` ou service role.

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | colonnes publiques de tous (`grant select` par colonne + vue `public_profiles`) ; ligne complète de soi-même via `get_my_profile()` ; M/A : via fonctions dédiées | srv (trigger auth) | soi-même, colonnes `username`, `display_name`, `avatar_url`, `city_id`, `location`, `terms_accepted_at` uniquement ; le reste via fonctions serveur | srv (`delete_my_account`) |
| device_tokens | soi | soi | soi | soi |
| blocks | soi (blocker) | soi | — | soi |
| cities, categories | tous | A | A | A |
| banned_keywords | M, A | A | A | A |
| app_settings | tous (clés `pricing.*`, `features.*`, `quota.*`) | A | A | — |
| shops | tous si `status='active'` et non supprimée ; V : la sienne quel que soit le statut ; M/A : tout | srv (`open_shop`) | V (hors `status`, `is_founder`, `founder_rank`, compteurs) ; M (status) ; A | V (soft) |
| posts | tous si `visibility='visible'` et boutique active et pas de blocage ; V : les siens ; M (zone) / A : tout | srv (`create_post`) | V (titre, desc, prix, statut, catégorie… **pas** `published_at`, `bumped_at`, `visibility`, compteurs) ; M (`visibility`) | V (soft) |
| post_media | comme posts | srv (`create_post`, `attach_media`) | V (position) | V |
| follows / likes / saves | soi ; `follows` : V voit ses abonnés | soi | — | soi |
| comments | comme posts (si `features.comments`) | C/V (auteur = uid) | auteur (body) ; M (visibility) | auteur, M |
| post_views | — | srv (`record_view`) | — | — |
| post_stats_daily, shop_stats_daily | V : sa boutique ; A | srv | srv | — |
| conversations | client ou seller de la conversation ; M : si signalée | srv (`start_conversation`) | participant (compteurs non lus via fonction) | — |
| messages | participant ; M : si la conversation est signalée | participant, si pas bloqué et vendeur non suspendu | expéditeur (`read_at` par le destinataire via fonction) ; M (visibility) | M |
| reviews | tous si visible ; auteur ; V ; M | srv (`create_review`, vérifie l'échange de messages) | auteur (< 7 jours) ; M (visibility) | auteur, M |
| reports | reporter : les siens ; M : zone ; A | tout utilisateur connecté (reporter = uid) | srv (`moderate`) | — |
| moderation_actions | V : celles qui visent sa boutique ; M : zone ; A | srv (`moderate`) | V : `appeal_*` (contestation) ; A : décision | — |
| daily_post_usage, post_credits | soi ; A | srv | srv | — |
| purchases, subscriptions | soi ; A | srv (webhook) | srv | — |
| boosts | V : les siens ; A ; tous : vue `active_featured` | srv | — | — |
| referrals | referrer / referee ; A | srv (`apply_referral`) | srv | — |
| search_alerts | soi | soi | soi | soi |
| notifications | soi | srv | soi (`read_at`) | soi |

Exemples de policies représentatives :

```sql
-- posts : lecture publique filtrée
create policy posts_read on posts for select using (
  deleted_at is null and (
    author_id = auth.uid()
    or private.mod_covers((select c.department from cities c where c.id = posts.city_id), city_id)
    or (visibility = 'visible'
        and exists (select 1 from shops s where s.id = posts.shop_id and s.status = 'active' and s.deleted_at is null)
        and not private.is_blocked_between(auth.uid(), author_id))
  )
);

-- posts : le vendeur modifie ses champs, jamais les champs protégés (trigger en complément)
create policy posts_update_owner on posts for update
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create trigger posts_protect_columns before update on posts for each row
  execute function private.protect_post_columns();   -- lève une erreur si visibility/bumped_at/published_at/compteurs changent sans être modérateur/service

-- reports : un modérateur ne voit que sa zone
create policy reports_read_mod on reports for select using (
  reporter_id = auth.uid() or private.mod_covers(department, city_id)
);

-- messages : participants uniquement, blocage respecté
create policy messages_insert on messages for insert with check (
  sender_id = auth.uid()
  and exists (select 1 from conversations c
              where c.id = conversation_id
                and auth.uid() in (c.client_id, c.seller_id)
                and not private.is_blocked_between(c.client_id, c.seller_id))
);

-- app_settings : lecture limitée aux clés publiques
create policy settings_read on app_settings for select using (
  private.is_admin() or key like 'pricing.%' or key like 'features.%' or key like 'quota.%'
);
```

Storage (bucket `post-media`, `avatars`, `message-media`) :
- `post-media` et `avatars` : lecture publique, écriture sur le chemin `{uid}/...` uniquement.
- `message-media` : privé, lecture via URL signée générée par `get_message_media_url(message_id)` qui vérifie la participation.

## 7. Fonctions serveur

### 7.1 Quota et publication (le cœur)

```sql
-- Retourne l'état du quota pour l'écran "Publier"
create function get_post_allowance()
returns table (free_daily int, used_today int, bizzplus_daily int, has_bizzplus boolean, credits int, can_post boolean, next_reset timestamptz)
language plpgsql stable security definer as $$
declare
  v_uid uuid := auth.uid();
  v_free int := (private.setting('quota.free_daily'))::int;
  v_plus int := (private.setting('quota.bizzplus_daily'))::int;
  v_has_plus boolean;
begin
  select exists (select 1 from subscriptions s where s.user_id = v_uid and s.status in ('active','grace_period') and s.current_period_end > now())
    into v_has_plus;
  free_daily := v_free;
  bizzplus_daily := case when v_has_plus then v_plus else 0 end;
  has_bizzplus := v_has_plus;
  select coalesce(d.count, 0) into used_today from daily_post_usage d where d.user_id = v_uid and d.day = private.paris_today();
  used_today := coalesce(used_today, 0);
  select coalesce(sum(remaining), 0) into credits from post_credits where user_id = v_uid and remaining > 0 and expires_at > now();
  can_post := used_today < greatest(v_free, bizzplus_daily) or credits > 0;
  next_reset := (private.paris_today() + 1)::timestamp at time zone 'Europe/Paris';
  return next;
end $$;

-- Consomme une unité de quota. Appelée UNIQUEMENT par create_post(), dans la même transaction.
create function private.consume_post_quota(p_uid uuid) returns text  -- 'free' | 'bizzplus' | 'credit'
language plpgsql as $$
declare
  v_day date := private.paris_today();
  v_used int;
  v_limit int := (private.setting('quota.free_daily'))::int;
  v_credit_id uuid;
begin
  if exists (select 1 from subscriptions s where s.user_id = p_uid and s.status in ('active','grace_period') and s.current_period_end > now()) then
    v_limit := greatest(v_limit, (private.setting('quota.bizzplus_daily'))::int);
  end if;

  -- verrou ligne : deux publications simultanées ne passent pas toutes les deux
  insert into daily_post_usage (user_id, day, count) values (p_uid, v_day, 0)
    on conflict (user_id, day) do nothing;
  select count into v_used from daily_post_usage where user_id = p_uid and day = v_day for update;

  if v_used < v_limit then
    update daily_post_usage set count = count + 1 where user_id = p_uid and day = v_day;
    return case when v_limit > (private.setting('quota.free_daily'))::int then 'bizzplus' else 'free' end;
  end if;

  -- sinon, un crédit : le plus proche de l'expiration d'abord
  select id into v_credit_id from post_credits
   where user_id = p_uid and remaining > 0 and expires_at > now()
   order by expires_at asc limit 1 for update skip locked;
  if v_credit_id is null then
    raise exception 'QUOTA_EXCEEDED' using errcode = 'P0001', hint = 'Plus de publication disponible aujourd''hui';
  end if;
  update post_credits set remaining = remaining - 1 where id = v_credit_id;
  return 'credit';
end $$;

-- Création d'une publication : toutes les règles métier au même endroit
create function create_post(p jsonb) returns uuid
language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_shop shops%rowtype;
  v_post_id uuid;
  v_media jsonb;
  v_n_images int; v_n_videos int;
  v_bad text;
  v_source text;
  v_city cities%rowtype;
begin
  -- 1. Prérequis compte
  select * into v_shop from shops where owner_id = v_uid and deleted_at is null;
  if not found then raise exception 'NO_SHOP'; end if;
  if v_shop.status = 'suspended' then raise exception 'SHOP_SUSPENDED'; end if;
  if not exists (select 1 from profiles where id = v_uid and phone_verified and (suspended_until is null or suspended_until < now())) then
    raise exception 'PHONE_NOT_VERIFIED';
  end if;

  -- 2. Validation du contenu
  v_media := p->'media';
  select count(*) filter (where m->>'kind' = 'image'), count(*) filter (where m->>'kind' = 'video')
    into v_n_images, v_n_videos from jsonb_array_elements(v_media) m;
  if not ((v_n_images between 1 and 10 and v_n_videos = 0) or (v_n_videos = 1 and v_n_images = 0)) then
    raise exception 'INVALID_MEDIA';
  end if;
  if v_n_videos = 1 and not (private.setting('features.video'))::boolean then raise exception 'VIDEO_DISABLED'; end if;

  select term into v_bad from banned_keywords
   where severity = 'block' and (unaccent(lower(p->>'title' || ' ' || coalesce(p->>'description',''))) like '%' || unaccent(lower(term)) || '%')
   limit 1;
  if v_bad is not null then raise exception 'FORBIDDEN_CONTENT' using detail = v_bad; end if;

  select * into v_city from cities where id = (p->>'city_id')::int;
  if not found then raise exception 'INVALID_CITY'; end if;

  -- 3. Quota (verrouille et consomme ; lève QUOTA_EXCEEDED sinon)
  v_source := private.consume_post_quota(v_uid);

  -- 4. Insertion
  insert into posts (shop_id, author_id, type, title, description, hashtags, price_mode, price_cents,
                     category_id, city_id, location, expires_at)
  values (v_shop.id, v_uid, (p->>'type')::post_type, p->>'title', p->>'description',
          coalesce((select array_agg(x) from jsonb_array_elements_text(p->'hashtags') x), '{}'),
          coalesce((p->>'price_mode')::price_mode, 'fixed'), (p->>'price_cents')::int,
          (p->>'category_id')::smallint, v_city.id, v_city.location,
          now() + make_interval(days => (private.setting('quota.post_expiry_days'))::int))
  returning id into v_post_id;

  insert into post_media (post_id, kind, position, storage_path, width, height, blurhash, mux_upload_id, video_state)
  select v_post_id, (m->>'kind')::media_kind, ord - 1, m->>'storage_path', (m->>'width')::int, (m->>'height')::int,
         m->>'blurhash', m->>'mux_upload_id', case when m->>'kind' = 'video' then 'uploading'::video_state end
  from jsonb_array_elements(v_media) with ordinality as t(m, ord);

  -- 5. Signalement automatique si mot-clé "flag"
  insert into reports (reporter_id, target_type, post_id, shop_id, reason, details, department, city_id)
  select v_uid, 'post', v_post_id, v_shop.id, 'other', 'auto: ' || term, v_city.department, v_city.id
    from banned_keywords where severity = 'flag'
     and unaccent(lower(p->>'title' || ' ' || coalesce(p->>'description',''))) like '%' || unaccent(lower(term)) || '%'
   limit 1;

  -- 6. Parrainage : première publication du filleul
  perform private.reward_referral_if_first_post(v_uid);

  -- 7. Alertes de recherche (asynchrone : simple insertion dans une file traitée par pg_cron)
  insert into private.job_queue (kind, payload) values ('search_alert_match', jsonb_build_object('post_id', v_post_id));

  return v_post_id;
end $$;
```

Points à retenir :
- La vérification et la consommation du quota sont dans **la même transaction** que l'insertion. Si l'insertion échoue, le quota est rendu.
- `for update` sur la ligne du jour empêche deux appels simultanés de passer avec une seule publication gratuite.
- Modifier une publication (`update posts`) ou changer son statut ne passe pas par cette fonction, donc ne consomme rien.
- Le client appelle `supabase.rpc('create_post', { p })`. Les erreurs `QUOTA_EXCEEDED`, `PHONE_NOT_VERIFIED`, `FORBIDDEN_CONTENT` sont traduites en messages FR dans l'app.

### 7.2 Autres fonctions

| Fonction | Rôle | Sécurité |
|---|---|---|
| `open_shop(name, city_id, bio)` | Crée la boutique, passe `role='seller'`, attribue `founder_rank` si < `quota.founder_limit` | definer, uid |
| `set_active_mode(mode)` | Bascule client / prestataire | definer |
| `record_view(post_id)` | Insère dans `post_views` (1 par utilisateur et par post et par heure) | definer |
| `toggle_like(post_id)`, `toggle_save(post_id)`, `toggle_follow(shop_id)` | Idempotents, mettent à jour les compteurs | definer |
| `feed_for_you(cursor, limit, lat, lng)` | Score = récence + proximité + catégories suivies + boost ; retourne les posts et leurs médias | invoker (RLS) |
| `feed_following(cursor, limit)` | Posts des boutiques suivies | invoker |
| `feed_nearby(lat, lng, radius_km, cursor, limit)` | `ST_DWithin` + tri distance puis récence | invoker |
| `drops_today()` | Boutiques suivies ayant publié aujourd'hui (jour Paris) | invoker |
| `search_posts(q, filters, cursor)` | `search_vector @@ websearch_to_tsquery('french', q)` + `similarity` sur le titre, filtres ville/rayon/prix/type/note | invoker |
| `nearby_shops(lat, lng, radius_km)` | Annuaire « Vendeurs près de toi » | invoker |
| `start_conversation(post_id, first_message, kind)` | Crée ou récupère la conversation, insère le message, incrémente `conversations_count`, marque `is_request_pending` | definer |
| `mark_conversation_read(conversation_id)` | Remet le compteur non lu du lecteur à zéro | definer |
| `can_review(shop_id)` / `create_review(shop_id, rating, body)` | Exige une conversation avec ≥ 1 message de chaque côté ; met à jour `rating_avg` | definer |
| `report_target(type, id, reason, details)` | Remplit `shop_id`, `department`, `city_id` ; masque automatiquement à `moderation.auto_hide_threshold` signalements distincts | definer |
| `moderate(report_id, action, reason, duration)` | Vérifie `mod_covers`, applique l'action (visibility / shop.status / suspended_until), écrit `moderation_actions`, ferme tous les signalements ouverts sur la même cible, crée la notification au prestataire | definer |
| `appeal_action(action_id, text)` | Contestation par le prestataire | definer |
| `decide_appeal(action_id, verdict)` | Admin : `upheld` ou `overturned` (ré-applique l'inverse) | definer, admin |
| `admin_set_moderator(user_id, scope, zone)` / `admin_remove_moderator(user_id)` | Équipe de modération | definer, admin |
| `admin_update_setting(key, value)` | Réglages | definer, admin |
| `admin_overview()` | Compteurs globaux (utilisateurs, prestataires actifs, publications du jour, revenus du mois) | definer, admin |
| `apply_rc_event(event)` | Appelée par l'Edge Function `revenuecat-webhook` ; idempotente sur `rc_event_id` ; crée `purchases`, puis `post_credits` (expiration `credit_validity_days`), ou met à jour `subscriptions`, ou crée `boosts` | service role |
| `use_weekly_bump(post_id)` | Bizz+ : 1 remontée par semaine (`weekly_bump_used_at`) | definer |
| `apply_referral(code)` | À l'inscription ; vérifie que le code n'est pas celui du compte lui-même | definer |
| `private.reward_referral_if_first_post(uid)` | Crédite 3 (`quota.referral_bonus`) aux deux parties | interne |
| `delete_my_account()` | Anonymise le profil, supprime médias et tokens, garde `moderation_actions` et `purchases` (obligations légales) | definer |
| `export_my_data()` | Edge Function : JSON zippé envoyé par URL signée | service role |

### 7.3 Tâches planifiées (pg_cron)

| Tâche | Fréquence | Action |
|---|---|---|
| `expire_posts` | toutes les heures | `status='expired'` où `expires_at < now()` |
| `rollup_views` | toutes les 10 min | Agrège `post_views` dans `post_stats_daily` et `shop_stats_daily`, purge les lignes > 24 h |
| `process_job_queue` | toutes les minutes | Alertes de recherche (`search_alert_match`), envoi des pushs en attente via Edge Function `send-push` |
| `expire_featured` | toutes les 10 min | Rien à écrire : la vue `active_featured` filtre sur `ends_at > now()` ; la tâche recalcule seulement un cache si besoin |
| `subscription_grace_check` | quotidien | Passe `grace_period` en `expired` au-delà de 16 jours sans événement RevenueCat |
| `purge_notifications` | quotidien | Supprime les notifications lues > 90 jours |

### 7.4 Triggers

- `profiles` : création automatique à l'insertion dans `auth.users` (username provisoire `user_xxxx`, `phone_verified` depuis `auth.users.phone_confirmed_at`).
- `posts`, `shops`, `messages`, `follows`, `likes`, `saves`, `reviews` : compteurs dénormalisés.
- `posts` : `protect_post_columns` (voir § 6), et `set_updated_at`.
- `messages` after insert : met à jour `conversations.last_message_*`, incrémente le compteur non lu de l'autre participant, crée la `notification`, et `shop_stats_daily.messages`.
- `moderation_actions` after insert : notification au propriétaire de la boutique avec le motif.
- Realtime : publication `supabase_realtime` sur `messages`, `conversations`, `notifications` (la RLS s'applique aux abonnements).

## 7.5 Écarts entre ce document et les migrations (étape 3)

Les migrations font foi. Différences avec le texte ci-dessus :
- `update_post(post_id, payload)` : toute modification du contenu passe par cette fonction, pour repasser le filtre de mots-clés. Seul `status` se modifie directement.
- Mots interdits : recherche par **mot entier** (pluriel accepté), pas par sous-chaîne. « arme » ne bloque pas « parmesan » ni « charme ».
- Les mots de gravité `flag` créent une entrée dans `private.job_queue` (`keyword_flag`), transformée en signalement à l'étape 10.
- `posts.search_vector` est calculé par `private.post_search_vector()`.
- Une publication dont `expires_at` est dépassée est traitée comme expirée par la RLS, sans attendre la tâche planifiée (étape 6).
- `delete_post(post_id)` : suppression logique par l'auteur.
- Les fichiers remplacés ou supprimés restent dans le bucket `post-media` : nettoyage à prévoir avec les tâches planifiées (étape 6).
- Bizz+ (`subscriptions`) n'existe pas encore : `get_post_allowance().has_bizzplus` vaut `false` jusqu'à l'étape 9.

## 7.6 Écarts entre ce document et les migrations (étape 4)

- Likes, favoris et abonnements : insertions et suppressions directes, protégées par la RLS (on ne like que ce qu'on peut voir, on ne suit pas sa propre boutique). Les compteurs sont tenus par des triggers. Pas de fonctions `toggle_*`.
- `feed(onglet, limite, curseur, position, rayon)` remplace `feed_for_you`, `feed_following` et `feed_nearby`. Elle s'exécute avec les droits de l'appelant, donc la RLS des publications s'applique.
- Classement « Pour toi » : date de remontée, plus 12 h si la catégorie m'intéresse, plus 6 h si je suis la boutique, plus jusqu'à 24 h selon la proximité (0 à 50 km). À revoir quand le volume grandira : la fonction parcourt toutes les publications disponibles.
- « Près de moi » utilise la ville du profil. La position GPS arrive à l'étape 5.
- `post_views` : une ligne par personne, publication et heure. L'agrégation en statistiques arrive à l'étape 7.
- `report_target` : un signalement par personne et par cible, 20 par jour au maximum, masquage automatique au seuil `moderation.auto_hide_threshold`. Messages et avis : étapes 6 et 12.
- Blocage par `block_user` / `unblock_user` : supprime les abonnements dans les deux sens, masque publications et boutique dans les deux sens.
- `updated_at` des publications et boutiques ne change plus quand seul un compteur bouge.

## 7.7 Écarts entre ce document et les migrations (étape 5)

- `search_posts(texte, catégorie, type, ville, position, rayon, prix min, prix max, note min, tri, limite, décalage)` : une seule fonction pour la recherche et le parcours par catégorie. Elle renvoie les mêmes colonnes que `feed`, avec les droits de l'appelant (RLS et blocages appliqués).
- Texte : recherche plein texte en français (pluriels, accents, casse), tolérance aux fautes par `word_similarity` (seuil 0,45) sur le titre et les hashtags, et correspondance sur le nom de la boutique.
- Tri « Pertinence » : pertinence arrondie au dixième, puis les publications à moins de 50 km du point de référence, puis les plus récentes. Sans texte, le parcours montre donc d'abord le local. Autres tris : récent, prix croissant ou décroissant, distance.
- Pagination par décalage (24 par page, 48 au maximum). Suffisant à ce volume, à revoir avec le classement du feed.
- Point de référence commun au feed, à la recherche et à l'annuaire, par `private.search_origin` : position GPS si elle est fournie, sinon ville choisie, sinon ville du profil. `feed` gagne le paramètre `p_city_id` (migration 0013).
- La position GPS n'est jamais enregistrée : elle part en paramètre des requêtes et reste dans la mémoire de l'app.
- `find_shops(texte, ville, position, rayon, catégorie, limite)` : annuaire « Vendeurs près de toi » trié par distance, ou boutiques par nom (approximatif) sans limite de rayon.
- `search_alerts` : au moins un mot-clé ou une catégorie, 20 alertes par personne au maximum (`TOO_MANY_ALERTS`), lecture et écriture réservées au propriétaire. L'envoi des notifications arrive à l'étape 6.

## 7.8 Personnalisation de la boutique (migration 0015)

- `shops.theme` : clé de couleur (`orange`, `citron`, `ciel`, `rose`, `menthe`, `lilas` ; 12 couleurs Bizz+ en plus depuis 0033, voir 7.22), contrôlée par une contrainte. L'app la traduit en couleur (`shopThemes` dans `src/theme/theme.ts`).
- `shops.tagline` : accroche de 1 à 60 caractères, facultative.
- `shops.cover_url` existait déjà. La photo est stockée dans le bucket `avatars`, dossier du vendeur.
- Seul le propriétaire modifie ces champs : droit de mise à jour par colonne, plus la RLS existante.

## 7.9 Écarts entre ce document et les migrations (étape 6)

- Une conversation par couple boutique et client (`unique (shop_id, client_id)`), pas une par publication. La publication concernée est portée par le message (`messages.post_id`) et rappelée dans `conversations.last_post_id`.
- Aucune écriture directe : `start_conversation`, `send_message` et `mark_conversation_read` font les contrôles (blocage, limites, appartenance). Un trigger tient l'aperçu, les compteurs de non-lus, `is_request_pending` et crée la notification du destinataire.
- « C'est dispo ? » : message de type `availability_request`, une seule fois par publication et par jour.
- Limites : 30 messages par minute, 40 nouvelles conversations par jour.
- `my_conversations(côté, id)` et `unread_counts()` s'exécutent avec les droits de l'appelant.
- Photos des messages : bucket privé `message-media`, chemin `<conversation>/<expéditeur>/<fichier>`, lecture par URL signée, réservée aux deux participants.
- `report_target` accepte les messages. Seul un participant peut signaler, et pas son propre message.
- Push : pas d'Edge Function `send-push`. Un trigger sur `notifications` appelle `private.send_push`, qui poste vers le service d'Expo avec `pg_net`. Les accusés de réception d'Expo ne sont pas encore relus ; les jetons inactifs depuis 120 jours sont purgés.
- Les textes des notifications sont écrits en français côté serveur (titre de l'alerte), puisque le push part de la base.
- Alertes de recherche : chaque nouvelle publication est mise en file (`private.job_queue`), traitée chaque minute par `pg_cron`. Mêmes règles de correspondance que la recherche, une notification par alerte toutes les 30 minutes au plus.
- Tâches `pg_cron` : `bizz-process-jobs` (chaque minute), `bizz-expire-posts` (chaque heure), `bizz-purge` (chaque nuit). `rollup_views` arrive à l'étape 7.
- Realtime : `messages`, `conversations` et `notifications` sont publiées ; la RLS filtre ce que chaque personne reçoit.

## 7.10 Écarts entre ce document et les migrations (étape 7)

- `post_views` garde une ligne par personne, publication et heure pendant trois jours. `private.rollup_stats`, toutes les 10 minutes, réécrit les totaux du jour et de la veille dans `post_stats_daily` et `shop_stats_daily` (idempotent), met à jour `posts.views_count` et `posts.conversations_count`, puis purge.
- `shop_stats_daily.messages` compte les messages reçus des clients ; `new_followers` les abonnements du jour.
- Les tableaux de statistiques ne sont pas lisibles directement. `seller_dashboard()` et `post_stats(id)` vérifient que la boutique ou la publication appartient à l'appelant.
- Les chiffres du tableau de bord sont exacts à l'instant : jours anciens lus dans les totaux, aujourd'hui et hier comptés sur les vues brutes.
- « Demandes à traiter » = conversations où le client a écrit en dernier (`is_request_pending`).
- Les statistiques détaillées réservées à Bizz+ arriveront avec l'étape 9. Aujourd'hui tout vendeur voit ses chiffres.

## 7.11 Vitrine (migration 0019)

- `posts.is_showcase` (faux par défaut). `create_post` reçoit `"showcase": true` : pas de quota consommé, plafond `showcase.max_items` (12) vérifié sous verrou de la boutique, erreur `SHOWCASE_FULL` au-delà, `expires_at` à 100 ans.
- `showcase_allowance()` renvoie le nombre d'articles en vitrine et le plafond.
- `feed`, `drops_today` et `search_posts` excluent les articles de vitrine. Le trigger `posts_queue_alerts` ne met pas ces articles en file : aucune alerte de recherche.
- `update_post` ne change pas la destination d'un article. `shops.posts_count` compte vitrine et publications.

## 7.12 Modération (migration 0020)

- `moderation_actions` suit le schéma prévu, avec en plus : `target_user_id` (la personne concernée, qui peut être le client pour un message), `department` et `city_id` (zone), `reverts_action_id` et `reverted_at` (levée d'une décision), `appealed_at` et `appeal_note`. `moderator_id` est vide pour une action automatique. Les clés étrangères sont en `set null` pour garder le journal.
- `reports.reporter_id` devient facultatif : vide = signalement automatique (mot-clé à vérifier).
- Fonctions : `moderate(report, action, motif, jours)`, `revert_moderation(action, motif)`, `appeal_action(action, texte)`, `decide_appeal(action, verdict, note)` (admin), `moderation_queue()`, `moderation_history()`.
- `private.mod_scope_ok(uid, département, ville)` lit les droits dans `profiles`. `private.mod_covers` (jeton) reste utilisé par les policies de lecture de `reports` et `moderation_actions`.
- Triggers : notification à la personne à chaque décision (sauf Ignorer) ; refus d'un message envoyé par un compte suspendu.
- `process_job_queue` traite aussi `keyword_flag` et `post_auto_hidden`. Tâche `bizz-lift-suspensions` toutes les 10 minutes.
- Storage : policy `message_media_select_moderation` sur le bucket `message-media`.

## 7.13 Classement des boutiques (migration 0021)

- `top_shops(lat, lng, ville, rayon, limite)` : boutiques actives classées sur `shop_stats_daily` des 7 derniers jours. Fonction `security definer` (les tables de statistiques ne sont pas lisibles directement) qui applique elle-même les règles de visibilité : boutique active, non supprimée, au moins un article, pas de blocage.

## 7.14 Admin (migrations 0022 et 0023)

- Fonctions réservées aux admins (droit lu dans `profiles`) : `admin_overview()`, `admin_team()`, `admin_find_users(q)`, `admin_set_moderator(user, scope, zone)`, `admin_remove_moderator(user)`, `admin_settings()`, `admin_update_setting(key, value)`, `admin_categories()`, `admin_save_category(id, label, actif, ordre)`, `admin_keywords()`, `admin_add_keyword(terme, gravité)`, `admin_remove_keyword(id)`.
- Trigger `app_settings_validate` : même type JSON qu'avant, entier dans les bornes du réglage, et pour un prix seul `display` peut changer.
- `app_settings.updated_by` et `banned_keywords.created_by` passent en `on delete set null`.

## 7.15 Validation avant mise en ligne (migrations 0024 et 0025)

- `visibility` gagne `pending_review` et `rejected` (migration séparée : une valeur d'enum ne s'utilise pas dans la transaction qui l'ajoute).
- `posts` : `approved_at` (première validation), `submitted_at` (entrée dans la file), `reviewed_by`, `reviewed_at`, `review_reason` (motif du dernier refus).
- `create_post` et `update_post` décident de l'état selon `private.review_required(uid)`. `review_post(post, valider, motif)` et `moderation_review_queue()` pour les modérateurs. `private.approve_post` met en ligne et date la publication ; `private.notify_reviewers` prévient les modérateurs de la zone.
- Un refus écrit une ligne `remove_post` dans `moderation_actions` ; `revert_action` et `decide_appeal` savent la lever.

## 7.16 Avis et parrainage (migrations 0026 et 0027)

- `moderation_action_kind` gagne `hide_review` (migration séparée, même raison que 0024).
- `reviews` : un avis par (`shop_id`, `author_id`), `rating` de 1 à 5, `body` de 500 caractères au plus, `visibility`. Lecture : avis visibles pour tous, le sien toujours, ceux de sa zone pour un modérateur. Aucune écriture directe : tout passe par les fonctions.
- Trigger `reviews_refresh_rating` : recalcule `shops.rating_avg` et `shops.rating_count` sur les avis visibles.
- `review_status(shop)` renvoie `{can_review, reason, review}` avec `reason` parmi `ok`, `own_shop`, `no_message`, `no_reply`. `save_review(shop, note, commentaire)` crée ou modifie (erreurs `CANNOT_REVIEW_OWN`, `REVIEW_NEEDS_EXCHANGE`, `INVALID_RATING`, `REVIEW_TOO_LONG`, `FORBIDDEN_CONTENT`, `REVIEW_LOCKED`). `delete_review(avis)`. `shop_reviews(shop, limit, offset)`.
- `private.review_exchange(shop, uid)` : vrai si le client a écrit à la boutique et que le vendeur a répondu dans la même conversation.
- Signalement et modération : `report_target('review', …)`, `reports.review_id` et `moderation_actions.review_id`, décision `hide_review` dans `moderate`, levée dans `revert_action` et `decide_appeal`, objet `review` dans `moderation_queue()`.
- `referrals` : (`referrer_id`, `referee_id` unique, `rewarded_at`). `apply_referral(code)` (erreurs `REFERRAL_ALREADY_SET`, `REFERRAL_TOO_LATE`, `REFERRAL_CODE_UNKNOWN`, `REFERRAL_OWN_CODE`). `my_referral()` renvoie le code, le bonus, les compteurs et le parrain.
- Trigger `posts_reward_referral` : à la première publication (hors vitrine) qui passe à `visible`, `private.reward_referral` crédite `quota.referral_bonus` publications à chacun (`post_credits`, source `referral`) et notifie les deux.

## 7.17 Vidéo (migration 0028)

- `post_media` avait déjà les colonnes Mux depuis 0009 (`mux_upload_id`, `mux_asset_id`, `mux_playback_id`, `video_state`, `duration_s`).
- `video_uploads` : (`upload_id`, `user_id`, `asset_id`, `playback_id`, `state`, `duration_s`, `error`). Lecture : les siens. Écriture : fonctions serveur uniquement (rôle service).
- `private.set_post_media` : une vidéo doit être un envoi de l'auteur lui-même, non raté (`VIDEO_FAILED`), pas déjà utilisé par une autre publication ; son état est recopié depuis `video_uploads` (une vidéo prête avant la publication n'est pas perdue).
- `video_event(upload, asset, playback, état, durée, erreur)` : appelée par le webhook (rôle service seulement). Les états n'avancent que dans un sens : `uploading`, `processing`, `ready` ; `errored` est définitif et prévient l'auteur une fois.
- `video_settings()` : `{enabled, max_seconds}`, pour que l'app sache si elle propose la vidéo.
- Trigger `posts_video_guard` : une publication ne passe pas en ligne tant que sa vidéo n'est pas prête (`VIDEO_NOT_READY`).
- `feed` et `search_posts` : chaque média indique `kind`, `playback_id` et `duration_s` ; une publication dont la vidéo n'est pas prête est laissée de côté.
- Fonctions Edge : `mux-upload` (utilisateur connecté, 10 envois par heure au plus) et `mux-webhook` (sans JWT, signature `mux-signature` vérifiée, vidéo de plus de 60 s refusée et supprimée chez Mux). Logique commune testée dans `src/lib/__tests__/mux.test.ts`.

## 7.18 Arrondissements et livraison (migration 0029)

- `cities.parent_id` (vers `cities`) et `cities.district` (numéro) : remplis ensemble ou pas du tout. Les 45 arrondissements de Paris, Lyon et Marseille sont insérés par la migration (identifiant = code INSEE, comme les communes ; source geo.api.gouv.fr). Le chargeur des communes (`scripts/load-cities.ts`) ne les touche pas.
- `search_cities(q, max_results)` : une commune est suivie de ses arrondissements dans l'ordre ; la saisie est ramenée à la forme du slug (« lyon 3 » trouve `lyon-3e`) ; un code postal trouve la commune et l'arrondissement.
- `private.mod_scope_ok` et `private.mod_covers` : un modérateur de zone « ville » couvre la commune et ses arrondissements.
- `shops.pickup` (vrai par défaut), `shops.delivery_km` (1 à 200, nul = ne livre pas), `shops.ships`, `shops.delivery_note` (80 caractères). Contrainte `shops_handover` : au moins un des trois. Le propriétaire les modifie lui-même (droit de mise à jour sur ces quatre colonnes, RLS inchangée).
- `feed` et `search_posts` renvoient `delivery` : `local` (la boutique livre jusqu'au lieu du client), `ships` (colis) ou nul. L'onglet `nearby` du fil accepte aussi les boutiques qui livrent jusqu'au client. `search_posts` prend `p_delivery` : seulement ce qui peut arriver chez le client, sans tenir compte du rayon.

## 7.19 Options de remise et de paiement (migration 0030)

- `shops.delivery_fee_cents` (0 = gratuite, nul = non précisé), `delivery_free_from_cents`, `delivery_delay` (`same_day`, `24h`, `48h`, `week`, `appointment`), `payment_methods` (`cash`, `card`, `transfer`, `paypal`, `wero`, `lydia`). Contraintes de valeurs ; le propriétaire les modifie lui-même.
- `nearest_city(lat, lng)` : le lieu le plus proche à 50 km au plus ; jamais une commune qui a des arrondissements, toujours l'arrondissement.
- `find_shops` : inclut les boutiques qui livrent jusqu'au client, renvoie `delivery` et `delivery_free`. `feed` et `search_posts` renvoient aussi `delivery_free`.

## 7.20 Activités de la boutique (migration 0031)

- `shops.offer_types` (`post_type[]`, 1 à 4 valeurs, triées et sans doublon via `private.clean_offer_types`), index GIN. Remplie pour les boutiques existantes à partir de leurs publications, sinon `{object}`. Le propriétaire la modifie lui-même.
- `open_shop(..., p_offer_types)` : obligatoire, sinon `INVALID_OFFER_TYPES`.
- `find_shops(..., p_type)` : filtre par activité et renvoie `offer_types`.

## 7.21 Lien de boutique en ligne (migration 0032)

- `shop_links` (une ligne par boutique) : `url`, `host`, `status` (`pending`, `ok`, `review`, `broken`, `blocked`), `reason`, `final_url`, `final_host`, `approved_site`, `page_title`, `http_status`, `domain_created`, `fails`, `clicks`, `checked_at`, `next_check_at`. Lecture : tout le monde quand `ok` et boutique active ; le propriétaire dans tous les états. Aucune écriture directe.
- `link_domains` : règles par domaine (`blocked`, `shortener`, `platform`), lues et écrites par les fonctions seulement.
- `shop_link_clicks` (une visite par personne et par jour), `shop_link_reports` (un signalement par personne et par adresse).
- Fonctions : `set_shop_link(url)` (vide = retirer), `open_shop_link(shop_id)` (renvoie l'adresse et compte la visite), `report_shop_link(shop_id, details)`, `moderation_link_queue()`, `review_shop_link(shop_id, approve, reason)`. Réservées au rôle service : `link_checks_due(limit)`, `link_record_check(shop_id, url, result)`.
- Planification : `bizz-link-check` chaque minute, qui réveille la fonction `link-check` seulement si un lien est à vérifier. Adresse et secret partagé dans Supabase Vault (`bizz_link_check_url`, `bizz_link_check_secret`).

## 7.22 Studio boutique et Bizz+ (migration 0033)

- `subscriptions` réelle (remplace le modèle prévu plus haut, sans `status` ni `current_period_end`) : une ligne par personne avec Bizz+, `source` (`store` pour les achats de l'étape 9, `gift` quand un admin l'offre), `product`, `expires_at`, `granted_by`, `note`. Lecture : soi seulement. Aucune écriture directe.
- `shops.plus_until` (public) : recopié depuis `subscriptions` par un trigger, pour que la page sache sans requête de plus si la boutique a Bizz+. `shops.style` (jsonb) : `color2`, `backdrop`, `frame`, `font`, `grid`, `pinned` (jusqu'à 3 publications de la boutique), `tags` (jusqu'à 3), `banner` (80 caractères, mots-clés interdits vérifiés), `cover_zoom`.
- `shops.theme` passe à 18 couleurs (6 gratuites, 12 Bizz+). La colonne n'est plus modifiable directement : tout passe par `save_shop_style(theme, style)`, qui valide le style (`INVALID_STYLE`, `PINNED_NOT_FOUND`, `FORBIDDEN_CONTENT`) et refuse les options Bizz+ sans Bizz+ (`PLUS_REQUIRED`).
- Quand Bizz+ s'arrête, rien n'est effacé : l'app affiche la version gratuite du style (`effectiveLook` dans `src/lib/shopStyle.ts`). Une publication supprimée sort d'« À la une » (trigger).
- Admin : `admin_grant_plus(user_id, days, note)` (1 à 366 jours, ajoutés à la date de fin en cours, notification « Bizz+ offert »), `admin_end_plus(user_id)`. Un Bizz+ payé dans le store ne se modifie pas ici (`PLUS_FROM_STORE`). (`admin_plus_lookup` est remplacée par `admin_users` en 0034.)

## 7.23 Gestion des comptes et annonces (migrations 0034 et 0035)

- `admin_audit` : journal des actions admin (`admin_id`, `user_id`, `action` parmi grant_plus, end_plus, credits, message, warn, suspend, unsuspend, note, announce, `details` jsonb). RLS sans politique : lu seulement via `admin_user_detail`.
- Lecture (admin) : `admin_users(query, filter, offset)` (30 par page ; filtres all, sellers, clients, plus, suspended, new, staff ; `INVALID_FILTER`), `admin_user_counts()`, `admin_user_detail(user_id)` (identité, dernière connexion, boutique, chiffres, Bizz+, historique = journal admin + décisions de modération, 40 lignes ; depuis 0035 les sanctions ne viennent que de `moderation_actions`).
- Actions (admin) : `admin_grant_plus` / `admin_end_plus` (journalisées), `admin_give_credits(user_id, amount 1-100, note)` (`INVALID_AMOUNT`), `admin_message_user(user_id, title 2-60, body 2-500, open)` (`INVALID_MESSAGE`), `admin_sanction(user_id, 'warn'|'suspend', reason, days 1-365)` (écrit dans `moderation_actions`, contestable ; `REASON_REQUIRED`, `INVALID_DURATION`), `admin_unsuspend(user_id, reason)` (`NOT_SUSPENDED`), `admin_add_note(user_id, text)` (`INVALID_NOTE`). Aucune action sur un admin pour les sanctions (`CANNOT_TARGET_ADMIN`). `open` ∈ studio, publish, publish_more, referral, search : l'app ouvre l'écran voulu depuis la notification.
- `announcements` (`audience` all, sellers, clients, plus, department, city ; `zone` ; `title`, `body`, `open`, `banner_until`, `recipients`, `sent_by`) et `announcement_dismissals` : fermées en lecture directe. `admin_audience_count(audience, zone)`, `admin_announce(...)` (une notification par destinataire, renvoie leur nombre ; `INVALID_AUDIENCE`, `TOO_MANY_ANNOUNCEMENTS` au-delà de 10 par 24 h), `admin_announcements()`, `admin_end_banner(id)`.
- Tout le monde : `current_announcement()` (la bannière en cours qui me concerne, pas encore fermée) et `dismiss_announcement(id)`.

## 7.24 Vidéos supprimées chez Mux (migrations 0036 et 0037)

- `video_trash` (`asset_id`, `reason` post_deleted | unused | account_erased, `attempts`, `next_try_at`, `done_at`, `last_error`) : les fichiers Mux à supprimer. RLS sans politique, lecture service_role seulement.
- Entrent dans la corbeille : la vidéo d'une publication supprimée par son auteur ; une vidéo envoyée il y a plus de 24 h qu'aucune publication n'utilise ; les vidéos d'un compte effacé (trigger sur la suppression de `video_uploads`). Une publication refusée ou masquée par la modération (`deleted_at` vide) garde la sienne.
- `private.sweep_video_trash()` remplit la corbeille ; `private.kick_video_trash()` (pg_cron `bizz-video-trash`, toutes les 15 min) la remplit puis réveille la fonction `mux-cleanup` (adresse et secret dans Vault : `bizz_mux_cleanup_url`, `bizz_mux_cleanup_secret`).
- Pour la fonction (service_role) : `video_trash_claim(limit)` (prend les fichiers dus, nouvel essai 15 min × essais plus tard, 10 essais au plus) et `video_trash_done(asset_id, ok, error)`. Une réponse 404 de Mux compte comme supprimée.
- `set_post_media` refuse une vidéo de la corbeille (`VIDEO_FAILED`).
- 0037 : la vidéo d'une publication expirée depuis plus de 30 jours part aussi (`reason` post_expired). Une fois le fichier supprimé chez Mux, `video_trash_done` passe ses médias en `errored` sans `mux_playback_id` (l'app affiche « Vidéo supprimée » pour une publication expirée).

## 7.25 Rappel « Note la boutique » (migration 0038)

- `conversations.review_prompted_at` : date du rappel envoyé au client (une fois par conversation). Les conversations existantes avec une réponse de la boutique sont marquées à la migration, pour ne pas recevoir de rappel tardif.
- Réglage `reviews.prompt_delay_minutes` (60 par défaut, borné de 0 à 10 080).
- `private.send_review_prompts()` (pg_cron `bizz-review-prompts`, toutes les 10 min, 500 au plus par passage) : conversation dont la première réponse de la boutique (hors messages système) date de plus que le délai et de moins de 7 jours, où le client a écrit, sans avis du client sur cette boutique, boutique active, pas de blocage. Elle marque la conversation et insère une notification `system` avec `data = {conversation_id, as: 'client', rate: true}` (la notification part en push comme les autres). Fonction non exposée à l'API.

## 7.26 Une semaine au plus (migration 0039)

- `quota.post_expiry_days` passe à 7 ; le contrôle des réglages (`private.app_settings_validate`) le borne de 1 à 7 jours (7 à 365 avant).
- À la migration, les publications en ligne (hors vitrine) qui expiraient plus tard reçoivent `expires_at = now() + 7 jours`.

## 7.27 Démo toujours en ligne (migration 0040)

- `private.renew_demo_posts()` (pg_cron `bizz-renew-demo-posts`, chaque jour à 3 h 17 UTC) : les publications en ligne des comptes de démo (`demo…@bizz.test`, hors vitrine) qui expirent dans moins de 6 jours repartent pour 7 jours. Ne touche aucun autre compte. Fonction non exposée à l'API.

## 7.28 Ménage des vidéos inconnues chez Mux (migration 0041)

- `video_trash.reason` accepte `orphan`.
- `video_orphans_mark(p_assets jsonb)` (service_role) : reçoit la liste lue chez Mux `[{id, upload_id, created_at}]` et met à la corbeille chaque fichier créé il y a plus de 48 h, absent de `post_media` (asset ou upload), absent de `video_uploads` (asset ou upload) et pas déjà à la corbeille. 5 000 au plus par appel.
- `private.kick_mux_orphans()` (pg_cron `bizz-mux-orphans`, chaque jour à 2 h 43 UTC) réveille `mux-cleanup` avec `{"sweep": true}` ; la fonction liste les fichiers chez Mux (100 par page, 50 pages au plus), appelle `video_orphans_mark`, puis vide la corbeille comme d'habitude. Elle répond `{deleted, failed, listed, orphans}`.

## 7.29 Grande grille gratuite (migration 0042)

- `private.clean_shop_style` : un look sans `grid` est enregistré avec `2` (deux grandes cartes), au lieu de `3`.
- `private.style_plus_features` ne compte plus `grid` : `save_shop_style` accepte 2 ou 3 sans Bizz+. Les looks déjà enregistrés gardent leur grille.

## 7.30 Temps de réponse des boutiques (migration 0043)

- `shops.reply_minutes integer` (null par défaut) : médiane sur 30 jours du délai entre une demande du client (premier message, ou premier après un message de la boutique) et le message suivant de la boutique, en minutes. Une demande sans réponse depuis plus de 24 h compte 2 880 ; plus récente, elle n'est pas comptée. Null sous 3 demandes. Pas de droit d'écriture pour les membres.
- `private.refresh_reply_times()` recalcule toutes les boutiques et n'écrit que celles qui changent (pg_cron `bizz-reply-times`, chaque heure à la 37e minute). Index `messages_recent (created_at)`.
- L'app affiche « moins d’1 h » (≤ 60), « quelques heures » (≤ 180), « 1 jour » (≤ 1 440), rien au-delà (`src/lib/replyTime.ts`).

## 7.31 Recherche plus complète (migration 0046)

- `search_posts` prend un paramètre de plus, en dernier : `p_since_hours` (publiées ou remontées dans les N dernières heures, de 1 à 720). Les appels existants restent valables.
- `search_posts` renvoie `total_count` : le nombre total d'annonces qui correspondent, avant la pagination (« 128 annonces »).
- `search_suggest(p_query)` : pendant la frappe, les 3 catégories où les mots sont trouvés, avec le nombre d'annonces. Mêmes règles de correspondance et de visibilité que `search_posts` ; exécutée avec les droits de la personne connectée.

## 7.32 Accueil de la recherche (migration 0047)

- `search_category_counts(p_lat, p_lng, p_city_id, p_radius_km)` : pour chaque catégorie active, le nombre d'annonces trouvables autour du lieu (« Food et pâtisserie · 5 annonces »). Mêmes règles de visibilité que `search_posts` ; le rayon ne s'applique que si le lieu est connu. Une catégorie sans annonce n'est pas renvoyée (0 côté app).
- `search_trends(p_lat, p_lng, p_city_id, p_radius_km, p_limit = 5)` : « Tendances près de toi », les hashtags les plus vivants autour du lieu. Chaque annonce compte 1, plus ses j'aime, enregistrements (x2), conversations (x2) et vues (/25), avec un poids qui baisse en une dizaine de jours depuis la publication ou la remontée. Un hashtag doit être utilisé par au moins deux boutiques. De 1 à 10 résultats.
- Les deux s'exécutent avec les droits de la personne connectée ; réservées aux comptes connectés.

## 7.33 Objets et prestations (migration 0048)

- La recherche sépare deux côtés : « Objets » (types `object` et `creation`, ce qu'on achète) et « Prestations » (`service` et `rental`, ce qu'on réserve).
- `search_posts`, `search_suggest`, `find_shops`, `search_category_counts` et `search_trends` prennent un dernier paramètre facultatif `p_types` (liste de types ; vide = tous). `find_shops` garde les boutiques qui proposent au moins un de ces types. Les appels existants restent valables ; le reste des fonctions ne change pas.

## 7.34 Catégories refaites (migrations 0049 et 0050)

- 23 catégories actives, construites à partir des catégories de Leboncoin, Vinted, Etsy, Planity, Treatwell, Yoojo, AlloVoisins, StarOfService et Superprof. Ajoutées : `traiteur`, `wellness`, `jewelry`, `culture`, `pets`, `cleaning`, `moving`, `lessons`, `creative`. Renommées : `food` (Pâtisserie et douceurs), `hair`, `home`, `tech`, `services` (Bricolage et travaux), `events`, `vehicles`.
- 0053 (2026-12-07) : 25 catégories actives. Ajoutées juste après `traiteur` : `snack` (Snack et fast-food, icône `burger`) et `restaurant` (Restaurants, icône `cutlery`) ; les suivantes descendent de deux places.
- Les lignes existantes gardent leur id : aucune annonce ne change de catégorie, sauf quelques annonces de démo (comptes `demo…@bizz.test`) déplacées vers une catégorie plus juste.
- `categories.icon` contient désormais une clé de `src/ui/categoryIcons.tsx` (`cupcake`, `pot`, `nail-polish`…). Les anciens noms Lucide restent compris par l'app.

## 7.35 Boutiques « À la une » de l'accueil (migration 0051)

- `home_featured(p_lat, p_lng, p_city_id, p_radius_km, p_limit)` : les boutiques les plus actives des 7 derniers jours autour du lieu, pour la rangée « À la une » de l'accueil. Même score et mêmes départages que `top_shops` (vues + 3 × messages + 5 × nouveaux abonnés, lus dans `shop_stats_daily`) : « À la une » et le Top ne se contredisent jamais. Gratuit et automatique, aucune boutique ne paie pour y être.
- Chaque ligne porte ce que la carte affiche : `rank`, nom, avatar, ville, distance, abonnés, note, `following`, la catégorie la plus fréquente de ses annonces visibles (`category_slug`, `category_label`) et `covers`, jusqu'à 3 annonces récentes : `[{post_id, kind, storage_path, playback_id}]`.
- Écartées : ma propre boutique, les vendeurs bloqués, les boutiques sans annonce visible avec photo ou vidéo prête. `p_limit` borné de 1 à 10 (6 par défaut). Réservée aux comptes connectés.

## 7.36 Sous-catégories et « Pour » (migration 0054)

- 128 sous-catégories, de 3 à 10 par catégorie, les plus recherchées en premier (« Autre » n'en a pas). Ce sont des lignes de `categories` avec un `parent_id`, slug `<catégorie>-<sous-catégorie>` (`fashion-sneakers`, `hair-braids`…), et l'icône de leur catégorie. Deux niveaux seulement.
- `posts.subcategory_id` (facultatif, une sous-catégorie de `posts.category_id`) et `posts.audience` (enum `audience` : `women`, `men`, `unisex` ; facultatif, seulement pour les catégories où `categories.audience` est vrai : `fashion` et `jewelry`). `posts.category_id` reste toujours une catégorie principale : tout ce qui compte ou filtre par catégorie est inchangé.
- `create_post` et `update_post` lisent `subcategory_id` et `audience` dans le JSON. Erreurs : `INVALID_SUBCATEGORY` (pas une sous-catégorie active de la catégorie), `INVALID_POST_AUDIENCE`, et `INVALID_CATEGORY` si `category_id` est une sous-catégorie. Une app qui n'envoie pas ces deux clés garde les valeurs existantes tant que la catégorie ne change pas.
- `search_posts` prend deux derniers paramètres facultatifs : `p_subcategory_id` et `p_audience` (`women` montre aussi les annonces `unisex`, comme `men`). La recherche par mots trouve aussi le nom de la sous-catégorie (« basket » trouve les annonces rangées dans « Baskets »).
- Les alertes de recherche gardent seulement la catégorie : une alerte créée depuis « Baskets » prévient pour toute la catégorie Mode.

## 8. Données de démo (seed)

`supabase/seed.sql` + script `scripts/seed-demo.ts` (images libres de droits via Unsplash, téléchargées une fois dans Storage) :
- 4 comptes de test : client, prestataire, modérateur (zone : département 69), admin. Connexion par numéros de test Supabase (`+33600000001` à `04`), avec un code choisi dans le dashboard et jamais écrit dans le dépôt. Le code `123456` ne sert qu'en local (`supabase/config.toml`). Les comptes modérateur et admin de test sont supprimés avant le lancement.
- 34 boutiques réparties sur Lyon, Paris, Marseille, Lille, Bordeaux, Nantes, Toulouse, Villeurbanne, dont 2 snacks (Vénissieux, Villeurbanne) et 2 restaurants (Lyon) ajoutés le 2026-12-07.
- 166 publications sur 16 catégories, prix réalistes, 10 en `reserved`, 10 en `sold`, 5 avec boost `featured_24h`.
- 20 conversations, 40 messages, 15 avis, 8 signalements ouverts, 3 actions de modération.
- `cities` : les ~35 000 communes depuis le fichier officiel (un script de chargement, pas un seed à la main).
