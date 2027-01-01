-- 0038: once the shop has answered, the client is reminded once to rate it.
--
-- The card in the conversation only shows when the client opens it. A notification is sent too,
-- a while after the shop's first reply (so it does not arrive with the "new message" one), at most
-- once per client and shop, only if the client has not reviewed the shop yet. It opens the
-- conversation, where the card is.

alter table public.conversations add column review_prompted_at timestamptz;

-- Conversations that already had their exchange before this feature are not reminded.
update public.conversations c set review_prompted_at = now()
 where exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender_id = c.seller_id and m.kind <> 'system');

insert into public.app_settings (key, value, description) values
  ('reviews.prompt_delay_minutes', '60', 'Délai avant la notification « Note la boutique » (minutes)')
on conflict (key) do nothing;

/** Sends the due "rate the shop" notifications. Returns how many were sent. Run by pg_cron every 10 minutes. */
create or replace function private.send_review_prompts() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_minutes numeric;
  v_delay interval;
  v_sent integer;
begin
  select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::numeric end into v_minutes
    from public.app_settings s where s.key = 'reviews.prompt_delay_minutes';
  -- between 0 and 7 days; 60 minutes when the setting is missing or not a number
  v_delay := make_interval(mins => least(greatest(coalesce(v_minutes, 60), 0), 10080)::int);

  with due as (
    select c.id, c.client_id, sh.name as shop_name
      from public.conversations c
      join public.shops sh on sh.id = c.shop_id and sh.deleted_at is null and sh.status = 'active'
      cross join lateral (
        select min(m.created_at) as first_reply from public.messages m
         where m.conversation_id = c.id and m.sender_id = c.seller_id and m.kind <> 'system'
      ) r
     where c.review_prompted_at is null
       and c.last_message_at > now() - interval '8 days'
       and r.first_reply is not null
       and r.first_reply <= now() - v_delay
       and r.first_reply > now() - interval '7 days'
       and exists (select 1 from public.messages m where m.conversation_id = c.id and m.sender_id = c.client_id and m.kind <> 'system')
       and not exists (select 1 from public.reviews rv where rv.shop_id = c.shop_id and rv.author_id = c.client_id)
       and not private.is_blocked_between(c.client_id, c.seller_id)
     order by r.first_reply
     limit 500
  ), marked as (
    update public.conversations c set review_prompted_at = now()
      from due where c.id = due.id
    returning due.id, due.client_id, due.shop_name
  )
  insert into public.notifications (user_id, kind, title, body, data)
  select m.client_id, 'system', 'Note ' || m.shop_name,
         'Ton échange avec ' || m.shop_name || ' s’est bien passé ? Donne ta note en un geste.',
         jsonb_build_object('conversation_id', m.id, 'as', 'client', 'rate', true)
    from marked m;
  get diagnostics v_sent = row_count;
  return v_sent;
end $$;

revoke execute on function private.send_review_prompts() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-review-prompts', '*/10 * * * *', 'select private.send_review_prompts()');
  end if;
end $$;
