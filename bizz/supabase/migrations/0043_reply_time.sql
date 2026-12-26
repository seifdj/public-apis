-- 0043_reply_time.sql — "Répond en …" on the shop page (owner's request, 2026-12-05).
--
-- `shops.reply_minutes` is the usual time the shop takes to answer a client, in minutes: the median over
-- the last 30 days of the client requests. A request is a client message that opens a turn (the first
-- message of the conversation in the window, or the first one after a message of the shop); its delay
-- runs until the next message of the shop. A request left without answer for more than 24 hours counts
-- as 48 hours; a more recent one is not counted yet. With fewer than 3 requests, nothing is shown (null).
-- Refreshed every hour by pg_cron (`bizz-reply-times`); only the shops whose value changes are written.
-- The app shows « Répond en moins d'1 h » (≤ 60), « en quelques heures » (≤ 180), « en 1 jour » (≤ 1 440).

alter table public.shops add column reply_minutes integer;
comment on column public.shops.reply_minutes is 'Median time to answer a client request over 30 days, in minutes; null below 3 requests. Written by private.refresh_reply_times().';

create index if not exists messages_recent on public.messages (created_at);

/** Recomputes `shops.reply_minutes` for every shop. Returns the number of shops whose value changed. */
create function private.refresh_reply_times() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with m as (
    select c.shop_id, c.seller_id, x.conversation_id, x.sender_id, x.created_at,
           lag(x.sender_id) over (partition by x.conversation_id order by x.created_at) as prev_sender
      from public.messages x
      join public.conversations c on c.id = x.conversation_id
     where x.created_at > now() - interval '30 days'
  ), asks as (
    select shop_id, seller_id, conversation_id, created_at
      from m
     where sender_id <> seller_id and (prev_sender is null or prev_sender = seller_id)
  ), delays as (
    select a.shop_id,
           least(extract(epoch from coalesce(r.answered_at, now()) - a.created_at) / 60, 2880) as minutes
      from asks a
      left join lateral (
        select min(y.created_at) as answered_at
          from public.messages y
         where y.conversation_id = a.conversation_id and y.sender_id = a.seller_id and y.created_at > a.created_at
      ) r on true
     where r.answered_at is not null or a.created_at < now() - interval '24 hours'
  ), agg as (
    select shop_id, round(percentile_cont(0.5) within group (order by minutes))::integer as reply_minutes
      from delays
     group by shop_id
    having count(*) >= 3
  )
  update public.shops s
     set reply_minutes = agg.reply_minutes
    from (select s2.id, agg.reply_minutes from public.shops s2 left join agg on agg.shop_id = s2.id) agg
   where s.id = agg.id and s.reply_minutes is distinct from agg.reply_minutes;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke execute on function private.refresh_reply_times() from public, anon, authenticated;

select private.refresh_reply_times();

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-reply-times', '37 * * * *', 'select private.refresh_reply_times()');
  end if;
end $$;
