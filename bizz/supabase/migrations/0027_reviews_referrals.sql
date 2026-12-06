-- 0027_reviews_referrals.sql — Step 12: reviews and referral.
--
-- Reviews: a rating out of 5 and an optional comment on a shop, one per person and per shop, only after
-- a real exchange (the person wrote to the shop and the shop answered). The shop's average is kept up
-- to date by a trigger. A review can be reported and hidden by a moderator like any other content.
--
-- Referral: every seller has a code. A new account gives it at sign-up (or later, before its first
-- publication). When that account's first publication goes online, both get quota.referral_bonus
-- publications.

-- ---------------------------------------------------------------------------
-- Reviews
-- ---------------------------------------------------------------------------
create table public.reviews (
  id              uuid primary key default gen_random_uuid(),
  shop_id         uuid not null references public.shops(id) on delete cascade,
  author_id       uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,   -- the exchange that allowed it
  rating          smallint not null,
  body            text,
  visibility      public.visibility not null default 'visible',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint reviews_rating_range check (rating between 1 and 5),
  constraint reviews_body_len check (body is null or char_length(body) between 1 and 500),
  constraint reviews_one_per_author unique (shop_id, author_id)
);
create index reviews_shop_recent on public.reviews (shop_id, created_at desc) where visibility = 'visible';
create index reviews_author on public.reviews (author_id);
create index reviews_conversation on public.reviews (conversation_id) where conversation_id is not null;

alter table public.reports add constraint reports_review_id_fkey foreign key (review_id) references public.reviews(id) on delete cascade;
create index reports_review on public.reports (review_id) where review_id is not null;
alter table public.moderation_actions add column review_id uuid references public.reviews(id) on delete set null;
create index moderation_actions_review on public.moderation_actions (review_id) where review_id is not null;
grant select (review_id) on public.moderation_actions to authenticated;

alter table public.reviews enable row level security;
grant select on public.reviews to authenticated;
create policy reviews_select on public.reviews for select to authenticated
  using (visibility = 'visible' or author_id = (select auth.uid()) or (select private.is_moderator()));

-- shops.rating_avg / rating_count = the visible reviews.
create or replace function private.reviews_refresh_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := coalesce(new.shop_id, old.shop_id);
begin
  update public.shops s
     set rating_count = x.n, rating_avg = x.avg
    from (select count(*)::integer as n, round(avg(r.rating)::numeric, 2) as avg from public.reviews r where r.shop_id = v_shop and r.visibility = 'visible') x
   where s.id = v_shop;
  return null;
end $$;
create trigger reviews_refresh_rating after insert or delete or update of rating, visibility on public.reviews
  for each row execute function private.reviews_refresh_rating();

/** The conversation that lets this person review this shop: they wrote, and the shop answered. Null when there is none. */
create or replace function private.review_exchange(p_shop_id uuid, p_uid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.conversations c
   where c.shop_id = p_shop_id and c.client_id = p_uid
     and exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender_id = c.client_id and m.kind <> 'system')
     and exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender_id = c.seller_id and m.kind <> 'system')
   limit 1
$$;

