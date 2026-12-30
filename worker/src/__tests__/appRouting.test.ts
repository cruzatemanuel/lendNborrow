import { HTTPException } from 'hono/http-exception';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import workerDefault, { app as workerApp } from '../index';
import type { SupabaseClientFactory, WorkerEnv } from '../types/env';

function makeEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    ALLOWED_EMAIL_DOMAIN: '@g.batstate-u.edu.ph',
    SUPABASE_STORAGE_BUCKET: 'item-images',
    GOOGLE_AUTH_ENABLED: 'false',
    ...overrides,
  };
}

function createConnectedMockFactory(): SupabaseClientFactory {
  return () => {
    const emptyQueryResult = Promise.resolve({ data: [], error: null, count: 0 });
    const queryBuilder: Record<string, unknown> = {
      select: vi.fn(() => queryBuilder),
      eq: vi.fn(() => queryBuilder),
      neq: vi.fn(() => queryBuilder),
      in: vi.fn(() => queryBuilder),
      or: vi.fn(() => queryBuilder),
      order: vi.fn(() => queryBuilder),
      range: vi.fn(() => emptyQueryResult),
      limit: vi.fn(() => emptyQueryResult),
      then: (
        onFulfilled?: (value: { data: unknown[]; error: null; count: number }) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) => emptyQueryResult.then(onFulfilled, onRejected),
    };

    const mockClient = {
      from: vi.fn(() => queryBuilder),
      auth: {
        getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
      },
    };

    return {
      supabaseAdmin: mockClient as never,
      supabaseAnon: mockClient as never,
    };
  };
}

describe('Hono Worker app entrypoint & routing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 404 JSON for unmatched /api/* routes including method and path/query', async () => {
    const app = createApp();

    const getRes = await app.request('http://localhost/api/nonexistent', {}, makeEnv());
    expect(getRes.status).toBe(404);
    expect(await getRes.json()).toEqual({
      error: 'API route not found: GET /api/nonexistent',
    });

    const postRes = await app.request(
      'http://localhost/api/nonexistent?foo=bar',
      { method: 'POST' },
      makeEnv()
    );
    expect(postRes.status).toBe(404);
    expect(await postRes.json()).toEqual({
      error: 'API route not found: POST /api/nonexistent?foo=bar',
    });
  });

  it('handles unhandled exceptions with 500 JSON and structured JSON console.error logging', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const throwingFactory: SupabaseClientFactory = () => {
      throw new Error('Unexpected factory explosion');
    };

    const app = createApp({ supabaseClientFactory: throwingFactory });
    const res = await app.request('http://localhost/api/health', {}, makeEnv());

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: 'An unexpected server error occurred.',
    });

    expect(errorSpy).toHaveBeenCalledTimes(1);
    const loggedRaw = errorSpy.mock.calls[0]?.[0];
    expect(typeof loggedRaw).toBe('string');
    const parsed = JSON.parse(String(loggedRaw));
    expect(parsed.level).toBe('error');
    expect(parsed.message).toBe('Unexpected factory explosion');
    expect(parsed.status).toBe(500);
  });

  it('masks 500 HTTPException messages and returns custom err.res when present', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const secret500Factory: SupabaseClientFactory = () => {
      throw new HTTPException(500, { message: 'secret internal db string' });
    };

    const app500 = createApp({ supabaseClientFactory: secret500Factory });
    const res500 = await app500.request('http://localhost/api/health', {}, makeEnv());
    expect(res500.status).toBe(500);
    expect(await res500.json()).toEqual({
      error: 'An unexpected server error occurred.',
    });

    const customResFactory: SupabaseClientFactory = () => {
      throw new HTTPException(429, {
        res: new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        }),
      });
    };
    const appCustom = createApp({ supabaseClientFactory: customResFactory });
    const resCustom = await appCustom.request('http://localhost/api/health', {}, makeEnv());
    expect(resCustom.status).toBe(429);
    expect(await resCustom.json()).toEqual({ error: 'Rate limit exceeded' });

    errorSpy.mockRestore();
  });

  it('respects HTTPException status codes in the global error handler', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const httpExceptionFactory: SupabaseClientFactory = () => {
      throw new HTTPException(418, { message: 'Short and stout' });
    };

    const app = createApp({ supabaseClientFactory: httpExceptionFactory });
    const res = await app.request('http://localhost/api/health', {}, makeEnv());

    expect(res.status).toBe(418);
    expect(await res.json()).toEqual({
      error: 'Short and stout',
    });

    expect(errorSpy).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(String(errorSpy.mock.calls[0]?.[0]));
    expect(parsed.level).toBe('error');
    expect(parsed.status).toBe(418);
    expect(parsed.message).toBe('Short and stout');
  });

  it('mounts all 5 API route prefixes (/api/health, /api/auth, /api/items, /api/requests, /api/analytics)', async () => {
    const app = createApp({ supabaseClientFactory: createConnectedMockFactory() });
    const env = makeEnv({
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    });

    const healthRes = await app.request('http://localhost/api/health', {}, env);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ ok: true, supabase: 'connected' });

    const authConfigRes = await app.request('http://localhost/api/auth/config', {}, env);
    expect(authConfigRes.status).toBe(200);
    expect(await authConfigRes.json()).toEqual({
      googleAuthEnabled: false,
      allowedEmailDomain: '@g.batstate-u.edu.ph',
      configured: true,
    });

    const itemsRes = await app.request('http://localhost/api/items', {}, env);
    expect(itemsRes.status).toBe(200);
    const itemsBody = (await itemsRes.json()) as { items: unknown[]; pagination: unknown };
    expect(Array.isArray(itemsBody.items)).toBe(true);

    const requestsMineRes = await app.request('http://localhost/api/requests/mine', {}, env);
    expect(requestsMineRes.status).toBe(401);
    expect(await requestsMineRes.json()).toEqual({
      error: 'Authentication required. Please sign in.',
    });

    const analyticsRes = await app.request('http://localhost/api/analytics/community', {}, env);
    expect(analyticsRes.status).toBe(200);
    expect(await analyticsRes.json()).toEqual({
      topCategories: [],
      collegeActivity: [],
    });
  });

  it('exports the Cloudflare Worker entrypoint from index.ts', async () => {
    expect(workerDefault).toBe(workerApp);
    expect(typeof workerDefault.fetch).toBe('function');

    const res = await workerDefault.request('http://localhost/api/auth/config', {}, makeEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      googleAuthEnabled: false,
      allowedEmailDomain: '@g.batstate-u.edu.ph',
      configured: false,
    });
  });
});
