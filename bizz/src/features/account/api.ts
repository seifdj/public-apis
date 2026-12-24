import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { ActiveMode, City, PostType, Profile, Shop } from '@/lib/database.types';
import type { ShopDelivery } from '@/lib/delivery';
import { supabase } from '@/lib/supabase';

export async function fetchMyProfile(): Promise<Profile | null> {
  const { data, error } = await supabase.rpc('get_my_profile');
  if (error) throw error;
  return data?.[0] ?? null;
}

/** `features.sms`: while false, publishing needs no verified phone and « Vérifier mon numéro » is hidden. */
export async function fetchSmsEnabled(): Promise<boolean> {
  const { data, error } = await supabase.from('app_settings').select('value').eq('key', 'features.sms').maybeSingle();
  if (error) throw error;
  return data?.value === true;
}

export async function fetchMyShop(userId: string): Promise<Shop | null> {
  const { data, error } = await supabase.from('shops').select('*').eq('owner_id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

export type CityLite = Pick<City, 'id' | 'name' | 'department' | 'postal_codes'>;

/** A search result also says which commune an arrondissement belongs to (Paris, Lyon, Marseille). */
export type CityResult = CityLite & { parent_id: number | null };

/** The place nearest to a position: an arrondissement in Paris, Lyon and Marseille. Null when nothing is within 50 km. */
export async function nearestCity(coords: { lat: number; lng: number }): Promise<CityLite | null> {
  const { data, error } = await supabase.rpc('nearest_city', { p_lat: coords.lat, p_lng: coords.lng });
  if (error) throw error;
  const city = data?.[0];
  return city ? { id: city.id, name: city.name, department: city.department, postal_codes: city.postal_codes } : null;
}

/** A commune is directly followed by its arrondissements, so the limit leaves room for Paris and its 20. */
export async function searchCities(q: string): Promise<CityResult[]> {
  const { data, error } = await supabase.rpc('search_cities', { q, max_results: 30 });
  if (error) throw error;
  return (data ?? []).map(({ id, name, department, postal_codes, parent_id }) => ({ id, name, department, postal_codes, parent_id }));
}

export async function fetchCity(cityId: number): Promise<CityLite | null> {
  const { data, error } = await supabase.from('cities').select('id, name, department, postal_codes').eq('id', cityId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_username_available', { p_username: username });
  if (error) throw error;
  return data === true;
}

export interface CompleteProfileInput {
  username: string;
  displayName: string;
  cityId: number;
  avatarUrl?: string | null;
}

export async function completeProfile(input: CompleteProfileInput): Promise<void> {
  const { error } = await supabase.rpc('complete_profile', {
    p_username: input.username,
    p_display_name: input.displayName,
    p_city_id: input.cityId,
    ...(input.avatarUrl ? { p_avatar_url: input.avatarUrl } : {}),
  });
  if (error) throw error;
}

export interface OpenShopInput {
  name: string;
  bio?: string;
  cityId?: number;
  instagram?: string;
  snapchat?: string;
  tiktok?: string;
  whatsapp?: string;
  /** What the shop offers (at least one). */
  website?: string;
  offerTypes: PostType[];
  /** Hand-over and payment options, written right after the shop is created. */
  options?: ShopDelivery & { payment_methods: string[] };
}

export async function openShop(input: OpenShopInput): Promise<string> {
  const { data, error } = await supabase.rpc('open_shop', {
    p_name: input.name,
    ...(input.bio ? { p_bio: input.bio } : {}),
    ...(input.cityId ? { p_city_id: input.cityId } : {}),
    ...(input.instagram ? { p_instagram: input.instagram } : {}),
    ...(input.snapchat ? { p_snapchat: input.snapchat } : {}),
    ...(input.tiktok ? { p_tiktok: input.tiktok } : {}),
    ...(input.whatsapp ? { p_whatsapp: input.whatsapp } : {}),
    p_offer_types: input.offerTypes,
  });
  if (error) throw error;
  // The shop exists from here on. These options are a plain update of its own columns: if it fails the
  // shop keeps the default (collected on the spot) and the seller sets it again from "Modifier".
  if (input.options) await supabase.from('shops').update(input.options).eq('id', data);
  // same for the website: refused or not, the seller can set it again from "Modifier"
  if (input.website) await supabase.rpc('set_shop_link', { p_url: input.website });
  // role changed: get a JWT with the new claims
  await supabase.auth.refreshSession();
  return data;
}

export async function setActiveMode(mode: ActiveMode): Promise<void> {
  const { error } = await supabase.rpc('set_active_mode', { p_mode: mode });
  if (error) throw error;
}

export async function requestAccountDeletion(): Promise<void> {
  const { error } = await supabase.rpc('request_account_deletion');
  if (error) throw error;
}

/** Everything the app keeps about the signed-in person (RGPD), as indented JSON text. */
export async function exportMyData(): Promise<string> {
  const { data, error } = await supabase.rpc('export_my_data');
  if (error) throw error;
  return JSON.stringify(data, null, 2);
}

export async function cancelAccountDeletion(): Promise<void> {
  const { error } = await supabase.rpc('cancel_account_deletion');
  if (error) throw error;
}

/** Resizes to 512 px JPEG and uploads to avatars/<uid>/avatar-<ts>.jpg. Returns the public URL. */
/** Shop cover: wide photo, stored next to the avatar (avatars/<user id>/cover-*.jpg). Returns its public URL. */
export async function uploadShopCover(userId: string, localUri: string): Promise<string> {
  const context = ImageManipulator.manipulate(localUri);
  context.resize({ width: 1280 });
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

  const response = await fetch(result.uri);
  const body = await response.arrayBuffer();
  const path = `${userId}/cover-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, body, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

export async function uploadAvatar(userId: string, localUri: string): Promise<string> {
  const context = ImageManipulator.manipulate(localUri);
  context.resize({ width: 512 });
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

  const response = await fetch(result.uri);
  const body = await response.arrayBuffer();
  const path = `${userId}/avatar-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, body, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

/** Can my shop take this identifier (0065)? False for the one it already has. */
export async function isShopSlugAvailable(slug: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_shop_slug_available', { p_slug: slug });
  if (error) throw error;
  return data === true;
}

/** Changes the identifier of my shop. The old one keeps leading to it. At most once every 30 days. */
export async function renameShop(slug: string): Promise<void> {
  const { error } = await supabase.rpc('rename_shop', { p_slug: slug });
  if (error) throw error;
}