/** Can I review this shop, and what did I already write? reason: ok, own_shop, no_message (I never wrote), no_reply (the shop has not answered yet). */
create or replace function public.review_status(p_shop_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_reason text;
  v_mine jsonb;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select s.owner_id into v_owner from public.shops s where s.id = p_shop_id and s.deleted_at is null;
  if v_owner is null then raise exception 'SHOP_NOT_FOUND'; end if;
  select jsonb_build_object('id', r.id, 'rating', r.rating, 'body', r.body, 'created_at', r.created_at, 'visibility', r.visibility,
                            'editable', r.visibility = 'visible' and r.created_at > now() - interval '7 days')
    into v_mine from public.reviews r where r.shop_id = p_shop_id and r.author_id = v_uid;
  v_reason := case
    when v_owner = v_uid then 'own_shop'
    when private.review_exchange(p_shop_id, v_uid) is not null then 'ok'
    when exists (select 1 from public.conversations c join public.messages m on m.conversation_id = c.id and m.sender_id = c.client_id
                  where c.shop_id = p_shop_id and c.client_id = v_uid) then 'no_reply'
    else 'no_message' end;
  return jsonb_build_object('can_review', v_reason = 'ok', 'reason', v_reason, 'review', v_mine);
end $$;

/** Writes my review of a shop, or changes it during its first 7 days. */
create or replace function public.save_review(p_shop_id uuid, p_rating integer, p_body text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_shop public.shops;
  v_conversation uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_old public.reviews;
  v_id uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_shop from public.shops s where s.id = p_shop_id and s.deleted_at is null and s.status = 'active';
  if not found then raise exception 'SHOP_NOT_FOUND'; end if;
  if v_shop.owner_id = v_uid then raise exception 'CANNOT_REVIEW_OWN'; end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and p.suspended_until is not null and p.suspended_until > now()) then raise exception 'ACCOUNT_SUSPENDED'; end if;
  v_conversation := private.review_exchange(p_shop_id, v_uid);
  if v_conversation is null then raise exception 'REVIEW_NEEDS_EXCHANGE'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'INVALID_RATING'; end if;
  if char_length(coalesce(v_body, '')) > 500 then raise exception 'REVIEW_TOO_LONG'; end if;
  if private.find_banned_keyword(coalesce(v_body, ''), 'block') is not null then raise exception 'FORBIDDEN_CONTENT'; end if;

  select * into v_old from public.reviews r where r.shop_id = p_shop_id and r.author_id = v_uid for update;
  if found then
    if v_old.visibility <> 'visible' or v_old.created_at <= now() - interval '7 days' then raise exception 'REVIEW_LOCKED'; end if;
    update public.reviews set rating = p_rating, body = v_body, updated_at = now() where id = v_old.id;
    return v_old.id;
  end if;

  insert into public.reviews (shop_id, author_id, conversation_id, rating, body) values (p_shop_id, v_uid, v_conversation, p_rating, v_body) returning id into v_id;
  insert into public.notifications (user_id, kind, title, body, data)
  values (v_shop.owner_id, 'system', 'Nouvel avis : ' || p_rating || ' sur 5', coalesce(left(v_body, 140), 'Un client a noté ta boutique.'),
          jsonb_build_object('shop_slug', v_shop.slug::text, 'review', true));
  return v_id;
end $$;

create or replace function public.delete_review(p_review_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reviews where id = p_review_id and author_id = auth.uid();
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
end $$;

/** Visible reviews of a shop, newest first, with who wrote them. Reviews of people I blocked (or who blocked me) are left out. */
create or replace function public.shop_reviews(p_shop_id uuid, p_limit integer default 30, p_offset integer default 0)
returns table (id uuid, rating smallint, body text, created_at timestamptz, author_id uuid, author_name text, author_avatar text, mine boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.rating, r.body, r.created_at, r.author_id, p.display_name, p.avatar_url, r.author_id = (select auth.uid())
    from public.reviews r join public.profiles p on p.id = r.author_id
   where r.shop_id = p_shop_id and r.visibility = 'visible' and (select auth.uid()) is not null
     and not private.is_blocked_between((select auth.uid()), r.author_id)
   order by r.created_at desc
   limit least(greatest(coalesce(p_limit, 30), 1), 50) offset greatest(coalesce(p_offset, 0), 0)
$$;

-- ---------------------------------------------------------------------------
-- Reviews in moderation: reported, hidden, restored, contested like the rest.
-- ---------------------------------------------------------------------------
create or replace function public.report_target(
  p_target_type public.report_target, p_target_id uuid, p_reason public.report_reason, p_details text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_post uuid; v_shop uuid; v_owner uuid; v_department text; v_city integer; v_message uuid; v_review uuid;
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
  elsif p_target_type = 'review' then
    -- a review is reported in the zone of the shop it is about; the person concerned is its author
    select rv.id, rv.shop_id, rv.author_id, c.department, s.city_id into v_review, v_shop, v_owner, v_department, v_city
      from public.reviews rv
      join public.shops s on s.id = rv.shop_id
      join public.cities c on c.id = s.city_id
     where rv.id = p_target_id and rv.visibility = 'visible';
  else
    raise exception 'UNSUPPORTED_TARGET';
  end if;
  if v_shop is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if v_owner = v_uid then raise exception 'CANNOT_REPORT_OWN'; end if;

  insert into public.reports (reporter_id, target_type, post_id, shop_id, message_id, review_id, reason, details, department, city_id)
  values (v_uid, p_target_type, v_post, v_shop, v_message, v_review, p_reason, nullif(left(btrim(coalesce(p_details, '')), 500), ''), v_department, v_city)
  on conflict on constraint reports_one_per_target do nothing
  returning id into v_id;
  if v_id is null then   -- already reported by this user: same answer, no duplicate
    select r.id into v_id from public.reports r
     where r.reporter_id = v_uid and r.target_type = p_target_type and r.shop_id = v_shop
       and r.post_id is not distinct from v_post and r.message_id is not distinct from v_message and r.review_id is not distinct from v_review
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

/**
 * Decision on a report (and on every open report about the same content). Allowed actions: ignore, warn and
 * suspend_shop for any target, hide_post for a post, delete_message for a message, hide_review for a review.
 */
create or replace function public.moderate(p_report_id uuid, p_action public.moderation_action_kind, p_reason text default null, p_days integer default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.reports;
  v_target uuid;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_until timestamptz;
  v_id uuid;
  v_auto uuid;
  v_closed integer;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into r from public.reports where id = p_report_id for update;
  if not found then raise exception 'REPORT_NOT_FOUND'; end if;
  if not private.mod_scope_ok(v_uid, r.department, r.city_id) then raise exception 'NOT_ALLOWED'; end if;
  if r.status <> 'open' then raise exception 'REPORT_ALREADY_HANDLED'; end if;

  if r.target_type = 'message' then
    select m.sender_id into v_target from public.messages m where m.id = r.message_id;
  elsif r.target_type = 'review' then
    select rv.author_id into v_target from public.reviews rv where rv.id = r.review_id;
  else
    select s.owner_id into v_target from public.shops s where s.id = r.shop_id;
  end if;
  if v_target = v_uid then raise exception 'CANNOT_MODERATE_SELF'; end if;

  if not (p_action in ('ignore', 'warn', 'suspend_shop')
          or (p_action = 'hide_post' and r.target_type = 'post')
          or (p_action = 'delete_message' and r.target_type = 'message')
          or (p_action = 'hide_review' and r.target_type = 'review')) then
    raise exception 'INVALID_ACTION';
  end if;
  if p_action = 'ignore' then v_reason := coalesce(v_reason, 'Signalement non retenu.'); end if;
  if v_reason is null or char_length(v_reason) < 5 then raise exception 'REASON_REQUIRED'; end if;
  v_reason := left(v_reason, 500);
  if p_action = 'suspend_shop' then
    if p_days is null or p_days < 1 or p_days > 365 then raise exception 'INVALID_DURATION'; end if;
    v_until := now() + make_interval(days => p_days);
  end if;

  if p_action = 'hide_post' then
    update public.posts set visibility = 'hidden_by_moderation' where id = r.post_id and visibility = 'visible';
  elsif p_action = 'delete_message' then
    update public.messages set visibility = 'hidden_by_moderation' where id = r.message_id;
    -- the conversation list must not keep showing the text
    update public.conversations c set last_message_preview = 'Message masqué'
      from public.messages m
     where m.id = r.message_id and c.id = m.conversation_id
       and not exists (select 1 from public.messages n where n.conversation_id = c.id and n.created_at > m.created_at);
  elsif p_action = 'hide_review' then
    update public.reviews set visibility = 'hidden_by_moderation' where id = r.review_id and visibility = 'visible';
  elsif p_action = 'suspend_shop' then
    update public.profiles set suspended_until = greatest(coalesce(suspended_until, v_until), v_until) where id = v_target;
    update public.shops set status = 'suspended' where owner_id = v_target and status = 'active';
  elsif p_action = 'ignore' and r.target_type = 'post' then
    -- a post hidden automatically comes back when the moderator finds nothing wrong
    select a.id into v_auto from public.moderation_actions a
     where a.post_id = r.post_id and a.action = 'hide_post' and a.moderator_id is null and a.reverted_at is null
     order by a.created_at desc limit 1;
    if v_auto is not null then
      perform private.revert_action(v_auto, v_uid, 'Vérification faite : ta publication est de nouveau visible.');
    else
      update public.posts set visibility = 'visible'
       where id = r.post_id and visibility = 'hidden_by_moderation'
         and not exists (select 1 from public.moderation_actions a where a.post_id = r.post_id and a.action = 'hide_post' and a.reverted_at is null);
    end if;
  end if;

  insert into public.moderation_actions (moderator_id, action, target_type, target_user_id, shop_id, post_id, message_id, review_id, reason, suspended_until, department, city_id)
  values (v_uid, p_action, r.target_type, v_target, r.shop_id, r.post_id, r.message_id, r.review_id, v_reason, v_until, r.department, r.city_id)
  returning id into v_id;

  -- Every open report about the same content is closed; a suspension closes everything open about that person.
  with closed as (
    update public.reports x set status = 'handled', handled_by = v_uid, handled_at = now(), action_id = v_id
     where x.status = 'open' and (
           (x.target_type = r.target_type and x.shop_id = r.shop_id and x.post_id is not distinct from r.post_id and x.message_id is not distinct from r.message_id and x.review_id is not distinct from r.review_id)
        or (p_action = 'suspend_shop' and (
              (x.target_type in ('post', 'shop') and x.shop_id in (select s.id from public.shops s where s.owner_id = v_target))
           or (x.target_type = 'message' and x.message_id in (select m.id from public.messages m where m.sender_id = v_target))
           or (x.target_type = 'review' and x.review_id in (select rv.id from public.reviews rv where rv.author_id = v_target)))))
    returning x.reporter_id
  ), told as (
    -- people who reported are told what was decided (not for automatic flags)
    insert into public.notifications (user_id, kind, title, body, data)
    select distinct c.reporter_id, 'moderation'::public.notification_kind, 'Ton signalement a été traité',
           case when p_action = 'ignore' then 'Après vérification, ce contenu respecte les règles de Bizz.'
                when p_action = 'warn' then 'Merci. Le vendeur a reçu un avertissement.'
                when p_action = 'suspend_shop' then 'Merci. Le compte signalé est suspendu.'
                else 'Merci. Le contenu signalé a été masqué.' end,
           jsonb_build_object('report_handled', true)
      from closed c where c.reporter_id is not null
    returning 1
  )
  select count(*) into v_closed from closed;
  update public.moderation_actions set reports_closed = v_closed where id = v_id;
  return v_id;
end $$;

create or replace function private.revert_action(p_action_id uuid, p_by uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a public.moderation_actions;
  v_kind public.moderation_action_kind;
  v_id uuid;
begin
  select * into a from public.moderation_actions where id = p_action_id for update;
  if not found then raise exception 'ACTION_NOT_FOUND'; end if;
  if a.reverted_at is not null or a.action not in ('hide_post', 'remove_post', 'delete_message', 'hide_review', 'suspend_shop') then raise exception 'NOTHING_TO_REVERT'; end if;

  if a.action = 'hide_post' then
    update public.posts set visibility = 'visible' where id = a.post_id and visibility = 'hidden_by_moderation';
    v_kind := 'unhide_post';
  elsif a.action = 'remove_post' then
    -- a refusal is lifted: the post goes online as if it had been validated (unless its seller already changed it)
    if exists (select 1 from public.posts p where p.id = a.post_id and p.visibility = 'rejected' and p.deleted_at is null) then
      perform private.approve_post(a.post_id, p_by);
    end if;
    v_kind := 'unhide_post';
  elsif a.action = 'hide_review' then
    update public.reviews set visibility = 'visible' where id = a.review_id and visibility = 'hidden_by_moderation';
    v_kind := 'unhide_post';
  elsif a.action = 'delete_message' then
    update public.messages set visibility = 'visible' where id = a.message_id and visibility = 'hidden_by_moderation';
    v_kind := 'unhide_post';
  else
    update public.profiles set suspended_until = null where id = a.target_user_id;
    update public.shops set status = 'active' where owner_id = a.target_user_id and status = 'suspended';
    v_kind := 'unsuspend_shop';
  end if;

  update public.moderation_actions set reverted_at = now() where id = a.id;
  insert into public.moderation_actions (moderator_id, action, target_type, target_user_id, shop_id, post_id, message_id, review_id, reason, department, city_id, reverts_action_id)
  values (p_by, v_kind, a.target_type, a.target_user_id, a.shop_id, a.post_id, a.message_id, a.review_id, p_reason, a.department, a.city_id, a.id)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.decide_appeal(p_action_id uuid, p_verdict public.appeal_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  a public.moderation_actions;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_admin_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  if p_verdict not in ('upheld', 'overturned') then raise exception 'INVALID_ACTION'; end if;
  select * into a from public.moderation_actions where id = p_action_id for update;
  if not found then raise exception 'ACTION_NOT_FOUND'; end if;
  if a.appeal_status <> 'appealed' then raise exception 'NOTHING_TO_APPEAL'; end if;

  update public.moderation_actions set appeal_status = p_verdict, appeal_decided_by = v_uid, appeal_decided_at = now(), appeal_note = v_note where id = a.id;
  if p_verdict = 'overturned' and a.reverted_at is null and a.action in ('hide_post', 'remove_post', 'delete_message', 'hide_review', 'suspend_shop') then
    perform private.revert_action(a.id, v_uid, coalesce(v_note, 'Ta contestation a été acceptée.'));   -- tells the person
  elsif a.target_user_id is not null then
    insert into public.notifications (user_id, kind, title, body, data)
    values (a.target_user_id, 'moderation', case when p_verdict = 'overturned' then 'Contestation acceptée' else 'Contestation refusée' end,
            coalesce(v_note, case when p_verdict = 'overturned' then 'La décision est annulée.' else 'Après un nouvel examen, la décision est maintenue.' end),
            jsonb_build_object('action_id', a.id));
  end if;
end $$;

create or replace function public.appeal_action(p_action_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  a public.moderation_actions;
  v_text text := btrim(coalesce(p_text, ''));
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into a from public.moderation_actions where id = p_action_id and target_user_id = v_uid for update;
  if not found then raise exception 'ACTION_NOT_FOUND'; end if;
  if a.action not in ('hide_post', 'remove_post', 'delete_message', 'hide_review', 'suspend_shop', 'warn') or a.reverted_at is not null then raise exception 'NOTHING_TO_APPEAL'; end if;
  if a.appeal_status <> 'none' then raise exception 'ALREADY_APPEALED'; end if;
  if char_length(v_text) < 10 then raise exception 'APPEAL_TOO_SHORT'; end if;
  update public.moderation_actions set appeal_status = 'appealed', appeal_text = left(v_text, 1000), appealed_at = now() where id = a.id;
end $$;

create or replace function private.moderation_actions_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_title text;
begin
  if new.target_user_id is null or new.action = 'ignore' then return null; end if;
  v_title := case
    when new.action = 'hide_post' then 'Publication masquée'
    when new.action = 'remove_post' then 'Publication refusée'
    when new.action = 'delete_message' then 'Message masqué'
    when new.action = 'hide_review' then 'Avis masqué'
    when new.action = 'suspend_shop' then 'Compte suspendu jusqu’au ' || to_char(new.suspended_until at time zone 'Europe/Paris', 'DD/MM')
    when new.action = 'warn' then 'Avertissement de la modération'
    when new.action = 'unsuspend_shop' then 'Suspension levée'
    when new.action = 'unhide_post' and new.target_type = 'message' then 'Message rétabli'
    when new.action = 'unhide_post' and new.target_type = 'review' then 'Avis rétabli'
    else 'Publication rétablie' end;
  insert into public.notifications (user_id, kind, title, body, data)
  values (new.target_user_id, 'moderation', v_title, new.reason, jsonb_build_object('action_id', new.id));
  return null;
end $$;

create or replace function public.moderation_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_staff_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  return (
    with g as (
      select r.target_type, r.shop_id, r.post_id, r.message_id, r.review_id,
             (array_agg(r.id order by r.created_at))[1] as report_id,
             count(*)::integer as n,
             count(distinct r.reporter_id)::integer as reporters,
             array_agg(distinct r.reason::text) as reasons,
             bool_or(r.reporter_id is null) as has_flag,
             min(r.created_at) as first_at, max(r.created_at) as last_at,
             min(r.department) as department, min(r.city_id) as city_id,
             jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'details', r.details, 'created_at', r.created_at,
                                          'reporter', (select p.display_name from public.profiles p where p.id = r.reporter_id)) order by r.created_at) as reports
        from public.reports r
       where r.status = 'open' and private.mod_scope_ok(v_uid, r.department, r.city_id)
       group by r.target_type, r.shop_id, r.post_id, r.message_id, r.review_id
    ), item as (
      select g.*, coalesce(m.sender_id, rv.author_id, s.owner_id) as target_user_id
        from g
        left join public.shops s on s.id = g.shop_id
        left join public.messages m on m.id = g.message_id
        left join public.reviews rv on rv.id = g.review_id
       order by g.n desc, g.first_at
       limit 100
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'report_id', i.report_id, 'target_type', i.target_type, 'count', i.n, 'reporters', i.reporters, 'reasons', i.reasons, 'has_flag', i.has_flag,
             'first_at', i.first_at, 'last_at', i.last_at, 'department', i.department, 'reports', i.reports,
             'city', (select c.name from public.cities c where c.id = i.city_id),
             'shop', (select jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug::text, 'avatar_url', s.avatar_url, 'status', s.status, 'is_founder', s.is_founder)
                        from public.shops s where s.id = i.shop_id),
             'user', (select jsonb_build_object('id', p.id, 'name', p.display_name, 'username', p.username::text, 'suspended_until', p.suspended_until)
                        from public.profiles p where p.id = i.target_user_id),
             'post', (select jsonb_build_object('id', p.id, 'title', p.title, 'description', p.description, 'price_cents', p.price_cents, 'price_mode', p.price_mode,
                                                'visibility', p.visibility, 'is_showcase', p.is_showcase, 'deleted', p.deleted_at is not null,
                                                'media', coalesce((select jsonb_agg(pm.storage_path order by pm.position) from public.post_media pm where pm.post_id = p.id and pm.kind = 'image'), '[]'::jsonb))
                        from public.posts p where p.id = i.post_id),
             'message', (select jsonb_build_object('id', m.id, 'body', m.body, 'kind', m.kind, 'media_path', m.media_path, 'visibility', m.visibility, 'created_at', m.created_at)
                           from public.messages m where m.id = i.message_id),
             'review', (select jsonb_build_object('id', rv.id, 'rating', rv.rating, 'body', rv.body, 'visibility', rv.visibility, 'created_at', rv.created_at)
                          from public.reviews rv where rv.id = i.review_id),
             'past_actions', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'reason', a.reason, 'created_at', a.created_at, 'appeal_status', a.appeal_status,
                                                                           'reverted', a.reverted_at is not null) order by a.created_at desc)
                                         from (select * from public.moderation_actions a2 where a2.target_user_id = i.target_user_id and a2.action <> 'ignore'
                                                order by a2.created_at desc limit 10) a), '[]'::jsonb)
           ) order by i.n desc, i.first_at), '[]'::jsonb)
      from item i
  );
