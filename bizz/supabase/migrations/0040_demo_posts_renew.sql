-- 0040_demo_posts_renew.sql — The demo publications stay online during the tests (owner's request, 2026-12-05).
--
-- Since 0039 a publication lives 7 days, so the 150 demo publications would all expire on 2026-12-12 and
-- leave the feed empty. Once a day, the demo publications that are still online get 7 days again.
-- Only the demo accounts are touched (seed: emails demo…@bizz.test). When they are deleted before the
-- launch (see supabase/seed/demo.sql), the job finds nothing and does nothing.

create or replace function private.renew_demo_posts() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  update public.posts p
     set expires_at = now() + interval '7 days'
    from auth.users u
   where u.id = p.author_id
     and u.email like 'demo%@bizz.test'
     and not p.is_showcase
     and p.deleted_at is null
     and p.status <> 'expired'
     and p.expires_at > now()
     and p.expires_at < now() + interval '6 days';
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke execute on function private.renew_demo_posts() from public, anon, authenticated;

update public.posts p
   set expires_at = now() + interval '7 days'
  from auth.users u
 where u.id = p.author_id and u.email like 'demo%@bizz.test'
   and not p.is_showcase and p.deleted_at is null and p.status <> 'expired' and p.expires_at > now();

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-renew-demo-posts', '17 3 * * *', 'select private.renew_demo_posts()');
  end if;
end $$;
