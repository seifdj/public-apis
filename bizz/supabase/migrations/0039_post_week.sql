-- 0039_post_week.sql — A publication stays online one week at most (owner's request, 2026-12-05).
--
-- * quota.post_expiry_days goes from 60 to 7 days, and the admin can now set it between 1 and 7 days
--   only (it was 7 to 365): the rule "one week at most" is held by the database, whatever the screen.
-- * Publications already online keep at most 7 more days from now, so none disappears at once.
--   Showcase items (vitrine) never expire and are left alone. A publication waiting for validation gets
--   its 7 days when it is approved, as before.

create or replace function private.app_settings_validate() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_min integer; v_max integer; v_num numeric;
begin
  if new.key is distinct from old.key then raise exception 'INVALID_SETTING'; end if;
  if jsonb_typeof(new.value) is distinct from jsonb_typeof(old.value) then raise exception 'INVALID_SETTING'; end if;

  if jsonb_typeof(new.value) = 'number' then
    v_num := (new.value #>> '{}')::numeric;
    select b.lo, b.hi into v_min, v_max from (values
      ('quota.free_daily', 0, 20), ('quota.bizzplus_daily', 1, 50), ('quota.credit_validity_days', 1, 365),
      ('quota.post_expiry_days', 1, 7), ('quota.founder_limit', 0, 100000), ('quota.referral_bonus', 0, 50),
      ('moderation.auto_hide_threshold', 2, 100), ('showcase.max_items', 1, 100)
    ) as b(key, lo, hi) where b.key = new.key;
    if v_num <> trunc(v_num) or v_num < coalesce(v_min, 0) or v_num > coalesce(v_max, 100000) then raise exception 'INVALID_SETTING_VALUE'; end if;
  elsif jsonb_typeof(new.value) = 'object' then
    -- a price: only the text shown in the app can change here; the amount charged is set in the stores
    if (new.value - 'display') is distinct from (old.value - 'display') then raise exception 'INVALID_SETTING'; end if;
    if jsonb_typeof(new.value->'display') is distinct from 'string' or char_length(btrim(new.value->>'display')) not between 1 and 24 then raise exception 'INVALID_SETTING_VALUE'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

update public.app_settings
   set value = '7'::jsonb, description = 'Durée de vie d''une publication (jours, 7 au plus)'
 where key = 'quota.post_expiry_days';

update public.posts
   set expires_at = now() + interval '7 days'
 where not is_showcase and deleted_at is null and status <> 'expired' and expires_at > now() + interval '7 days';
