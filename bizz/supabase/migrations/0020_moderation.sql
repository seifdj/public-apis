-- 0020_moderation.sql — Step 10: moderation.
--
-- * moderation_actions: the journal of every decision (who, what, when, why). Kept when an account
--   is deleted. The reason is sent to the person concerned, who can contest once (DSA).
-- * moderate(): a moderator handles a report of their zone: ignore, hide, warn or suspend.
-- * revert_moderation(), appeal_action(), decide_appeal(): lifting a decision and contesting it.
-- * moderation_queue(), moderation_history(): what the moderator space reads.
-- * The queue also receives automatic flags (keyword to check) and posts hidden automatically.
--
-- Rights are checked against the profiles table at the time of the call, not against the token:
-- a moderator removed by an admin loses the power at once, whatever their token still says.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.moderation_actions (
  id                uuid primary key default gen_random_uuid(),
  moderator_id      uuid references public.profiles(id) on delete set null,       -- null: automatic action
  action            public.moderation_action_kind not null,
  target_type       public.report_target not null,
  target_user_id    uuid references public.profiles(id) on delete set null,       -- the person the decision is about
  shop_id           uuid references public.shops(id) on delete set null,
  post_id           uuid references public.posts(id) on delete set null,
  message_id        uuid references public.messages(id) on delete set null,
  reason            text not null,                                                -- sent to the person concerned
  suspended_until   timestamptz,                                                  -- suspend_shop only
  reports_closed    integer not null default 0,
  department        text not null,                                                -- zone snapshot, for moderators by zone
  city_id           integer not null,
  reverts_action_id uuid references public.moderation_actions(id) on delete set null,   -- unhide / unsuspend: the action lifted
  reverted_at       timestamptz,                                                  -- set on the action that was lifted
  appeal_status     public.appeal_status not null default 'none',
  appeal_text       text,
  appealed_at       timestamptz,
  appeal_decided_by uuid references public.profiles(id) on delete set null,
  appeal_decided_at timestamptz,
  appeal_note       text,
  created_at        timestamptz not null default now(),
  constraint moderation_actions_reason_len check (char_length(reason) between 5 and 500),
  constraint moderation_actions_appeal_len check (appeal_text is null or char_length(appeal_text) <= 1000)
);
create index moderation_actions_recent  on public.moderation_actions (created_at desc);
create index moderation_actions_target  on public.moderation_actions (target_user_id, created_at desc);
create index moderation_actions_zone    on public.moderation_actions (department, created_at desc);
create index moderation_actions_post    on public.moderation_actions (post_id) where post_id is not null;
create index moderation_actions_appeals on public.moderation_actions (appealed_at) where appeal_status = 'appealed';
create index moderation_actions_moderator on public.moderation_actions (moderator_id) where moderator_id is not null;
create index moderation_actions_shop      on public.moderation_actions (shop_id) where shop_id is not null;
create index moderation_actions_message   on public.moderation_actions (message_id) where message_id is not null;
create index moderation_actions_reverts   on public.moderation_actions (reverts_action_id) where reverts_action_id is not null;
create index moderation_actions_decider   on public.moderation_actions (appeal_decided_by) where appeal_decided_by is not null;

alter table public.reports
  add constraint reports_action_id_fkey foreign key (action_id) references public.moderation_actions(id) on delete set null;
create index reports_action on public.reports (action_id) where action_id is not null;
-- A report without a reporter is an automatic flag (keyword to check).
alter table public.reports alter column reporter_id drop not null;

alter table public.moderation_actions enable row level security;
-- The person concerned reads the decision, never who took it: moderator_id is not granted.
grant select (id, action, target_type, target_user_id, shop_id, post_id, message_id, reason, suspended_until, reverts_action_id, reverted_at,
              appeal_status, appeal_text, appealed_at, appeal_decided_at, appeal_note, department, city_id, created_at)
  on public.moderation_actions to authenticated;
create policy moderation_actions_select on public.moderation_actions for select to authenticated
  using (target_user_id = (select auth.uid()) or (select private.mod_covers(department, city_id)));

-- A moderator reads the reports of their zone; everyone still reads their own.
drop policy reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select private.mod_covers(department, city_id)));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
/** Is this person an admin, according to the table (not the token)? */
create or replace function private.is_admin_db(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = p_uid and p.deleted_at is null), false)
$$;

