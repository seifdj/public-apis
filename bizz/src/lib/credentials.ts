/**
 * E-mail and password sign-in (2026-12-25): what the forms check before asking the server, and what the server's
 * answers mean. The server (Supabase Auth) is the reference; these rules only save a round trip.
 */
export const PASSWORD_MIN = 8;

/** What the person typed, as the server stores it: no spaces around, lower case. */
export const cleanEmail = (input: string): string => input.trim().toLowerCase();

/** One @, something before, a dot after: enough to catch a typo, not to judge an address. */
export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail(input));
}

export type PasswordProblem = 'short' | 'spaces' | null;

/** Why a new password is refused, before the server is asked. */
export function passwordProblem(password: string): PasswordProblem {
  if (password.length < PASSWORD_MIN) return 'short';
  if (password.trim() !== password) return 'spaces';
  return null;
}

/** The answers of the sign-in server the forms know how to explain. Anything else: 'unknown'. */
export type AuthProblem = 'invalid_credentials' | 'email_not_confirmed' | 'email_exists' | 'email_invalid' | 'email_not_open' | 'weak_password' | 'same_password' | 'too_many' | 'link_expired' | 'unknown';

const BY_CODE: Record<string, AuthProblem> = {
  invalid_credentials: 'invalid_credentials',
  email_not_confirmed: 'email_not_confirmed',
  user_already_exists: 'email_exists',
  email_exists: 'email_exists',
  email_address_invalid: 'email_invalid',
  validation_failed: 'email_invalid',
  // the project sends its e-mails itself only once a sender is set up; until then the server refuses new addresses
  email_address_not_authorized: 'email_not_open',
  email_provider_disabled: 'email_not_open',
  signup_disabled: 'email_not_open',
  weak_password: 'weak_password',
  same_password: 'same_password',
  over_email_send_rate_limit: 'too_many',
  over_request_rate_limit: 'too_many',
  otp_expired: 'link_expired',
  flow_state_expired: 'link_expired',
  flow_state_not_found: 'link_expired',
  bad_code_verifier: 'link_expired',
};

/** Reads an error thrown by the sign-in client: its `code` first, then its English message (older answers have no code). */
export function authProblem(error: unknown): AuthProblem {
  const e = (error && typeof error === 'object' ? error : {}) as { code?: unknown; message?: unknown; status?: unknown };
  if (typeof e.code === 'string' && BY_CODE[e.code]) return BY_CODE[e.code]!;
  const message = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  if (message.includes('invalid login credentials')) return 'invalid_credentials';
  if (message.includes('email not confirmed')) return 'email_not_confirmed';
  if (message.includes('already registered')) return 'email_exists';
  if (message.includes('not authorized')) return 'email_not_open';
  if (message.includes('rate limit') || e.status === 429) return 'too_many';
  if (message.includes('code verifier') || message.includes('expired')) return 'link_expired';
  return 'unknown';
}
