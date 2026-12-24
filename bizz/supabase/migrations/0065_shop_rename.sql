-- 0065: a shop can change its identifier (2026-12-24).
--
-- The identifier of a shop (@sweetcakes, the end of its link) was the username of whoever opened it, for ever:
-- « Lina Coiffure » could keep @sarah_cakes. The owner can now change it.
--
--   * Same rules as a username: 3 to 24 letters, digits or underscores, not a reserved word.
--   * Free means: no other shop has it, no other person has it as a username (that person could not open a shop),
--     and no other shop had it before.
--   * At most once every 30 days.
--   * The old identifier keeps leading to the shop: links already shared and notifications already sent still open.

alter table public.shops add column slug_changed_at timestamptz;

create table public.shop_slug_history (
  slug       extensions.citext primary key,
  shop_id    uuid not null references public.shops(id) on delete cascade,
  changed_at timestamptz not null default now()
);
create index shop_slug_history_shop on public.shop_slug_history (shop_id);
alter table public.shop_slug_history enable row level security;
grant select on public.shop_slug_history to authenticated;
-- public, like the identifiers themselves: an old link must find its shop
create policy shop_slug_history_select on public.shop_slug_history for select to authenticated using (true);

/** Can my shop take this identifier? False for mine as it is now: nothing would change. */
create or replace function public.is_shop_slug_available(p_slug text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.normalize_username(p_slug) ~ '^[a-z0-9_]{3,24}$'
     and not private.username_is_reserved(private.normalize_username(p_slug))
     and not exists (select 1 from public.shops s where s.slug operator(extensions.=) private.normalize_username(p_slug)::extensions.citext)
     and not exists (select 1 from public.profiles p
                      where p.username operator(extensions.=) private.normalize_username(p_slug)::extensions.citext and p.id <> (select auth.uid()))
     and not exists (select 1 from public.shop_slug_history h join public.shops s on s.id = h.shop_id
                      where h.slug operator(extensions.=) private.normalize_username(p_slug)::extensions.citext and s.owner_id <> (select auth.uid()))
$$;

create or replace function public.rename_shop(p_slug text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_slug text := private.normalize_username(p_slug);
  v_shop public.shops;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_shop from public.shops s where s.owner_id = v_uid and s.deleted_at is null for update;
  if not found then raise exception 'SHOP_NOT_FOUND'; end if;
  if v_shop.slug::text = v_slug then return v_slug; end if;
  if v_slug !~ '^[a-z0-9_]{3,24}$' or private.username_is_reserved(v_slug) then raise exception 'INVALID_USERNAME'; end if;
  if not public.is_shop_slug_available(v_slug) then raise exception 'USERNAME_TAKEN'; end if;
  if v_shop.slug_changed_at is not null and v_shop.slug_changed_at > now() - interval '30 days' then raise exception 'SLUG_CHANGED_RECENTLY'; end if;

  -- taking back an identifier the shop had before: it is no longer « old »
  delete from public.shop_slug_history h where h.slug operator(extensions.=) v_slug::extensions.citext and h.shop_id = v_shop.id;
  insert into public.shop_slug_history (slug, shop_id) values (v_shop.slug, v_shop.id)
    on conflict (slug) do update set shop_id = excluded.shop_id, changed_at = now();
  update public.shops set slug = v_slug::extensions.citext, slug_changed_at = now() where id = v_shop.id;
  return v_slug;
end $$;

revoke all on function public.is_shop_slug_available(text), public.rename_shop(text) from public, anon;
grant execute on function public.is_shop_slug_available(text), public.rename_shop(text) to authenticated;
