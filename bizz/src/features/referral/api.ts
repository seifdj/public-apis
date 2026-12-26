import { supabase } from '@/lib/supabase';

/** My referral code, what it brought, and whether I can still enter someone else's. */
export interface MyReferral {
  code: string;
  /** Publications offered to each side. */
  bonus: number;
  invited: number;
  rewarded: number;
  credits_earned: number;
  /** Name of the seller whose code I entered, if any. */
  referrer: string | null;
  referrer_rewarded: boolean | null;
  can_apply: boolean;
}

export async function fetchMyReferral(): Promise<MyReferral> {
  const { data, error } = await supabase.rpc('my_referral');
  if (error) throw error;
  return data as unknown as MyReferral;
}

export async function applyReferral(code: string): Promise<void> {
  const { error } = await supabase.rpc('apply_referral', { p_code: code });
  if (error) throw error;
}

/** What people type: letters and digits only, upper case, eight characters. */
export function cleanReferralCode(input: string): string {
  return input
    .replace(/[^0-9a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 8);
}
