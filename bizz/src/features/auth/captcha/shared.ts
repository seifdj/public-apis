import type { ReactNode } from 'react';

import { env } from '@/lib/env';

/**
 * hCaptcha in front of the SMS code request (anti « SMS pumping »). Off until `EXPO_PUBLIC_HCAPTCHA_SITE_KEY`
 * is set; Supabase must then have captcha switched on with the matching secret.
 */
export const captchaSiteKey = env.hcaptchaSiteKey;

/**
 * `undefined`: captcha not configured, send without a token. `null`: the person closed the challenge.
 * A string: the token for `signInWithOtp`. Throws a `captcha_failed` error when hCaptcha fails.
 */
export type CaptchaResult = string | null | undefined;

export interface UseCaptcha {
  /** Mount once in the screen (native: the challenge modal; web: nothing). */
  captchaElement: ReactNode;
  getCaptchaToken: () => Promise<CaptchaResult>;
}

export function captchaError(detail: unknown): Error {
  return Object.assign(new Error(`captcha: ${String(detail)}`), { code: 'captcha_failed' });
}

export const HCAPTCHA_API = 'https://js.hcaptcha.com/1/api.js?render=explicit&hl=fr';
