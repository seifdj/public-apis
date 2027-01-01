/** Public environment, read from EXPO_PUBLIC_* at build time. */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  /** hCaptcha site key (public). Empty = no captcha before the SMS code. */
  hcaptchaSiteKey: process.env.EXPO_PUBLIC_HCAPTCHA_SITE_KEY ?? '',
  appEnv: (process.env.APP_ENV ?? 'development') as 'development' | 'preview' | 'production',
} as const;

/** The values of .env.example ("xxxx") count as missing: the app then says the .env file is not filled in. */
const placeholder = (value: string) => value.length === 0 || /xxxx/.test(value);

export const isSupabaseConfigured = !placeholder(env.supabaseUrl) && !placeholder(env.supabaseAnonKey);