/** Is this person a moderator or an admin, according to the table? */
create or replace function private.is_staff_db(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin or p.is_moderator from public.profiles p where p.id = p_uid and p.deleted_at is null), false)
$$;

/** Does this person moderate that department / city? Admins and "all" moderators cover everything; so does every moderator when zones are switched off. */
create or replace function private.mod_scope_ok(p_uid uuid, p_department text, p_city_id integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_admin
        or (p.is_moderator and (
              not coalesce((private.setting('features.moderation_zones'))::boolean, true)
           or p.moderation_scope = 'all'
           or (p.moderation_scope = 'department' and p.moderation_zone = p_department)
           or (p.moderation_scope = 'city' and p.moderation_zone = p_city_id::text)))
      from public.profiles p where p.id = p_uid and p.deleted_at is null), false)
$$;

-- ---------------------------------------------------------------------------
-- The person concerned is told at once, with the reason. Ignored reports tell nobody.
-- ---------------------------------------------------------------------------
create or replace function private.moderation_actions_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_title text;
begin
  if new.target_user_id is null or new.action = 'ignore' then return null; end if;
  v_title := case
    when new.action = 'hide_post' then 'Publication masquée'
    when new.action = 'remove_post' then 'Publication retirée'
    when new.action = 'delete_message' then 'Message masqué'
    when new.action = 'suspend_shop' then 'Compte suspendu jusqu’au ' || to_char(new.suspended_until at time zone 'Europe/Paris', 'DD/MM')
    when new.action = 'warn' then 'Avertissement de la modération'
    when new.action = 'unsuspend_shop' then 'Suspension levée'
    when new.action = 'unhide_post' and new.target_type = 'message' then 'Message rétabli'
    else 'Publication rétablie' end;
  insert into public.notifications (user_id, kind, title, body, data)
  values (new.target_user_id, 'moderation', v_title, new.reason, jsonb_build_object('action_id', new.id));
  return null;
end $$;
create trigger moderation_actions_notify after insert on public.moderation_actions
  for each row execute function private.moderation_actions_notify();

-- A suspended account cannot write messages either.
create or replace function private.messages_guard_suspended() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'system' and exists (select 1 from public.profiles p where p.id = new.sender_id and p.suspended_until is not null and p.suspended_until > now()) then
    raise exception 'ACCOUNT_SUSPENDED';
  end if;
  return new;
end $$;
create trigger messages_guard_suspended before insert on public.messages
  for each row execute function private.messages_guard_suspended();

