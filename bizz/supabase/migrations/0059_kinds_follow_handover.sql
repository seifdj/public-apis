-- 0059: what a shop is follows how it works (2026-12-24).
--
-- A seller was asked the same thing twice: « Type de boutique » (a place to walk into, online, at the client's
-- home) on one screen, and « Retrait, livraison, colis » on another. The two could contradict each other: « à
-- domicile » with pickup only. The second is the one the seller keeps up to date and the page shows, so the first
-- is now read from it:
--   store  <- pickup        the client comes to the seller
--   home   <- delivery_km   the seller delivers, or travels, around its place
--   online <- ships         sent by parcel, or done from a distance
-- `kinds` stays a column: the directory and the search filter on it (0057). The app no longer writes it.

create or replace function private.sync_shop_kinds() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.kinds := array_remove(array[
    case when new.pickup then 'store' end,
    case when new.ships then 'online' end,
    case when new.delivery_km is not null then 'home' end
  ], null);
  return new;
end;
$$;
revoke all on function private.sync_shop_kinds() from public, anon, authenticated;

create trigger shops_sync_kinds before insert or update of pickup, delivery_km, ships, kinds on public.shops
  for each row execute function private.sync_shop_kinds();

-- every shop, once: the trigger rewrites `kinds` from the three columns
update public.shops set kinds = kinds;
