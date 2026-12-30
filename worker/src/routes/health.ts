import { Hono } from 'hono';
import { resolveSupabaseClients } from '../services/supabase';
import type { AppEnv } from '../types/env';
import { logError } from '../utils/logger';

/**
 * Creates the `/api/health` router probing Supabase connectivity per request.
 */
export function createHealthRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/', async (c) => {
    const clients = resolveSupabaseClients(c);
    if (!clients) {
      return c.json(
        {
          ok: false,
          supabase: 'not configured',
        },
        503
      );
    }

    try {
      const { error } = await clients.supabaseAdmin.from('profiles').select('id').limit(1);
      if (error && error.code !== 'PGRST116') {
        logError({
          event: 'health_probe_failed',
          code: error.code,
          message: error.message,
        });
        return c.json(
          {
            ok: false,
            supabase: 'connection error',
            message: error.message,
          },
          503
        );
      }

      return c.json(
        {
          ok: true,
          supabase: 'connected',
        },
        200
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logError({
        event: 'health_probe_exception',
        message,
      });
      return c.json(
        {
          ok: false,
          supabase: 'unreachable',
          message,
        },
        503
      );
    }
  });

  return router;
}