-- ---------------------------------------------------------------------------
-- Lifting a decision (shared by a moderator, an accepted appeal, and an ignored automatic hide).
-- ---------------------------------------------------------------------------
create or replace function private.revert_action(p_action_id uuid, p_by uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a public.moderation_actions;
  v_kind public.moderation_action_kind;
  v_id uuid;
begin
  select * into a from public.moderation_actions where id = p_action_id for update;
  if not found then raise exception 'ACTION_NOT_FOUND'; end if;
  if a.reverted_at is not null or a.action not in ('hide_post', 'delete_message', 'suspend_shop') then raise exception 'NOTHING_TO_REVERT'; end if;

  if a.action = 'hide_post' then
    update public.posts set visibility = 'visible' where id = a.post_id and visibility = 'hidden_by_moderation';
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
  insert into public.moderation_actions (moderator_id, action, target_type, target_user_id, shop_id, post_id, message_id, reason, department, city_id, reverts_action_id)
  values (p_by, v_kind, a.target_type, a.target_user_id, a.shop_id, a.post_id, a.message_id, p_reason, a.department, a.city_id, a.id)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Handling a report
-- ---------------------------------------------------------------------------
/**
 * Decision on a report (and on every open report about the same content). Allowed actions:
 * ignore, warn and suspend_shop for any target, hide_post for a post, delete_message for a message.
 * The reason is mandatory except for ignore; p_days is the length of a suspension (1 to 365).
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
  else
    select s.owner_id into v_target from public.shops s where s.id = r.shop_id;
  end if;
  if v_target = v_uid then raise exception 'CANNOT_MODERATE_SELF'; end if;

  if not (p_action in ('ignore', 'warn', 'suspend_shop')
          or (p_action = 'hide_post' and r.target_type = 'post')
          or (p_action = 'delete_message' and r.target_type = 'message')) then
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

  insert into public.moderation_actions (moderator_id, action, target_type, target_user_id, shop_id, post_id, message_id, reason, suspended_until, department, city_id)
  values (v_uid, p_action, r.target_type, v_target, r.shop_id, r.post_id, r.message_id, v_reason, v_until, r.department, r.city_id)
  returning id into v_id;

  -- Every open report about the same content is closed; a suspension closes everything open about that person.
  with closed as (
    update public.reports x set status = 'handled', handled_by = v_uid, handled_at = now(), action_id = v_id
     where x.status = 'open' and (
           (x.target_type = r.target_type and x.shop_id = r.shop_id and x.post_id is not distinct from r.post_id and x.message_id is not distinct from r.message_id)
        or (p_action = 'suspend_shop' and (
              (x.target_type in ('post', 'shop') and x.shop_id in (select s.id from public.shops s where s.owner_id = v_target))
           or (x.target_type = 'message' and x.message_id in (select m.id from public.messages m where m.sender_id = v_target)))))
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

/** A moderator of the zone (or an admin) lifts a hide or a suspension, with a reason sent to the person. */
create or replace function public.revert_moderation(p_action_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  a public.moderation_actions;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into a from public.moderation_actions where id = p_action_id;
  if not found then raise exception 'ACTION_NOT_FOUND'; end if;
  if not private.mod_scope_ok(v_uid, a.department, a.city_id) then raise exception 'NOT_ALLOWED'; end if;
  if v_reason is null or char_length(v_reason) < 5 then raise exception 'REASON_REQUIRED'; end if;
  return private.revert_action(p_action_id, v_uid, left(v_reason, 500));
end $$;

/** The person concerned contests a decision, once. */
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
  if a.action not in ('hide_post', 'remove_post', 'delete_message', 'suspend_shop', 'warn') or a.reverted_at is not null then raise exception 'NOTHING_TO_APPEAL'; end if;
  if a.appeal_status <> 'none' then raise exception 'ALREADY_APPEALED'; end if;
  if char_length(v_text) < 10 then raise exception 'APPEAL_TOO_SHORT'; end if;
  update public.moderation_actions set appeal_status = 'appealed', appeal_text = left(v_text, 1000), appealed_at = now() where id = a.id;
end $$;

/** An admin settles a contested decision: upheld, or overturned (the decision is then lifted). */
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
  if p_verdict = 'overturned' and a.reverted_at is null and a.action in ('hide_post', 'delete_message', 'suspend_shop') then
    perform private.revert_action(a.id, v_uid, coalesce(v_note, 'Ta contestation a été acceptée.'));   -- tells the person
  elsif a.target_user_id is not null then
    insert into public.notifications (user_id, kind, title, body, data)
    values (a.target_user_id, 'moderation', case when p_verdict = 'overturned' then 'Contestation acceptée' else 'Contestation refusée' end,
            coalesce(v_note, case when p_verdict = 'overturned' then 'La décision est annulée.' else 'Après un nouvel examen, la décision est maintenue.' end),
            jsonb_build_object('action_id', a.id));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- What the moderator space reads
-- ---------------------------------------------------------------------------
/** Open reports of my zone, one entry per reported content, with what is needed to decide. */
create or replace function public.moderation_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_staff_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  return (
    with g as (
      select r.target_type, r.shop_id, r.post_id, r.message_id,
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
       group by r.target_type, r.shop_id, r.post_id, r.message_id
    ), item as (
      select g.*, coalesce(m.sender_id, s.owner_id) as target_user_id
        from g
        left join public.shops s on s.id = g.shop_id
        left join public.messages m on m.id = g.message_id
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
             'past_actions', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'reason', a.reason, 'created_at', a.created_at, 'appeal_status', a.appeal_status,
                                                                           'reverted', a.reverted_at is not null) order by a.created_at desc)
                                         from (select * from public.moderation_actions a2 where a2.target_user_id = i.target_user_id and a2.action <> 'ignore'
                                                order by a2.created_at desc limit 10) a), '[]'::jsonb)
           ) order by i.n desc, i.first_at), '[]'::jsonb)
      from item i
  );
end $$;

/** The journal of decisions of my zone (everything for an admin), newest first. */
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
                 or (a.action = 'delete_message' and exists (select 1 from public.messages m where m.id = a.message_id and m.visibility = 'hidden_by_moderation')))) as active
          from public.moderation_actions a
         where private.mod_scope_ok(v_uid, a.department, a.city_id)
         order by a.created_at desc
         limit 200
      ) x
  );
