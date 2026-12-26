-- 0016_messaging_notifications.sql — Step 6: messaging, notifications, push, scheduled jobs.
--
-- One conversation per (shop, client). A message can point to a post (the "C'est dispo ?" request).
-- Clients never write to these tables directly: start_conversation / send_message / mark_conversation_read
-- do the checks (blocking, rate limits, ownership) and a trigger keeps previews, unread counters and
-- notifications in sync. Push notifications leave from the database through pg_net (Expo push API).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.conversations (
  id                   uuid primary key default gen_random_uuid(),
  shop_id              uuid not null references public.shops(id) on delete cascade,
  client_id            uuid not null references public.profiles(id) on delete cascade,
  seller_id            uuid not null references public.profiles(id) on delete cascade,   -- = shops.owner_id, copied for RLS
  last_post_id         uuid references public.posts(id) on delete set null,              -- last post talked about
  last_message_at      timestamptz,
  last_message_preview text,
  last_message_kind    public.message_kind,
  last_sender_id       uuid,
  client_unread        integer not null default 0,
  seller_unread        integer not null default 0,
  is_request_pending   boolean not null default false,   -- the client wrote last: "demande à traiter" for the seller
  created_at           timestamptz not null default now(),
  constraint conversations_one_per_pair unique (shop_id, client_id),
  constraint conversations_not_self check (client_id <> seller_id)
);
create index conversations_client  on public.conversations (client_id, last_message_at desc nulls last);
create index conversations_seller  on public.conversations (seller_id, last_message_at desc nulls last);
create index conversations_pending on public.conversations (seller_id) where is_request_pending;
create index conversations_last_post on public.conversations (last_post_id) where last_post_id is not null;

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade,
  kind            public.message_kind not null default 'text',
  body            text,
  media_path      text,                                                     -- message-media/<conversation>/<sender>/<file>
  post_id         uuid references public.posts(id) on delete set null,      -- post the message is about
  read_at         timestamptz,
  visibility      public.visibility not null default 'visible',
  created_at      timestamptz not null default clock_timestamp(),   -- real time, so two messages of one transaction keep their order
  constraint messages_body_len    check (body is null or char_length(body) between 1 and 2000),
  constraint messages_has_content check (body is not null or media_path is not null)
);
create index messages_conv   on public.messages (conversation_id, created_at desc);
create index messages_sender on public.messages (sender_id);
create index messages_post   on public.messages (post_id) where post_id is not null;

alter table public.reports
  add constraint reports_message_id_fkey foreign key (message_id) references public.messages(id) on delete cascade;
create index reports_message on public.reports (message_id) where message_id is not null;

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       public.notification_kind not null,
  title      text not null,
  body       text,
  data       jsonb not null default '{}',   -- {conversation_id, post_id, shop_slug, alert_id}
  read_at    timestamptz,
  pushed_at  timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);

alter table public.conversations enable row level security;
alter table public.messages      enable row level security;
alter table public.notifications enable row level security;

-- Read-only for the app, except notifications.read_at. Writes go through the functions below.
grant select on public.conversations, public.messages, public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;

-- Used by RLS and by the storage policies. Definer: reads conversations without recursing into their RLS.
create or replace function private.is_conversation_participant(p_conversation_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations c
                  where c.id = p_conversation_id and (select auth.uid()) in (c.client_id, c.seller_id))
$$;

create policy conversations_select on public.conversations for select to authenticated
  using ((select auth.uid()) in (client_id, seller_id));
create policy messages_select on public.messages for select to authenticated
  using ((visibility = 'visible' or sender_id = (select auth.uid())) and (select private.is_conversation_participant(conversation_id)));
