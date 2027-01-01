-- 0070: a seller is told when someone follows the shop.
--
-- The `follow` kind has been in the enum since 0016 and was never written. The owner asked for it
-- (2027-01-01): a new follower is the signal a seller likes most, and until now it only moved a counter.
--
-- Rules:
--   * nobody is told about their own follow, nor about someone they blocked or who blocked them;
--   * following, leaving and following again tells the seller once a week at most per person;
--   * a paused, suspended or deleted shop is told nothing;
--   * the notification must never stop the follow: any failure here is swallowed.

create function private.follows_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_slug  text;
  v_name  text;
begin
  select s.owner_id, s.slug::text into v_owner, v_slug
    from public.shops s
   where s.id = new.shop_id and s.status = 'active' and s.deleted_at is null;
  if v_owner is null or v_owner = new.follower_id then return null; end if;
  if private.is_blocked_between(new.follower_id, v_owner) then return null; end if;
  if exists (select 1 from public.notifications n
              where n.user_id = v_owner and n.kind = 'follow'
                and n.data ->> 'follower_id' = new.follower_id::text
                and n.created_at > now() - interval '7 days') then
    return null;
  end if;
  select coalesce(nullif(trim(p.display_name), ''), p.username::text) into v_name
    from public.profiles p where p.id = new.follower_id;
  insert into public.notifications (user_id, kind, title, body, data)
  values (v_owner, 'follow', 'Nouvel abonné', coalesce(v_name, 'Quelqu’un') || ' suit ta boutique.',
          jsonb_build_object('follower', true, 'follower_id', new.follower_id, 'shop_slug', v_slug));
  return null;
exception when others then
  return null;
end $$;

create trigger follows_notify after insert on public.follows
  for each row execute function private.follows_notify();

revoke execute on all functions in schema private from public, anon;
