import { unregisterPush } from '@/features/notifications/usePushNotifications';
import * as AppleAuthentication from 'expo-apple-authentication';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { cleanEmail } from '@/lib/credentials';
import { env, isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

/** `link` = an already signed-in account (Apple / Google) adds and verifies its phone number. */
export type PhoneFlow = 'signin' | 'link';

function assertConfigured() {
  if (!isSupabaseConfigured) throw new Error('notConfigured');
}

/** `captchaToken`: required by Supabase for a sign-in code once captcha is on (not for `link`, already signed in). */
export async function sendPhoneCode(phoneE164: string, flow: PhoneFlow, captchaToken?: string): Promise<void> {
  assertConfigured();
  if (flow === 'link') {
    const { error } = await supabase.auth.updateUser({ phone: phoneE164 });
    if (error) throw error;
    return;
  }
  const { error } = await supabase.auth.signInWithOtp({ phone: phoneE164, options: { channel: 'sms', captchaToken } });
  if (error) throw error;
}

export async function verifyPhoneCode(phoneE164: string, token: string, flow: PhoneFlow): Promise<void> {
  assertConfigured();
  const { error } = await supabase.auth.verifyOtp({ phone: phoneE164, token, type: flow === 'link' ? 'phone_change' : 'sms' });
  if (error) throw error;
  // The JWT carries `phone_verified`: refresh so the new claim is available at once.
  if (flow === 'link') await supabase.auth.refreshSession();
}

// ---- e-mail and password ----

/** Where the links of our e-mails come back: the app, on `auth/link`, which finishes the sign-in. */
const emailLink = (): string => Linking.createURL('auth/link');

/** 'confirm': an e-mail was sent and must be opened first. 'exists': this address already has an account. */
export type SignUpResult = 'signed_in' | 'confirm' | 'exists';

export async function signUpWithEmail(email: string, password: string): Promise<SignUpResult> {
  assertConfigured();
  const { data, error } = await supabase.auth.signUp({ email: cleanEmail(email), password, options: { emailRedirectTo: emailLink() } });
  if (error) throw error;
  if (data.session) return 'signed_in';
  // for an address that already has an account, the server answers like for a new one but with no identity, and sends nothing
  if (data.user && (data.user.identities ?? []).length === 0) return 'exists';
  return 'confirm';
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail(email), password });
  if (error) throw error;
}

export async function resendConfirmation(email: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.auth.resend({ type: 'signup', email: cleanEmail(email), options: { emailRedirectTo: emailLink() } });
  if (error) throw error;
}

/** Sends the « nouveau mot de passe » link. The server answers the same whether the address has an account or not. */
export async function requestPasswordReset(email: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail(email), { redirectTo: emailLink() });
  if (error) throw error;
}

/**
 * Finishes what a link of our e-mails started (confirming an address, choosing a new password): the `code` it
 * carries is exchanged for a session. 'recovery': the person must now choose a password. The exchange only works
 * on the phone that asked for the e-mail.
 */
export async function completeEmailLink(code: string): Promise<'recovery' | 'signed_in'> {
  assertConfigured();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) throw error;
  return (data as { redirectType?: string | null }).redirectType === 'PASSWORD_RECOVERY' ? 'recovery' : 'signed_in';
}

export async function setNewPassword(password: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

// ---- Apple and Google ----

export interface SocialProviders {
  apple: boolean;
  google: boolean;
}

/**
 * Apple and Google as switched on in Supabase (public `/auth/v1/settings`). A button is only shown for
 * a provider the server accepts, so a provider not set up yet never leads to an error page; switching it
 * on in Supabase is enough to make its button appear.
 */
export async function fetchSocialProviders(): Promise<SocialProviders> {
  if (!isSupabaseConfigured) return { apple: false, google: false };
  const res = await fetch(`${env.supabaseUrl}/auth/v1/settings`, { headers: { apikey: env.supabaseAnonKey } });
  if (!res.ok) throw new Error(`auth settings: ${res.status}`);
  const body = (await res.json()) as { external?: Record<string, boolean> };
  return { apple: body.external?.apple === true, google: body.external?.google === true };
}

export async function isAppleSignInAvailable(): Promise<boolean> {
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

/** Returns false when the user closed the Apple sheet. */
export async function signInWithApple(): Promise<boolean> {
  assertConfigured();
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
    if (!credential.identityToken) throw new Error('Apple did not return an identity token');
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken });
    if (error) throw error;
    return true;
  } catch (e) {
    if (e && typeof e === 'object' && 'code' in e && (e as { code: unknown }).code === 'ERR_REQUEST_CANCELED') return false;
    throw e;
  }
}

/**
 * Where Google sign-in comes back. In Expo Go the address holds the computer's IP (exp://192.168.x.x:8081/--/…),
 * which Supabase always refuses (it then sends people to `bizz://`, which Expo Go cannot open). On iOS the
 * sign-in sheet only watches the `exp` scheme, so a loopback address comes back to the app just as well, and
 * Supabase accepts it. Real builds use `bizz://auth/callback`.
 */
function googleRedirectUrl(): string {
  const url = Linking.createURL('auth/callback');
  if (Platform.OS === 'ios' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return url.replace(/^exp:\/\/[^/]+/, 'exp://127.0.0.1:8081');
  }
  return url;
}

/** OAuth in the system browser (PKCE). Returns false when the user closed the browser. */
export async function signInWithGoogle(): Promise<boolean> {
  assertConfigured();
  const redirectTo = googleRedirectUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  if (!data.url) throw new Error('No OAuth URL returned');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;

  const { queryParams } = Linking.parse(result.url);
  const code = typeof queryParams?.code === 'string' ? queryParams.code : null;
  if (!code) {
    const description = typeof queryParams?.error_description === 'string' ? queryParams.error_description : 'OAuth callback without code';
    throw new Error(description);
  }
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  return true;
}

export async function signOut(): Promise<void> {
  await unregisterPush().catch(() => {});
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
