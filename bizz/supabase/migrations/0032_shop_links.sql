-- 0032 Shop website link, watched by the server.
--
-- A seller can show one link to their own online shop. The link is never shown as typed:
--   1. the server cleans it (https, a real domain name, no shortener, no blocked host) or refuses it;
--   2. the edge function `link-check` opens it (following redirects), notes where it really lands,
--      the page title, the age of the domain and, when a Web Risk key is set, Google's verdict;
--   3. only then is it shown. It is opened again every day; a link that stops answering is hidden,
--      a link that starts landing on another site goes back to the moderators.
-- Customers see a "you are leaving Bizz" screen before going out, and can report the link.

create type public.link_status as enum ('pending', 'ok', 'review', 'broken', 'blocked');

-- ---------------------------------------------------------------------------
-- Domain rules (admin managed). 'blocked': refused for everyone. 'shortener': refused, the final
-- address is asked instead. 'platform': hosted shops and marketplaces; each sub-domain is its own site
-- and a moderator block never blocks the platform itself.
-- ---------------------------------------------------------------------------
create table public.link_domains (
  domain      text primary key,
  kind        text not null,
  note        text,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint link_domains_kind check (kind in ('blocked', 'shortener', 'platform')),
  constraint link_domains_domain check (domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$')
);
alter table public.link_domains enable row level security;
-- no policy: read and written through the functions below only

insert into public.link_domains (domain, kind) values
  ('bit.ly', 'shortener'), ('tinyurl.com', 'shortener'), ('t.co', 'shortener'), ('goo.gl', 'shortener'), ('ow.ly', 'shortener'),
  ('is.gd', 'shortener'), ('cutt.ly', 'shortener'), ('rebrand.ly', 'shortener'), ('shorturl.at', 'shortener'), ('tiny.cc', 'shortener'),
  ('rb.gy', 'shortener'), ('t.ly', 'shortener'), ('bl.ink', 'shortener'), ('s.id', 'shortener'), ('v.gd', 'shortener'),
  ('buff.ly', 'shortener'), ('lnkd.in', 'shortener'), ('shorturl.com', 'shortener'), ('urlz.fr', 'shortener'), ('qrco.de', 'shortener'),
  ('myshopify.com', 'platform'), ('wixsite.com', 'platform'), ('squarespace.com', 'platform'), ('square.site', 'platform'),
  ('bigcartel.com', 'platform'), ('webflow.io', 'platform'), ('wordpress.com', 'platform'), ('sumupstore.com', 'platform'),
  ('etsy.com', 'platform'), ('vinted.fr', 'platform'), ('leboncoin.fr', 'platform'), ('ebay.fr', 'platform'), ('amazon.fr', 'platform'),
  ('linktr.ee', 'platform'), ('beacons.ai', 'platform'), ('wizishop.com', 'platform'), ('company.site', 'platform'),
  ('jimdosite.com', 'platform'), ('ueniweb.com', 'platform'), ('godaddysites.com', 'platform'), ('hostinger.fr', 'platform'),
  ('planity.com', 'platform'), ('treatwell.fr', 'platform'), ('calendly.com', 'platform'), ('helloasso.com', 'platform')
on conflict (domain) do nothing;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
/** Host without "www.". */
create function private.link_bare_host(p_host text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(p_host), '^www\.', '')
$$;

/** The rule that applies to a host (the host itself or one of its parent domains), longest match first. */
create function private.link_rule(p_host text) returns text
language sql stable set search_path = '' as $$
  select d.kind from public.link_domains d
   where private.link_bare_host(p_host) = d.domain or private.link_bare_host(p_host) like '%.' || d.domain
   order by char_length(d.domain) desc
   limit 1
$$;

/**
 * The "site" a host belongs to, used to notice a link that starts landing elsewhere and to look up the
 * age of the domain: the registrable domain (shop.example.fr -> example.fr, a.example.co.uk -> example.co.uk),
 * except on platforms where every sub-domain is its own site (maboutique.myshopify.com).
 */
create function private.link_site(p_host text) returns text
language plpgsql stable set search_path = '' as $$
declare
  h text := private.link_bare_host(p_host);
  v_platform text;
begin
  select d.domain into v_platform from public.link_domains d
   where d.kind = 'platform' and (h = d.domain or h like '%.' || d.domain)
   order by char_length(d.domain) desc limit 1;
  if v_platform is not null then return h; end if;
  if h ~ '\.(com|co|org|net|gouv|asso|nom|ac|gov|edu)\.[a-z]{2}$' then
    return substring(h from '([^.]+\.[^.]+\.[^.]+)$');
  end if;
  return coalesce(substring(h from '([^.]+\.[^.]+)$'), h);
end $$;

/**
 * Cleans what the seller typed into an https address, or refuses it:
 * INVALID_LINK, LINK_TOO_LONG, LINK_SHORTENER, LINK_BLOCKED.
 */
create function private.normalize_link(p_input text) returns text
language plpgsql stable set search_path = '' as $$
declare
  v text := btrim(coalesce(p_input, ''));
  v_auth text;
  v_host text;
  v_rest text;
begin
  if v = '' then return null; end if;
  if v ~ '\s' then raise exception 'INVALID_LINK'; end if;
  if v !~* '^[a-z][a-z0-9+.-]*://' then v := 'https://' || v; end if;
  if v ~* '^http://' then v := 'https://' || substring(v from 8); end if;     -- upgraded; the check confirms https works
  if v !~* '^https://' then raise exception 'INVALID_LINK'; end if;
  v := regexp_replace(v, '#.*$', '');                                        -- the fragment never reaches the server
  v_auth := substring(v from '^https://([^/?]*)');
  v_rest := substring(v from '^https://[^/?]*(.*)$');
  if v_auth is null or v_auth = '' or position('@' in v_auth) > 0 then raise exception 'INVALID_LINK'; end if;   -- no login inside the address
  v_host := lower(regexp_replace(v_auth, ':443$', ''));
  v_host := regexp_replace(v_host, '\.$', '');
  -- letters, digits and hyphens only: no IP address, no port, no non-latin look-alike characters
  if v_host !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$' or v_host ~ '^[0-9.]+$' then
    raise exception 'INVALID_LINK';
  end if;
  if v_host in ('localhost') or v_host ~ '\.(local|localhost|internal|lan|home|test|example|invalid|onion)$' then raise exception 'INVALID_LINK'; end if;
  v := 'https://' || v_host || case when coalesce(v_rest, '') = '' then '/' when v_rest like '?%' then '/' || v_rest else v_rest end;
  if char_length(v) > 300 then raise exception 'LINK_TOO_LONG'; end if;
  case private.link_rule(v_host)
    when 'shortener' then raise exception 'LINK_SHORTENER';
    when 'blocked' then raise exception 'LINK_BLOCKED';
    else null;
  end case;
  return v;
end $$;

create function private.link_host(p_url text) returns text
language sql immutable set search_path = '' as $$
  select lower(substring(p_url from '^https?://([^/?#:]+)'))
$$;

-- ---------------------------------------------------------------------------
-- The link of a shop. Shown to everyone only when it is 'ok' and the shop is active;
-- the owner sees their own whatever its state.
-- ---------------------------------------------------------------------------
create table public.shop_links (
  shop_id        uuid primary key references public.shops(id) on delete cascade,
  url            text not null,
  host           text not null,
  status         public.link_status not null default 'pending',
  reason         text,                 -- why it is under review, broken or blocked (codes, see the app)
  final_url      text,                 -- where the last check landed after redirects
  final_host     text,
  approved_site  text,                 -- landing site accepted by a moderator when it differs from the link
  page_title     text,
  http_status    smallint,
  domain_created date,                 -- registration date of the domain (public RDAP data)
  fails          smallint not null default 0,
  clicks         integer not null default 0,
  checked_at     timestamptz,
  next_check_at  timestamptz default now(),
  decided_by     uuid references public.profiles(id) on delete set null,
  decided_at     timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint shop_links_url check (url ~ '^https://' and char_length(url) <= 300),
  constraint shop_links_reason check (reason is null or char_length(reason) <= 300),
  constraint shop_links_title check (page_title is null or char_length(page_title) <= 200)
);
create index shop_links_due on public.shop_links (next_check_at) where next_check_at is not null;
create index shop_links_review on public.shop_links (status) where status = 'review';

alter table public.shop_links enable row level security;
grant select on public.shop_links to authenticated;
create policy shop_links_select on public.shop_links for select to authenticated
  using (
    exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid()))
    or (status = 'ok' and exists (select 1 from public.shops s where s.id = shop_id and s.status = 'active' and s.deleted_at is null))
  );