end $$;

create or replace function public.moderation_history() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_staff_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
      from (
        select a.id, a.action, a.target_type, a.reason, a.created_at, a.suspended_until, a.reverted_at, a.reports_closed, a.department,
               a.appeal_status, a.appeal_text, a.appealed_at, a.appeal_note, a.appeal_decided_at,
               a.post_id, a.message_id, a.target_user_id,
               a.moderator_id = v_uid as mine,
               coalesce((select p.display_name from public.profiles p where p.id = a.moderator_id), 'Automatique') as moderator,
               (select p.display_name from public.profiles p where p.id = a.target_user_id) as user_name,
               (select jsonb_build_object('name', s.name, 'slug', s.slug::text, 'avatar_url', s.avatar_url) from public.shops s where s.id = a.shop_id) as shop,
               (select p.title from public.posts p where p.id = a.post_id) as post_title,
               (select c.name from public.cities c where c.id = a.city_id) as city,
               -- still in force: a hide not lifted, or a suspension not lifted and not over
               (a.reverted_at is null and (
                    (a.action = 'suspend_shop' and a.suspended_until > now())
                 or (a.action = 'hide_post' and exists (select 1 from public.posts p where p.id = a.post_id and p.visibility = 'hidden_by_moderation' and p.deleted_at is null))
                 or (a.action = 'remove_post' and exists (select 1 from public.posts p where p.id = a.post_id and p.visibility = 'rejected' and p.deleted_at is null))
                 or (a.action = 'hide_review' and exists (select 1 from public.reviews rv where rv.id = a.review_id and rv.visibility = 'hidden_by_moderation'))
                 or (a.action = 'delete_message' and exists (select 1 from public.messages m where m.id = a.message_id and m.visibility = 'hidden_by_moderation')))) as active
          from public.moderation_actions a
         where private.mod_scope_ok(v_uid, a.department, a.city_id)
         order by a.created_at desc
         limit 200
      ) x
  );
