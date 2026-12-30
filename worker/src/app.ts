import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { createAnalyticsRoutes } from './routes/analytics';
import { createAuthRoutes } from './routes/auth';
import { createHealthRoutes } from './routes/health';
import { createItemsRoutes } from './routes/items';
import { createRequestsRoutes } from './routes/requests';
import type { AppEnv, SupabaseClientFactory } from './types/env';
import { logError } from './utils/logger';

export interface CreateAppOptions {
  supabaseClientFactory?: SupabaseClientFactory;
}

/**
 * Creates the Hono application for lendNborrow API routes with structured error
 * logging and optional per-request Supabase factory injection for testing.
 */
export function createApp(options: CreateAppOptions = {}): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  if (options.supabaseClientFactory) {
    const factory = options.supabaseClientFactory;
    app.use('*', async (c, next) => {
      c.set('supabaseClientFactory', factory);
      await next();
    });
  }

  app.route('/api/health', createHealthRoutes());
  app.route('/api/auth', createAuthRoutes());
  app.route('/api/items', createItemsRoutes());
  app.route('/api/requests', createRequestsRoutes());
  app.route('/api/analytics', createAnalyticsRoutes());

  app.all('/api/*', (c) => {
    const url = new URL(c.req.url);
    const requestPath = `${url.pathname}${url.search}`;
    return c.json(
      {
        error: `API route not found: ${c.req.method} ${requestPath}`,
      },
      404
    );
  });

  app.onError((err, c) => {
    const status = err instanceof HTTPException ? err.status : 500;
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'An unexpected server error occurred.';
    const url = new URL(c.req.url);

    logError({
      event: 'unhandled_error',
      method: c.req.method,
      path: `${url.pathname}${url.search}`,
      status,
      message,
      stack: err instanceof Error ? err.stack : undefined,
    });

    return c.json({ error: message }, status);
  });

  return app;
}