-- one visit per person and per day is counted; one report per person and per link
create table public.shop_link_clicks (
  shop_id    uuid not null references public.shops(id) on delete cascade,
  viewer_id  uuid not null references public.profiles(id) on delete cascade,
  day        date not null default (now() at time zone 'Europe/Paris')::date,
  primary key (shop_id, viewer_id, day)
);
alter table public.shop_link_clicks enable row level security;

create table public.shop_link_reports (
  shop_id     uuid not null references public.shops(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  url         text not null,           -- the link that was reported (a new link starts clean)
  details     text,
  created_at  timestamptz not null default now(),
  primary key (shop_id, reporter_id, url),
  constraint shop_link_reports_details check (details is null or char_length(details) <= 300)
);
alter table public.shop_link_reports enable row level security;
create index shop_link_reports_shop on public.shop_link_reports (shop_id, url);

/** Notifies the seller of a change of state of their link. */
create function private.notify_link(p_shop_id uuid, p_kind public.notification_kind, p_title text, p_body text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, data)
  select s.owner_id, p_kind, p_title, p_body, jsonb_build_object('shop_link', s.id)
    from public.shops s where s.id = p_shop_id
$$;

-- ---------------------------------------------------------------------------
-- Seller: set, change or remove the link. A new address is hidden until it has been checked.
-- ---------------------------------------------------------------------------
create function public.set_shop_link(p_url text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_shop uuid;
  v_url text;
  v_changes integer;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select s.id into v_shop from public.shops s where s.owner_id = v_uid and s.deleted_at is null;
  if v_shop is null then raise exception 'NO_SHOP'; end if;
  v_url := private.normalize_link(p_url);

  if v_url is null then
    delete from public.shop_links where shop_id = v_shop;
    return null;
  end if;
  if exists (select 1 from public.shop_links l where l.shop_id = v_shop and l.url = v_url) then
    return (select jsonb_build_object('url', l.url, 'status', l.status) from public.shop_links l where l.shop_id = v_shop);
  end if;
  -- a link blocked by the moderation cannot be swapped back and forth to escape it
  if exists (select 1 from public.shop_links l where l.shop_id = v_shop and l.status = 'blocked' and l.decided_at > now() - interval '24 hours') then
    raise exception 'LINK_LOCKED';
  end if;
  -- a few changes per day are enough for a seller and keep the checker quiet
  select count(*) into v_changes from private.job_queue q
   where q.kind = 'shop_link_set' and q.payload->>'shop_id' = v_shop::text and q.created_at > now() - interval '24 hours';
  if v_changes >= 10 then raise exception 'TOO_MANY_LINK_CHANGES'; end if;
  insert into private.job_queue (kind, payload, done_at) values ('shop_link_set', jsonb_build_object('shop_id', v_shop), now());

  insert into public.shop_links as l (shop_id, url, host, status, next_check_at)
  values (v_shop, v_url, private.link_host(v_url), 'pending', now())
  on conflict (shop_id) do update
     set url = excluded.url, host = excluded.host, status = 'pending', reason = null, final_url = null, final_host = null,
         approved_site = null, page_title = null, http_status = null, domain_created = null, fails = 0, clicks = 0,
         checked_at = null, next_check_at = now(), decided_by = null, decided_at = null, updated_at = now();
  return jsonb_build_object('url', v_url, 'status', 'pending');
end $$;

-- ---------------------------------------------------------------------------
-- Customer: get the address to open (counted), or report it.
-- ---------------------------------------------------------------------------
create function public.open_shop_link(p_shop_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_url text;
  v_owner uuid;
  v_new integer;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select l.url, s.owner_id into v_url, v_owner
    from public.shop_links l join public.shops s on s.id = l.shop_id
   where l.shop_id = p_shop_id and l.status = 'ok' and s.status = 'active' and s.deleted_at is null;
  if v_url is null then raise exception 'LINK_UNAVAILABLE'; end if;
  if v_owner <> v_uid then
    insert into public.shop_link_clicks (shop_id, viewer_id) values (p_shop_id, v_uid) on conflict do nothing;
    get diagnostics v_new = row_count;
    if v_new > 0 then update public.shop_links set clicks = clicks + 1 where shop_id = p_shop_id; end if;
  end if;
  return v_url;
end $$;

/**
 * A report sends the link to the moderators of the shop's zone. It stays visible after one report;
 * from the third person it is hidden until a moderator decides.
 */
create function public.report_shop_link(p_shop_id uuid, p_details text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  l public.shop_links;
  v_count integer;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into l from public.shop_links where shop_id = p_shop_id for update;
  if not found or l.status not in ('ok', 'review') then raise exception 'LINK_UNAVAILABLE'; end if;
  if exists (select 1 from public.shops s where s.id = p_shop_id and s.owner_id = v_uid) then raise exception 'CANNOT_REPORT_SELF'; end if;
  insert into public.shop_link_reports (shop_id, reporter_id, url, details)
  values (p_shop_id, v_uid, l.url, nullif(left(btrim(coalesce(p_details, '')), 300), ''))
  on conflict do nothing;
  select count(*) into v_count from public.shop_link_reports r where r.shop_id = p_shop_id and r.url = l.url;
  if v_count >= 3 and l.status = 'ok' then
    update public.shop_links set status = 'review', reason = 'reports', updated_at = now() where shop_id = p_shop_id;
    perform private.notify_link(p_shop_id, 'moderation', 'Lien de ta boutique en vérification',
      'Plusieurs personnes ont signalé le lien de ta boutique. Il est masqué le temps qu’un modérateur le regarde.');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Checker (edge function `link-check`, service role only).
-- ---------------------------------------------------------------------------
/** Links to open now: new ones first, then the daily checks. */
create function public.link_checks_due(p_limit integer default 10)
returns table (shop_id uuid, url text, host text, site text, needs_age boolean)
language sql security definer set search_path = '' as $$
  with due as (
    select l.shop_id from public.shop_links l
     where l.next_check_at <= now() and l.status <> 'blocked'
     order by (l.status = 'pending') desc, l.next_check_at
     limit least(greatest(coalesce(p_limit, 10), 1), 50)
     for update skip locked
  ), pushed as (
    -- a link is handed out once; if the checker dies, it comes back in 10 minutes
    update public.shop_links l set next_check_at = now() + interval '10 minutes'
      from due where l.shop_id = due.shop_id
    returning l.shop_id, l.url, l.host, l.domain_created
  )
  select p.shop_id, p.url, p.host, private.link_site(p.host),
         p.domain_created is null and coalesce(private.link_rule(p.host), '') <> 'platform'
    from pushed p
$$;

/**
 * Result of one check. p jsonb: { reached, http_status, final_url, title, domain_created, threat, error }.
 * Decides the new state and tells the seller when it changes.
 */
create function public.link_record_check(p_shop_id uuid, p_url text, p jsonb) returns public.link_status
language plpgsql security definer set search_path = '' as $$
declare
  l public.shop_links;
  v_reached boolean := coalesce((p->>'reached')::boolean, false);
  v_final_url text := nullif(left(p->>'final_url', 300), '');
  v_final_host text;
  v_created date;
  v_threat text := nullif(left(p->>'threat', 80), '');
  v_status public.link_status;
  v_reason text;
  v_fails smallint;
  v_rule text;
begin
  select * into l from public.shop_links where shop_id = p_shop_id for update;
  if not found or l.url <> p_url or l.status = 'blocked' then return null; end if;   -- changed or removed meanwhile
  v_final_host := coalesce(private.link_host(v_final_url), l.host);
  begin
    v_created := coalesce((p->>'domain_created')::date, l.domain_created);
  exception when others then v_created := l.domain_created;
  end;
  v_rule := coalesce(private.link_rule(v_final_host), '');

  if v_threat is not null then
    v_status := 'blocked'; v_reason := 'threat:' || v_threat;
  elsif v_rule = 'blocked' then
    v_status := 'blocked'; v_reason := 'blocked_host:' || v_final_host;
  elsif not v_reached then
    v_fails := l.fails + 1;
    -- a new link that does not answer is reported at once; a known one after three days in a row
    v_status := case when l.status in ('pending', 'broken') or v_fails >= 3 then 'broken'
                     else l.status end;
    v_reason := case when v_status = 'broken' then coalesce(nullif(left(p->>'error', 80), ''), 'unreachable') else l.reason end;
  elsif l.status = 'review' then
    v_status := 'review'; v_reason := l.reason;                                          -- a moderator decides
  elsif v_final_url is not null and v_final_url !~ '^https://' then
    v_status := 'review'; v_reason := 'not_https';
  elsif v_rule = 'shortener' then
    v_status := 'review'; v_reason := 'shortener';
  elsif private.link_site(v_final_host) <> private.link_site(l.host)
        and private.link_site(v_final_host) is distinct from l.approved_site then
    v_status := 'review'; v_reason := 'redirect:' || v_final_host;
  elsif l.host like 'xn--%' or l.host like '%.xn--%' or v_final_host like '%xn--%' then
    v_status := case when l.approved_site is not null then 'ok' else 'review' end;
    v_reason := case when l.approved_site is not null then null else 'idn' end;
  elsif v_created is not null and v_created > current_date - 30 and l.approved_site is null then
    v_status := 'review'; v_reason := 'young_domain';
  else
    v_status := 'ok'; v_reason := null;
  end if;

  update public.shop_links set
    status = v_status,
    reason = v_reason,
    final_url = coalesce(v_final_url, final_url),
    final_host = case when v_reached then v_final_host else final_host end,
    page_title = coalesce(nullif(left(btrim(p->>'title'), 200), ''), case when v_reached then null else page_title end),
    http_status = nullif(p->>'http_status', '')::smallint,
    domain_created = v_created,
    fails = case when v_reached then 0 else least(fails + 1, 100) end,
    checked_at = now(),
    next_check_at = case
      when v_status = 'blocked' then null
      when v_status = 'broken' then now() + interval '6 hours'
      else now() + interval '23 hours' + (random() * interval '2 hours') end,
    updated_at = now()
  where shop_id = p_shop_id;

  if v_status = 'blocked' and v_rule <> 'blocked' and coalesce(private.link_rule(v_final_host), '') <> 'platform' then
    -- a dangerous site is refused for every shop
    insert into public.link_domains (domain, kind, note) values (private.link_bare_host(v_final_host), 'blocked', left(v_reason, 200))
    on conflict (domain) do nothing;
  end if;

  if v_status is distinct from l.status then
    if v_status = 'ok' then
      perform private.notify_link(p_shop_id, 'system', 'Lien de ta boutique vérifié', 'Ton site est maintenant visible sur ta page boutique.');
    elsif v_status = 'broken' then
      perform private.notify_link(p_shop_id, 'system', 'Ton site ne répond pas',
        'Le lien de ta boutique est masqué tant que le site ne répond pas. On réessaie toutes les 6 heures.');
    elsif v_status = 'review' then
      perform private.notify_link(p_shop_id, 'moderation', 'Lien de ta boutique en vérification',
        'Un modérateur va regarder le lien de ta boutique. Il est masqué en attendant.');
    elsif v_status = 'blocked' then
      perform private.notify_link(p_shop_id, 'moderation', 'Lien de ta boutique refusé',
        'Ce site a été signalé comme dangereux. Le lien n’est pas affiché.');
    end if;
  end if;
  return v_status;
end $$;

-- ---------------------------------------------------------------------------
-- Moderators: links waiting for a decision (under review, or reported while still visible).
-- ---------------------------------------------------------------------------
create function public.moderation_link_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_staff_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at), '[]'::jsonb)
      from (
        select l.shop_id, l.url, l.host, l.status, l.reason, l.final_url, l.final_host, l.page_title, l.http_status,
               l.domain_created, l.checked_at, l.updated_at,
               (select count(*) from public.shop_link_reports r where r.shop_id = l.shop_id and r.url = l.url)::integer as reports,
               (select jsonb_agg(r.details order by r.created_at desc) from public.shop_link_reports r
                 where r.shop_id = l.shop_id and r.url = l.url and r.details is not null) as report_details,
               c.name as city,
               jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug::text, 'avatar_url', s.avatar_url) as shop
          from public.shop_links l
          join public.shops s on s.id = l.shop_id
          join public.cities c on c.id = s.city_id
         where s.owner_id <> v_uid and s.deleted_at is null
           and (l.status = 'review'
                or (l.status = 'ok' and exists (select 1 from public.shop_link_reports r where r.shop_id = l.shop_id and r.url = l.url)))
           and private.mod_scope_ok(v_uid, c.department, s.city_id)
         order by l.updated_at
         limit 100
      ) x
  );
