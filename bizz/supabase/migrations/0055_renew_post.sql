-- 0055_renew_post.sql — « Remettre en ligne » : an expired publication goes back online.
--
-- The seller could only publish an expired post again by typing it all over. renew_post() puts the same
-- post back in the feed, with its photos and its numbers. It costs one publication, exactly like a new
-- one (0009: "an expired post cannot be revived [by changing its status]: publishing it again costs a
-- publication"), so the quota is checked and consumed here, on the server.

create or replace function public.renew_post(p_post_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_shop public.shops%rowtype;
  o public.posts;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  -- Same account prerequisites as a new publication.
  select * into v_profile from public.profiles where id = v_uid and deleted_at is null;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
  if v_profile.suspended_until is not null and v_profile.suspended_until > now() then raise exception 'ACCOUNT_SUSPENDED'; end if;
  select * into v_shop from public.shops where owner_id = v_uid and deleted_at is null;
  if not found then raise exception 'NO_SHOP'; end if;
  if v_shop.status <> 'active' then raise exception 'SHOP_SUSPENDED'; end if;
  if not v_profile.phone_verified and private.sms_enabled() then raise exception 'PHONE_NOT_VERIFIED'; end if;

  select * into o from public.posts where id = p_post_id and author_id = v_uid and deleted_at is null for update;
  if not found then raise exception 'POST_NOT_FOUND'; end if;
  -- Only a publication that was online and ran out: a showcase article never expires, and a post that is
  -- waiting, refused or hidden by a moderator does not come back this way.
  if o.is_showcase or o.visibility <> 'visible' or not (o.status = 'expired' or o.expires_at <= now()) then
    raise exception 'POST_NOT_EXPIRED';
  end if;

  -- Locks, consumes, or raises QUOTA_EXCEEDED (nothing is changed then).
  perform private.consume_post_quota(v_uid);

  update public.posts
     set status = 'available', published_at = now(), bumped_at = now(),
         expires_at = now() + make_interval(days => coalesce((private.setting('quota.post_expiry_days'))::int, 60))
   where id = p_post_id;
end $$;

revoke execute on function public.renew_post(uuid) from public, anon;
grant execute on function public.renew_post(uuid) to authenticated;
