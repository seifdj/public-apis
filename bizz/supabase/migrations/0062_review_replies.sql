-- 0062: a shop answers the reviews it gets (2026-12-24).
--
-- A seller could read a review but not answer it: no way to thank a client, nor to give its side of a bad
-- experience. One answer per review, written by the owner of the shop, shown under the review. It can be changed or
-- removed (an empty text removes it). The author of the review is told the first time.

alter table public.reviews
  add column reply text,
  add column replied_at timestamptz,
  add constraint reviews_reply_len check (reply is null or char_length(reply) between 1 and 500),
  add constraint reviews_reply_dated check ((reply is null) = (replied_at is null));

create or replace function public.reply_to_review(p_review_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_review public.reviews;
  v_shop public.shops;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_review from public.reviews r where r.id = p_review_id and r.visibility = 'visible' for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  select * into v_shop from public.shops s where s.id = v_review.shop_id and s.deleted_at is null;
  if not found or v_shop.owner_id <> v_uid then raise exception 'NOT_ALLOWED'; end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and p.suspended_until is not null and p.suspended_until > now()) then raise exception 'ACCOUNT_SUSPENDED'; end if;
  if char_length(coalesce(v_body, '')) > 500 then raise exception 'REVIEW_TOO_LONG'; end if;
  if private.find_banned_keyword(coalesce(v_body, ''), 'block') is not null then raise exception 'FORBIDDEN_CONTENT'; end if;

  update public.reviews set reply = v_body, replied_at = case when v_body is null then null else now() end where id = v_review.id;
  -- told once: not again when the answer is reworded
  if v_body is not null and v_review.reply is null then
    insert into public.notifications (user_id, kind, title, body, data)
    values (v_review.author_id, 'system', v_shop.name || ' a répondu à ton avis', left(v_body, 140), jsonb_build_object('shop_slug', v_shop.slug::text, 'review', true));
  end if;
end $$;
revoke all on function public.reply_to_review(uuid, text) from public, anon;
grant execute on function public.reply_to_review(uuid, text) to authenticated;

-- the list of a shop's reviews carries the answer (the columns returned change: the function is made again)
drop function public.shop_reviews(uuid, integer, integer);
create function public.shop_reviews(p_shop_id uuid, p_limit integer default 30, p_offset integer default 0)
returns table (id uuid, rating smallint, body text, created_at timestamptz, author_id uuid, author_name text, author_avatar text, mine boolean, reply text, replied_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.rating, r.body, r.created_at, r.author_id, p.display_name, p.avatar_url, r.author_id = (select auth.uid()), r.reply, r.replied_at
    from public.reviews r join public.profiles p on p.id = r.author_id
   where r.shop_id = p_shop_id and r.visibility = 'visible' and (select auth.uid()) is not null
     and not private.is_blocked_between((select auth.uid()), r.author_id)
   order by r.created_at desc
   limit least(greatest(coalesce(p_limit, 30), 1), 50) offset greatest(coalesce(p_offset, 0), 0)
$$;
revoke all on function public.shop_reviews(uuid, integer, integer) from public, anon;
grant execute on function public.shop_reviews(uuid, integer, integer) to authenticated;