end $$;

-- ---------------------------------------------------------------------------
-- Reported photos of a conversation: readable by the moderators of the zone while the report is open.
-- ---------------------------------------------------------------------------
create or replace function private.is_reported_media(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.messages m join public.reports r on r.message_id = m.id
     where m.media_path = p_name and r.status = 'open' and private.mod_scope_ok((select auth.uid()), r.department, r.city_id))
$$;
create policy message_media_select_moderation on storage.objects for select to authenticated
  using (bucket_id = 'message-media' and (select private.is_reported_media(name)));

-- ---------------------------------------------------------------------------
-- Automatic entries: keyword to check, post hidden after N reports, end of a suspension.
-- ---------------------------------------------------------------------------
create or replace function private.process_job_queue(p_limit integer default 100) returns integer
language plpgsql security definer set search_path = '' as $$
declare j record; v_done integer := 0;
begin
  for j in
    select q.id, q.kind, q.payload from private.job_queue q
     where q.done_at is null and q.run_after <= now() and q.attempts < 5 and q.kind in ('search_alert_match', 'keyword_flag', 'post_auto_hidden')
     order by q.id limit p_limit for update skip locked
  loop
    begin
      if j.kind = 'search_alert_match' then
        perform private.match_search_alerts((j.payload->>'post_id')::uuid);
      elsif j.kind = 'keyword_flag' then
        -- the post is online; it joins the moderation queue as an automatic flag
        insert into public.reports (reporter_id, target_type, post_id, shop_id, reason, details, department, city_id)
        select null, 'post', p.id, p.shop_id, 'forbidden_item', 'Mot-clé à vérifier : ' || (j.payload->>'term'), c.department, p.city_id
          from public.posts p join public.cities c on c.id = p.city_id
         where p.id = (j.payload->>'post_id')::uuid and p.deleted_at is null
        on conflict on constraint reports_one_per_target do nothing;
      elsif j.kind = 'post_auto_hidden' then
        -- journal entry + notification to the seller, who can contest
        insert into public.moderation_actions (moderator_id, action, target_type, target_user_id, shop_id, post_id, reason, department, city_id)
        select null, 'hide_post', 'post', p.author_id, p.shop_id, p.id,
               'Publication masquée automatiquement après ' || coalesce(j.payload->>'reports', 'plusieurs') || ' signalements. Un modérateur va la vérifier.',
               c.department, p.city_id
          from public.posts p join public.cities c on c.id = p.city_id
         where p.id = (j.payload->>'post_id')::uuid and p.visibility = 'hidden_by_moderation';
      end if;
      update private.job_queue set done_at = now(), attempts = attempts + 1, last_error = null where id = j.id;
      v_done := v_done + 1;
    exception when others then
      update private.job_queue set attempts = attempts + 1, last_error = left(sqlerrm, 500), run_after = now() + interval '5 minutes' where id = j.id;
    end;
  end loop;
  return v_done;
end $$;

/** Every ten minutes: suspensions that reached their date end, the shop comes back and its owner is told. */
create or replace function private.lift_suspensions() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with ended as (
    update public.profiles set suspended_until = null where suspended_until is not null and suspended_until <= now() returning id
  ), shops as (
    update public.shops s set status = 'active' from ended e where s.owner_id = e.id and s.status = 'suspended' returning s.owner_id
  ), told as (
    insert into public.notifications (user_id, kind, title, body, data)
    select e.id, 'moderation', 'Suspension terminée', 'Ton compte est de nouveau actif.', '{}'::jsonb from ended e
    returning 1
  )
  select count(*) into v_count from ended;
  return v_count;
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-lift-suspensions', '*/10 * * * *', 'select private.lift_suspensions()');
  end if;
end $$;

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.moderate(uuid, public.moderation_action_kind, text, integer) to authenticated;
grant execute on function public.revert_moderation(uuid, text) to authenticated;
grant execute on function public.appeal_action(uuid, text) to authenticated;
grant execute on function public.decide_appeal(uuid, public.appeal_status, text) to authenticated;
grant execute on function public.moderation_queue() to authenticated;
grant execute on function public.moderation_history() to authenticated;
-- used inside a storage policy, evaluated with the caller's rights
grant execute on function private.is_reported_media(text) to authenticated;
