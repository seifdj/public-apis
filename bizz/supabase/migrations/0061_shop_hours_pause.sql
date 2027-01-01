-- 0061: a shop says when it is open, and can pause (2026-12-24).
--
-- Two things a shop page could not say:
--   * its opening hours: one range per day, « 09:00 » to « 19:00 » (a closing time before the opening time is
--     after midnight: a snack open from 18:00 to 01:00). A day that is not listed is closed; null: not said.
--   * that it is paused (holidays, too many orders), with or without a date of return. The page stays visible and
--     says so; nothing is hidden, the seller can still answer. The pause ends by itself on the day of return.
--
-- The app reads both and shows « Ouvert », « Fermé » or « En pause » on the shop page. The search does not filter
-- on them yet.

alter table public.shops
  add column hours jsonb,
  add column paused_at timestamptz,
  add column back_on date,
  add constraint shops_back_needs_pause check (back_on is null or paused_at is not null);
grant update (hours, paused_at, back_on) on public.shops to authenticated;

comment on column public.shops.hours is 'Opening hours: {"mon":["09:00","19:00"], ...}. A missing day is closed. Null: the shop did not say.';
comment on column public.shops.paused_at is 'When the seller paused the shop. Null: not paused.';
comment on column public.shops.back_on is 'The day the shop is back (Paris). Null with a pause: no date given.';

create or replace function private.check_shop_hours() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.hours is not null and (
       jsonb_typeof(new.hours) <> 'object'
       or exists (
         select 1 from jsonb_each(new.hours) e
          where e.key not in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')
             or jsonb_typeof(e.value) <> 'array'
             or jsonb_array_length(e.value) <> 2
             or coalesce(e.value ->> 0, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
             or coalesce(e.value ->> 1, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
             or (e.value ->> 0) = (e.value ->> 1))) then
    raise exception 'INVALID_HOURS';
  end if;
  -- an empty week says nothing: stored as « not said »
  if new.hours = '{}'::jsonb then new.hours := null; end if;
  return new;
end $$;
revoke execute on function private.check_shop_hours() from public, anon, authenticated;
create trigger shops_check_hours before insert or update of hours on public.shops
  for each row execute function private.check_shop_hours();
