import type { SupabaseClient, User } from '@supabase/supabase-js';

/**
 * Worker runtime environment combining generated Cloudflare bindings
 * (`Cloudflare.Env`) with runtime secrets and optional deploy overrides.
 */
export type WorkerEnv = Cloudflare.Env & {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  APP_BASE_URL?: string;
  COOKIE_SECRET?: string;
};

/**
 * Student profile row from `public.profiles`.
 */
export interface StudentProfile {
  id: string;
  email: string;
  full_name: string;
  student_number: string;
  college: string;
  campus: string;
  contact?: string | null;
  verification_status: 'pending' | 'active' | 'suspended' | string;
  avatar_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

/**
 * Per-request Supabase client pair (admin service-role and anon).
 */
export interface SupabaseClients {
  supabaseAdmin: SupabaseClient;
  supabaseAnon: SupabaseClient;
}

/**
 * Optional factory injected into Hono context for unit testing without
 * mutating module-level state.
 */
export type SupabaseClientFactory = (
  env: WorkerEnv,
  requestUrl: string
) => SupabaseClients | null;

/**
 * Per-request Hono context variables attached by middleware.
 */
export interface AppVariables {
  supabaseAdmin?: SupabaseClient;
  supabaseAnon?: SupabaseClient;
  supabaseClientFactory?: SupabaseClientFactory;
  user?: User;
  profile?: StudentProfile;
}

/**
 * Shared Hono application environment type (`{ Bindings, Variables }`).
 */
export interface AppEnv {
  Bindings: WorkerEnv;
  Variables: AppVariables;
}
