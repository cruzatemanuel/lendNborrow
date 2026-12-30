import type { WorkerEnv } from '../types/env';

/**
 * Resolved per-request Worker configuration derived from Cloudflare bindings/secrets.
 */
export interface WorkerConfig {
  isSupabaseConfigured: boolean;
  missingVars: string[];
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  storageBucket: string;
  allowedEmailDomain: string;
  googleAuthEnabled: boolean;
  appBaseUrl: string;
}

function isPlaceholder(val: unknown): boolean {
  if (!val || typeof val !== 'string') return true;
  const trimmed = val.trim();
  return (
    trimmed === '' ||
    trimmed.startsWith('YOUR_') ||
    trimmed.startsWith('CHANGE_ME_') ||
    trimmed === 'https://your-project-ref.supabase.co' ||
    trimmed.includes('xxxxx')
  );
}

/**
 * Parses and validates Worker environment bindings/secrets for the current request.
 * Falls back `appBaseUrl` to the incoming request origin when `APP_BASE_URL` is
 * unset or contains a placeholder.
 */
export function getWorkerConfig(env: WorkerEnv, requestUrl: string): WorkerConfig {
  const supabaseUrl = (env.SUPABASE_URL ?? '').trim();
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY ?? '').trim();
  const supabaseServiceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  const missingVars: string[] = [];
  if (isPlaceholder(supabaseUrl)) missingVars.push('SUPABASE_URL');
  if (isPlaceholder(supabaseAnonKey)) missingVars.push('SUPABASE_ANON_KEY');
  if (isPlaceholder(supabaseServiceRoleKey)) missingVars.push('SUPABASE_SERVICE_ROLE_KEY');

  const appBaseUrl = !isPlaceholder(env.APP_BASE_URL)
    ? env.APP_BASE_URL!.trim().replace(/\/+$/, '')
    : new URL(requestUrl).origin;

  const storageBucket = !isPlaceholder(env.SUPABASE_STORAGE_BUCKET)
    ? env.SUPABASE_STORAGE_BUCKET.trim()
    : 'item-images';

  const allowedEmailDomain = !isPlaceholder(env.ALLOWED_EMAIL_DOMAIN)
    ? env.ALLOWED_EMAIL_DOMAIN.trim()
    : '@g.batstate-u.edu.ph';

  const googleAuthEnabled =
    String(env.GOOGLE_AUTH_ENABLED ?? '').trim().toLowerCase() === 'true';

  return {
    isSupabaseConfigured: missingVars.length === 0,
    missingVars,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    storageBucket,
    allowedEmailDomain,
    googleAuthEnabled,
    appBaseUrl,
  };
}
