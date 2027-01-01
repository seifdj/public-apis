-- 0052 — Sign-in without SMS: Apple and Google only, while SMS are not switched on.
--
-- `features.sms` (false by default) says whether SMS codes are switched on.
--   - false: publishing no longer requires a verified phone, and the app hides « Vérifier mon numéro ».
--   - true: a verified phone is required to publish, as before.
-- Changed from the admin settings. The sign-in screen itself offers Apple and Google; the phone number
-- form stays reachable for the team only (long press on the logo), see docs/00-decisions.md.

insert into public.app_settings (key, value, description) values
  ('features.sms', 'false', 'SMS branchés : numéro vérifié obligatoire pour publier')
on conflict (key) do nothing;

create or replace function private.sms_enabled() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.app_settings where key = 'features.sms'), false)
$$;

create or replace function public.create_post(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_shop public.shops%rowtype;
  v_post_id uuid;
  v_flag text;
  v_showcase boolean := coalesce((p->>'showcase')::boolean, false);
  v_max integer;
  v_review boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  -- 1. Account prerequisites
  select * into v_profile from public.profiles where id = v_uid and deleted_at is null;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
  if v_profile.suspended_until is not null and v_profile.suspended_until > now() then raise exception 'ACCOUNT_SUSPENDED'; end if;
  select * into v_shop from public.shops where owner_id = v_uid and deleted_at is null;
  if not found then raise exception 'NO_SHOP'; end if;
  if v_shop.status <> 'active' then raise exception 'SHOP_SUSPENDED'; end if;
  -- A verified phone is only asked for while SMS are switched on (features.sms).
  if not v_profile.phone_verified and private.sms_enabled() then raise exception 'PHONE_NOT_VERIFIED'; end if;

  -- 2. Content
  perform private.check_post_fields(p);

  -- 3. A publication consumes the quota (locks, consumes, or raises QUOTA_EXCEEDED; rolled back with the
  --    rest on any later error). A showcase article does not: it is limited by the size of the showcase.
  if v_showcase then
    perform 1 from public.shops s where s.id = v_shop.id for update;   -- one addition at a time per shop
    v_max := coalesce((private.setting('showcase.max_items'))::int, 12);
    if (select count(*) from public.posts x where x.shop_id = v_shop.id and x.is_showcase and x.deleted_at is null) >= v_max then raise exception 'SHOWCASE_FULL'; end if;
  else
    perform private.consume_post_quota(v_uid);
  end if;

  -- 4. Insert (location is filled from the city by trigger)
  v_review := private.review_required(v_uid);
  insert into public.posts (shop_id, author_id, type, title, description, hashtags, price_mode, price_cents, category_id, city_id, location, is_showcase, visibility, approved_at, expires_at)
  values (v_shop.id, v_uid, (p->>'type')::public.post_type, btrim(p->>'title'), nullif(btrim(coalesce(p->>'description', '')), ''),
          private.sanitize_hashtags(array(select jsonb_array_elements_text(coalesce(p->'hashtags', '[]'::jsonb)))),
          coalesce(p->>'price_mode', 'fixed')::public.price_mode,
          case when coalesce(p->>'price_mode', 'fixed') = 'fixed' then (p->>'price_cents')::integer end,
          (p->>'category_id')::smallint, (p->>'city_id')::integer, v_shop.location, v_showcase,
          case when v_review then 'pending_review' else 'visible' end::public.visibility, case when v_review then null else now() end,
          case when v_showcase then now() + interval '100 years'   -- a showcase article stays until its seller removes it
               else now() + make_interval(days => coalesce((private.setting('quota.post_expiry_days'))::int, 60)) end)
  returning id into v_post_id;

  perform private.set_post_media(v_post_id, v_uid, p->'media');

  -- 5. Waiting for validation: the moderators of the zone are told. Otherwise a "flag" keyword still queues the post for them.
  if v_review then
    perform private.notify_reviewers(v_post_id);
  else
    v_flag := private.find_banned_keyword(coalesce(p->>'title', '') || ' ' || coalesce(p->>'description', ''), 'flag');
    if v_flag is not null then
      insert into private.job_queue (kind, payload) values ('keyword_flag', jsonb_build_object('post_id', v_post_id, 'term', v_flag));
    end if;
  end if;

  return v_post_id;
end $$;


revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.create_post(jsonb) to authenticated;