end $$;

-- ---------------------------------------------------------------------------
-- Referral
-- ---------------------------------------------------------------------------
create table public.referrals (
  id          uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referee_id  uuid not null unique references public.profiles(id) on delete cascade,
  code_used   text not null,
  rewarded_at timestamptz,   -- set when the referee's first publication goes online
  created_at  timestamptz not null default now(),
  constraint referrals_not_self check (referrer_id <> referee_id)
);
create index referrals_referrer on public.referrals (referrer_id, created_at desc);
alter table public.referrals enable row level security;
grant select on public.referrals to authenticated;
create policy referrals_select on public.referrals for select to authenticated
  using ((select auth.uid()) in (referrer_id, referee_id));

/** Has this person already had a publication online? (then it is too late for a referral code) */
create or replace function private.has_published(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.author_id = p_uid and p.approved_at is not null and not p.is_showcase)
$$;

/** Links my account to the seller whose code this is. Once, and before my first publication is online. */
create or replace function public.apply_referral(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_referrer uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if exists (select 1 from public.referrals r where r.referee_id = v_uid) then raise exception 'REFERRAL_ALREADY_SET'; end if;
  if private.has_published(v_uid) then raise exception 'REFERRAL_TOO_LATE'; end if;
  -- the code of a seller: someone with a shop
  select p.id into v_referrer from public.profiles p
   where p.referral_code = v_code and p.deleted_at is null
     and exists (select 1 from public.shops s where s.owner_id = p.id and s.deleted_at is null);
  if v_referrer is null then raise exception 'REFERRAL_CODE_UNKNOWN'; end if;
  if v_referrer = v_uid then raise exception 'REFERRAL_OWN_CODE'; end if;
  insert into public.referrals (referrer_id, referee_id, code_used) values (v_referrer, v_uid, v_code);
  update public.profiles set referred_by = v_referrer where id = v_uid;
end $$;

/** Called when a publication goes online: the first time for a referred account, both sides get the bonus. */
create or replace function private.reward_referral(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.referrals;
  v_bonus integer := coalesce((private.setting('quota.referral_bonus'))::int, 3);
  v_name text;
begin
  select * into r from public.referrals x where x.referee_id = p_user and x.rewarded_at is null for update;
  if not found then return; end if;
  update public.referrals set rewarded_at = now() where id = r.id;
  if v_bonus <= 0 then return; end if;
  perform private.grant_post_credits(r.referrer_id, v_bonus, 'referral', 'parrain');
  perform private.grant_post_credits(r.referee_id, v_bonus, 'referral', 'filleul');
  select p.display_name into v_name from public.profiles p where p.id = r.referee_id;
  insert into public.notifications (user_id, kind, title, body, data) values
    (r.referrer_id, 'referral', 'Parrainage : +' || v_bonus || ' publications', coalesce(v_name, 'Ton filleul') || ' vient de publier pour la première fois. Tes publications bonus sont sur ton compte.', jsonb_build_object('referral', true)),
    (r.referee_id, 'referral', 'Bienvenue : +' || v_bonus || ' publications', 'Ton code de parrainage est validé. Tes publications bonus sont sur ton compte.', jsonb_build_object('referral', true));
end $$;

create or replace function private.posts_reward_referral() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility = 'visible' and not new.is_showcase and (tg_op = 'INSERT' or old.visibility is distinct from 'visible') then
    perform private.reward_referral(new.author_id);
  end if;
  return null;
end $$;
create trigger posts_reward_referral after insert or update of visibility on public.posts
  for each row execute function private.posts_reward_referral();

/** My code, what it brought, and whether I can still enter someone else's. */
create or replace function public.my_referral() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_bonus integer := coalesce((private.setting('quota.referral_bonus'))::int, 3);
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  return (
    select jsonb_build_object(
      'code', p.referral_code,
      'bonus', v_bonus,
      'invited', (select count(*) from public.referrals r where r.referrer_id = v_uid),
      'rewarded', (select count(*) from public.referrals r where r.referrer_id = v_uid and r.rewarded_at is not null),
      'credits_earned', (select coalesce(sum(c.amount), 0) from public.post_credits c where c.user_id = v_uid and c.source = 'referral'),
      'referrer', (select q.display_name from public.referrals r join public.profiles q on q.id = r.referrer_id where r.referee_id = v_uid),
      'referrer_rewarded', (select r.rewarded_at is not null from public.referrals r where r.referee_id = v_uid),
      'can_apply', not exists (select 1 from public.referrals r where r.referee_id = v_uid) and not private.has_published(v_uid))
    from public.profiles p where p.id = v_uid
  );
end $$;

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.review_status(uuid) to authenticated;
grant execute on function public.save_review(uuid, integer, text) to authenticated;
grant execute on function public.delete_review(uuid) to authenticated;
grant execute on function public.shop_reviews(uuid, integer, integer) to authenticated;
grant execute on function public.apply_referral(text) to authenticated;
grant execute on function public.my_referral() to authenticated;
