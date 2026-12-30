import { createClient } from '@supabase/supabase-js';
import type { Context } from 'hono';
import { defineMiddleware } from 'hono/handler';
import { getWorkerConfig } from '../config/env';
import type { AppEnv, SupabaseClients, WorkerEnv } from '../types/env';
import { logError } from '../utils/logger';

/**
 * Constructs per-request Supabase Admin and Anon clients from Worker bindings.
 * Returns `null` when Supabase credentials are missing/placeholders or initialization fails.
 */
export function createSupabaseClients(
  env: WorkerEnv,
  requestUrl: string
): SupabaseClients | null {
  const config = getWorkerConfig(env, requestUrl);
  if (!config.isSupabaseConfigured) {
    return null;
  }

  try {
    const supabaseAdmin = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const supabaseAnon = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    return { supabaseAdmin, supabaseAnon };
  } catch (err) {
    logError({
      event: 'supabase_init_failed',
      message: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

/**
 * Resolves the per-request Supabase client pair from Hono context, honoring an
 * optional `supabaseClientFactory` test hook without mutating module state.
 */
export function resolveSupabaseClients(c: Context<AppEnv>): SupabaseClients | null {
  const existingAdmin = c.get('supabaseAdmin');
  const existingAnon = c.get('supabaseAnon');
  if (existingAdmin && existingAnon) {
    return { supabaseAdmin: existingAdmin, supabaseAnon: existingAnon };
  }

  const factory = c.get('supabaseClientFactory');
  const clients = factory
    ? factory(c.env, c.req.url)
    : createSupabaseClients(c.env, c.req.url);

  if (clients) {
    c.set('supabaseAdmin', clients.supabaseAdmin);
    c.set('supabaseAnon', clients.supabaseAnon);
  }

  return clients;
}

/**
 * Middleware that guards routes requiring a configured Supabase backend.
 * Returns 503 with missing variable names when unconfigured, or attaches
 * `supabaseAdmin` and `supabaseAnon` to `c.var`.
 */
export const requireSupabase = defineMiddleware<AppEnv>(async (c, next) => {
  const clients = resolveSupabaseClients(c);
  if (!clients) {
    const { missingVars } = getWorkerConfig(c.env, c.req.url);
    return c.json(
      {
        error: 'Supabase is not configured. Please set real credentials in server/.env.',
        missing: missingVars,
      },
      503
    );
  }

  await next();
});