create policy notifications_select on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Push: the database calls the Expo push API through pg_net (asynchronous, never blocks the insert).
-- No-op where pg_net is missing (local tests) or the user has no device registered.
-- ---------------------------------------------------------------------------
create or replace function private.send_push(p_user_id uuid, p_title text, p_body text, p_data jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_messages jsonb;
begin
  if to_regproc('net.http_post') is null then return 0; end if;
  select jsonb_agg(jsonb_build_object('to', d.expo_token, 'title', p_title, 'body', coalesce(p_body, ''), 'data', p_data,
                                      'sound', 'default', 'channelId', 'default', 'priority', 'high'))
    into v_messages
    from public.device_tokens d where d.user_id = p_user_id;
  if v_messages is null then return 0; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', v_messages, '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
  return jsonb_array_length(v_messages);
exception when others then
  return 0;   -- a push that fails must never break a message or a publication
end $$;

create or replace function private.notifications_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.send_push(new.user_id, new.title, new.body, new.data || jsonb_build_object('kind', new.kind, 'notification_id', new.id)) > 0 then
    update public.notifications set pushed_at = now() where id = new.id;
  end if;
  return null;
end $$;
create trigger notifications_push after insert on public.notifications
  for each row execute function private.notifications_after_insert();

-- ---------------------------------------------------------------------------
-- Messages
-- ---------------------------------------------------------------------------
create or replace function private.messages_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations;
  v_from_client boolean;
  v_recipient uuid;
  v_title text;
  v_preview text := case when new.kind = 'image' and new.body is null then null else left(new.body, 140) end;
begin
  select * into c from public.conversations where id = new.conversation_id for update;
  v_from_client := new.sender_id = c.client_id;
  v_recipient := case when v_from_client then c.seller_id else c.client_id end;

  update public.conversations set
    last_message_at = new.created_at,
    last_message_preview = v_preview,
    last_message_kind = new.kind,
    last_sender_id = new.sender_id,
    last_post_id = coalesce(new.post_id, last_post_id),
    client_unread = case when v_from_client then client_unread else client_unread + 1 end,
    seller_unread = case when v_from_client then seller_unread + 1 else seller_unread end,
    is_request_pending = v_from_client
  where id = c.id;

  -- The seller writes as the shop, the client under their own name.
  if v_from_client then
    select coalesce(nullif(p.display_name, ''), p.username::text, 'Bizz') into v_title from public.profiles p where p.id = c.client_id;
  else
    select s.name into v_title from public.shops s where s.id = c.shop_id;
  end if;
  insert into public.notifications (user_id, kind, title, body, data)
  values (v_recipient,
          case when new.kind = 'availability_request' then 'availability_request'::public.notification_kind else 'message'::public.notification_kind end,
          coalesce(v_title, 'Bizz'),
          coalesce(v_preview, 'Photo'),
          jsonb_strip_nulls(jsonb_build_object('conversation_id', c.id, 'post_id', new.post_id, 'as', case when v_from_client then 'seller' else 'client' end)));
  return null;
end $$;
create trigger messages_sync after insert on public.messages
  for each row execute function private.messages_after_insert();

/** Opens (or returns) my conversation with a shop. Optionally sends the first message. */
create or replace function public.start_conversation(
  p_shop_id uuid, p_post_id uuid default null, p_kind public.message_kind default 'text', p_body text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_id uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid and p.username is not null and p.deleted_at is null) then
    raise exception 'PROFILE_INCOMPLETE';
  end if;
  select s.owner_id into v_owner from public.shops s where s.id = p_shop_id and s.deleted_at is null and s.status = 'active';
  if v_owner is null then raise exception 'SHOP_NOT_FOUND'; end if;
  if v_owner = v_uid then raise exception 'CANNOT_MESSAGE_SELF'; end if;
  if private.is_blocked_between(v_uid, v_owner) then raise exception 'BLOCKED'; end if;
  if p_post_id is not null and not exists (select 1 from public.posts p where p.id = p_post_id and p.shop_id = p_shop_id and p.deleted_at is null and p.visibility = 'visible') then
    raise exception 'POST_NOT_FOUND';
  end if;
  if p_kind not in ('text', 'availability_request') then raise exception 'INVALID_KIND'; end if;
  if p_kind = 'availability_request' and (p_post_id is null or v_body is null) then raise exception 'INVALID_REQUEST'; end if;

  select c.id into v_id from public.conversations c where c.shop_id = p_shop_id and c.client_id = v_uid;
  if v_id is null then
    if (select count(*) from public.conversations c where c.client_id = v_uid and c.created_at > now() - interval '1 day') >= 40 then
      raise exception 'TOO_MANY_CONVERSATIONS';
    end if;
    insert into public.conversations (shop_id, client_id, seller_id, last_post_id) values (p_shop_id, v_uid, v_owner, p_post_id)
    on conflict on constraint conversations_one_per_pair do update set last_post_id = coalesce(excluded.last_post_id, public.conversations.last_post_id)
    returning id into v_id;
  end if;

  if v_body is not null then
    -- "C'est dispo ?" tapped twice on the same post: one request a day is enough.
    if p_kind = 'availability_request' and exists (
         select 1 from public.messages m
          where m.conversation_id = v_id and m.sender_id = v_uid and m.kind = 'availability_request'
            and m.post_id = p_post_id and m.created_at > now() - interval '1 day') then
      return v_id;
    end if;
    insert into public.messages (conversation_id, sender_id, kind, body, post_id) values (v_id, v_uid, p_kind, left(v_body, 2000), p_post_id);
  end if;
  return v_id;
end $$;

/** Sends a text and/or a photo in one of my conversations. Returns the message. */
create or replace function public.send_message(p_conversation_id uuid, p_body text default null, p_media_path text default null)
returns public.messages
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c public.conversations;
  v_other uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_media text := nullif(btrim(coalesce(p_media_path, '')), '');
  m public.messages;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into c from public.conversations where id = p_conversation_id;
  if c.id is null or v_uid not in (c.client_id, c.seller_id) then raise exception 'CONVERSATION_NOT_FOUND'; end if;
  v_other := case when v_uid = c.client_id then c.seller_id else c.client_id end;
  if private.is_blocked_between(v_uid, v_other) then raise exception 'BLOCKED'; end if;
  if not exists (select 1 from public.profiles p where p.id = v_other and p.deleted_at is null) then raise exception 'RECIPIENT_GONE'; end if;
  if v_body is null and v_media is null then raise exception 'EMPTY_MESSAGE'; end if;
  if char_length(coalesce(v_body, '')) > 2000 then raise exception 'MESSAGE_TOO_LONG'; end if;
  if v_media is not null and v_media not like (p_conversation_id::text || '/' || v_uid::text || '/%') then raise exception 'INVALID_MEDIA_PATH'; end if;
  if (select count(*) from public.messages x where x.sender_id = v_uid and x.created_at > now() - interval '1 minute') >= 30 then
    raise exception 'TOO_MANY_MESSAGES';
  end if;
  insert into public.messages (conversation_id, sender_id, kind, body, media_path)
  values (p_conversation_id, v_uid, case when v_media is not null then 'image'::public.message_kind else 'text'::public.message_kind end, v_body, v_media)
  returning * into m;
  return m;
end $$;

/** I opened the conversation: the other side's messages are read, my counter goes back to zero. */
create or replace function public.mark_conversation_read(p_conversation_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); c public.conversations;
begin
  select * into c from public.conversations where id = p_conversation_id;
  if c.id is null or v_uid is null or v_uid not in (c.client_id, c.seller_id) then return; end if;
  update public.messages set read_at = now() where conversation_id = c.id and sender_id <> v_uid and read_at is null;
  update public.conversations set
    client_unread = case when v_uid = c.client_id then 0 else client_unread end,
    seller_unread = case when v_uid = c.seller_id then 0 else seller_unread end
  where id = c.id;
  update public.notifications set read_at = now()
   where user_id = v_uid and read_at is null and data->>'conversation_id' = c.id::text;
end $$;

/** My conversations as a client or as a seller (one row when p_id is given). Runs with the caller's rights. */
create or replace function public.my_conversations(p_as text, p_id uuid default null)
returns table (
  id uuid, shop_id uuid, shop_slug text, shop_name text, shop_avatar_url text, shop_owner_id uuid,
  client_id uuid, client_name text, client_username text, client_avatar_url text,
  last_message_at timestamptz, last_message_preview text, last_message_kind public.message_kind, last_sender_id uuid,
  unread integer, is_request_pending boolean, last_post_id uuid, last_post_title text
)
language sql stable set search_path = '' as $$
  select c.id, c.shop_id, s.slug::text, s.name, s.avatar_url, c.seller_id,
         c.client_id, nullif(p.display_name, ''), p.username::text, p.avatar_url,
         c.last_message_at, c.last_message_preview, c.last_message_kind, c.last_sender_id,
         case when p_as = 'seller' then c.seller_unread else c.client_unread end,
         c.is_request_pending, c.last_post_id, po.title
    from public.conversations c
    left join public.shops s on s.id = c.shop_id
    left join public.profiles p on p.id = c.client_id
    left join public.posts po on po.id = c.last_post_id
   where ((p_as = 'seller' and c.seller_id = (select auth.uid())) or (p_as = 'client' and c.client_id = (select auth.uid())))
     and (p_id is null or c.id = p_id)
     and (p_id is not null or c.last_message_at is not null)
   order by c.last_message_at desc nulls last
   limit 100
$$;

/** Unread messages on each side, for the tab badges. */
create or replace function public.unread_counts() returns table (as_client integer, as_seller integer)
language sql stable set search_path = '' as $$
  select coalesce(sum(c.client_unread) filter (where c.client_id = (select auth.uid())), 0)::integer,
         coalesce(sum(c.seller_unread) filter (where c.seller_id = (select auth.uid())), 0)::integer
    from public.conversations c
$$;

/** Registers this phone for push. A token follows whoever is signed in on the device. */
create or replace function public.register_device_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[^\]]{10,}\]$' then raise exception 'INVALID_TOKEN'; end if;
  if p_platform not in ('ios', 'android') then raise exception 'INVALID_PLATFORM'; end if;
  insert into public.device_tokens (user_id, expo_token, platform) values (v_uid, p_token, p_platform)
  on conflict (expo_token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
end $$;

-- ---------------------------------------------------------------------------
-- Reports: a message can now be reported by the person who received it.
-- ---------------------------------------------------------------------------
create or replace function public.report_target(
  p_target_type public.report_target, p_target_id uuid, p_reason public.report_reason, p_details text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_post uuid; v_shop uuid; v_owner uuid; v_department text; v_city integer; v_message uuid;
  v_id uuid;
  v_threshold int := coalesce((private.setting('moderation.auto_hide_threshold'))::int, 5);
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if (select count(*) from public.reports r where r.reporter_id = v_uid and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'TOO_MANY_REPORTS';
  end if;

  if p_target_type = 'post' then
    select p.id, p.shop_id, p.author_id, c.department, p.city_id into v_post, v_shop, v_owner, v_department, v_city
      from public.posts p join public.cities c on c.id = p.city_id
     where p.id = p_target_id and p.deleted_at is null;
  elsif p_target_type = 'shop' then
    select s.id, s.owner_id, c.department, s.city_id into v_shop, v_owner, v_department, v_city
      from public.shops s join public.cities c on c.id = s.city_id
     where s.id = p_target_id and s.deleted_at is null;
  elsif p_target_type = 'message' then
    -- only a participant can report, and the zone is the one of the shop in the conversation
    select m.id, cv.shop_id, m.sender_id, c.department, s.city_id into v_message, v_shop, v_owner, v_department, v_city
      from public.messages m
      join public.conversations cv on cv.id = m.conversation_id
      join public.shops s on s.id = cv.shop_id
      join public.cities c on c.id = s.city_id
     where m.id = p_target_id and v_uid in (cv.client_id, cv.seller_id);
  else
    raise exception 'UNSUPPORTED_TARGET';   -- reviews: step 12
  end if;
  if v_shop is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if v_owner = v_uid then raise exception 'CANNOT_REPORT_OWN'; end if;

  insert into public.reports (reporter_id, target_type, post_id, shop_id, message_id, reason, details, department, city_id)
  values (v_uid, p_target_type, v_post, v_shop, v_message, p_reason, nullif(left(btrim(coalesce(p_details, '')), 500), ''), v_department, v_city)
  on conflict on constraint reports_one_per_target do nothing
  returning id into v_id;
  if v_id is null then   -- already reported by this user: same answer, no duplicate
    select r.id into v_id from public.reports r
     where r.reporter_id = v_uid and r.target_type = p_target_type and r.shop_id = v_shop
       and r.post_id is not distinct from v_post and r.message_id is not distinct from v_message
     limit 1;
    return v_id;
  end if;

  -- Safety net until a moderator looks at it: a post reported by N different people is hidden.
  if v_post is not null
     and (select count(distinct r.reporter_id) from public.reports r where r.post_id = v_post and r.status = 'open') >= v_threshold then
    update public.posts set visibility = 'hidden_by_moderation' where id = v_post and visibility = 'visible';
    if found then
      insert into private.job_queue (kind, payload) values ('post_auto_hidden', jsonb_build_object('post_id', v_post, 'reports', v_threshold));
    end if;
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Search alerts: a new post is queued, the queue is processed every minute.
-- ---------------------------------------------------------------------------
create or replace function private.posts_queue_alerts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.job_queue (kind, payload) values ('search_alert_match', jsonb_build_object('post_id', new.id));
  return null;
end $$;
create trigger posts_queue_alerts after insert on public.posts
  for each row execute function private.posts_queue_alerts();

/** Notifies every active alert the post matches (same matching rules as search_posts). Returns how many. */
create or replace function private.match_search_alerts(p_post_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with post as (
    select p.*, s.slug as shop_slug, s.name as shop_name,
           private.immutable_unaccent(lower(p.title || ' ' || array_to_string(p.hashtags, ' '))) as haystack
      from public.posts p join public.shops s on s.id = p.shop_id
     where p.id = p_post_id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
  ),
  hit as (
    select a.id as alert_id, a.user_id, post.id as post_id, post.title, post.shop_name, post.shop_slug, post.price_cents, post.price_mode
      from post
      join public.search_alerts a on a.is_active and a.user_id <> post.author_id
      left join public.cities ac on ac.id = a.city_id
     where not private.is_blocked_between(a.user_id, post.author_id)
       and (a.last_notified_at is null or a.last_notified_at < now() - interval '30 minutes')
       and (a.category_id is null or a.category_id = post.category_id)
       and (a.type is null or a.type = post.type)
       and (a.price_min_cents is null or post.price_cents >= a.price_min_cents)
       and (a.price_max_cents is null or post.price_cents <= a.price_max_cents)
       and (nullif(btrim(coalesce(a.query, '')), '') is null
            or post.search_vector @@ websearch_to_tsquery('french'::regconfig, private.immutable_unaccent(lower(btrim(a.query))))
            or extensions.word_similarity(private.immutable_unaccent(lower(btrim(a.query))), post.haystack) >= 0.45)
       and (a.city_id is null or a.radius_km is null
            or extensions.ST_DWithin(post.location, ac.location, a.radius_km * 1000))
  ),
  sent as (
    insert into public.notifications (user_id, kind, title, body, data)
    select h.user_id, 'search_alert', 'Nouveau pour ton alerte',
           h.title || ' · ' || case when h.price_mode = 'on_quote' or h.price_cents is null then 'sur devis'
                                    else replace(trim(to_char(h.price_cents / 100.0, 'FM999999990.00')), '.00', '') || ' €' end
             || ' · ' || h.shop_name,
           jsonb_build_object('post_id', h.post_id, 'alert_id', h.alert_id, 'shop_slug', h.shop_slug)
      from hit h
    returning (data->>'alert_id')::uuid as alert_id
  )
  update public.search_alerts a set last_notified_at = now() from sent where a.id = sent.alert_id;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

/** Runs the pending jobs this app knows how to run. Other kinds stay in the queue for later steps. */
create or replace function private.process_job_queue(p_limit integer default 100) returns integer
language plpgsql security definer set search_path = '' as $$
declare j record; v_done integer := 0;
begin
  for j in
    select q.id, q.kind, q.payload from private.job_queue q
     where q.done_at is null and q.run_after <= now() and q.attempts < 5 and q.kind in ('search_alert_match')
     order by q.id limit p_limit for update skip locked
  loop
    begin
      if j.kind = 'search_alert_match' then
        perform private.match_search_alerts((j.payload->>'post_id')::uuid);
      end if;
      update private.job_queue set done_at = now(), attempts = attempts + 1, last_error = null where id = j.id;
      v_done := v_done + 1;
    exception when others then
      update private.job_queue set attempts = attempts + 1, last_error = left(sqlerrm, 500), run_after = now() + interval '5 minutes' where id = j.id;
    end;
  end loop;
  return v_done;
end $$;

/** Hourly: a post past its date becomes "expired" (the app already treats it as such in between). */
create or replace function private.expire_posts() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  update public.posts set status = 'expired' where status in ('available', 'reserved') and expires_at <= now() and deleted_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

/** Daily housekeeping: old read notifications, finished jobs, tokens of phones not seen for a long time. */
create or replace function private.purge_old_rows() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications where (read_at is not null and read_at < now() - interval '90 days') or created_at < now() - interval '180 days';
  delete from private.job_queue where done_at is not null and done_at < now() - interval '7 days';
  delete from public.device_tokens where last_seen_at < now() - interval '120 days';
end $$;

-- ---------------------------------------------------------------------------
-- Storage: photos sent in messages. Private bucket, read through signed URLs, by participants only.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('message-media', 'message-media', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Path = <conversation id>/<sender id>/<file>. Compared as text: no cast that could fail on another bucket's paths.
create policy message_media_select on storage.objects for select to authenticated
  using (bucket_id = 'message-media'
         and exists (select 1 from public.conversations c
                      where c.id::text = (storage.foldername(name))[1] and (select auth.uid()) in (c.client_id, c.seller_id)));
create policy message_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'message-media'
              and (storage.foldername(name))[2] = (select auth.uid())::text
              and exists (select 1 from public.conversations c
                           where c.id::text = (storage.foldername(name))[1] and (select auth.uid()) in (c.client_id, c.seller_id)));

-- ---------------------------------------------------------------------------
-- Realtime, extensions and schedules. Each block is skipped where the feature does not exist (local tests).
-- ---------------------------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.conversations, public.notifications;
  end if;
end $$;

do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('bizz-process-jobs', '* * * * *', 'select private.process_job_queue()');
    perform cron.schedule('bizz-expire-posts', '7 * * * *', 'select private.expire_posts()');
    perform cron.schedule('bizz-purge', '23 3 * * *', 'select private.purge_old_rows()');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Functions: nothing is callable by default (see 0006), then explicit grants.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.start_conversation(uuid, uuid, public.message_kind, text) to authenticated;
grant execute on function public.send_message(uuid, text, text) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.my_conversations(text, uuid) to authenticated;
grant execute on function public.unread_counts() to authenticated;
grant execute on function public.register_device_token(text, text) to authenticated;
grant execute on function public.report_target(public.report_target, uuid, public.report_reason, text) to authenticated;
grant execute on function private.is_conversation_participant(uuid) to authenticated;