end $$;

/**
 * Approve: the link is shown, and its current landing site is accepted (later checks stay quiet unless it
 * moves again). Block: hidden, the seller is told why; the host is refused for every shop unless it belongs
 * to a platform (then only this link is blocked).
 */
create function public.review_shop_link(p_shop_id uuid, p_approve boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  l public.shop_links;
  v_department text;
  v_city integer;
  v_owner uuid;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_host text;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into l from public.shop_links where shop_id = p_shop_id for update;
  if not found then raise exception 'LINK_UNAVAILABLE'; end if;
  select c.department, s.city_id, s.owner_id into v_department, v_city, v_owner
    from public.shops s join public.cities c on c.id = s.city_id where s.id = p_shop_id;
  if not private.mod_scope_ok(v_uid, v_department, v_city) then raise exception 'NOT_ALLOWED'; end if;
  if v_owner = v_uid then raise exception 'NOT_ALLOWED'; end if;

  if p_approve then
    update public.shop_links set status = 'ok', reason = null,
           approved_site = private.link_site(coalesce(final_host, host)),
           decided_by = v_uid, decided_at = now(), updated_at = now(),
           next_check_at = coalesce(next_check_at, now() + interval '1 day')
     where shop_id = p_shop_id;
    delete from public.shop_link_reports where shop_id = p_shop_id and url = l.url;
    if l.status <> 'ok' then
      perform private.notify_link(p_shop_id, 'moderation', 'Lien de ta boutique validé', 'Ton site est maintenant visible sur ta page boutique.');
    end if;
  else
    if v_reason is null or char_length(v_reason) < 5 then raise exception 'REASON_REQUIRED'; end if;
    update public.shop_links set status = 'blocked', reason = 'moderator:' || left(v_reason, 280),
           decided_by = v_uid, decided_at = now(), updated_at = now(), next_check_at = null
     where shop_id = p_shop_id;
    foreach v_host in array array[l.host, l.final_host] loop
      if v_host is not null and coalesce(private.link_rule(v_host), '') not in ('platform', 'blocked') then
        insert into public.link_domains (domain, kind, note, created_by)
        values (private.link_bare_host(v_host), 'blocked', left(v_reason, 200), v_uid)
        on conflict (domain) do nothing;
      end if;
    end loop;
    perform private.notify_link(p_shop_id, 'moderation', 'Lien de ta boutique refusé', v_reason);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Scheduler: every minute, if a link is due, wake the edge function. Its address and the shared
-- secret live in Supabase Vault (`bizz_link_check_url`, `bizz_link_check_secret`); nothing happens
-- without them (local tests, or before the set-up described in the README).
-- ---------------------------------------------------------------------------
create function private.kick_link_check() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then return false; end if;
  if not exists (select 1 from public.shop_links where next_check_at <= now() and status <> 'blocked') then return false; end if;
  execute $q$select max(decrypted_secret) filter (where name = 'bizz_link_check_url'),
                    max(decrypted_secret) filter (where name = 'bizz_link_check_secret')
               from vault.decrypted_secrets
              where name in ('bizz_link_check_url', 'bizz_link_check_secret')$q$
    into v_url, v_secret;
  if v_url is null or v_secret is null then return false; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 60000)'
    using v_url, '{}'::jsonb, jsonb_build_object('Content-Type', 'application/json', 'x-bizz-secret', v_secret);
  return true;
exception when others then
  return false;
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-link-check', '* * * * *', 'select private.kick_link_check()');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Grants + footer
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function public.link_checks_due(integer) from authenticated;
revoke execute on function public.link_record_check(uuid, text, jsonb) from authenticated;
revoke execute on function private.link_bare_host(text), private.link_rule(text), private.link_site(text), private.normalize_link(text),
                           private.link_host(text), private.notify_link(uuid, public.notification_kind, text, text), private.kick_link_check()
  from authenticated;
grant execute on function public.link_checks_due(integer) to service_role;
grant execute on function public.link_record_check(uuid, text, jsonb) to service_role;
grant execute on function public.set_shop_link(text) to authenticated;
grant execute on function public.open_shop_link(uuid) to authenticated;
grant execute on function public.report_shop_link(uuid, text) to authenticated;
grant execute on function public.moderation_link_queue() to authenticated;
grant execute on function public.review_shop_link(uuid, boolean, text) to authenticated;
