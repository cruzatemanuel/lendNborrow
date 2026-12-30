import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { getWorkerConfig } from '../config/env';
import { requireActiveVerifiedStudent, requireAuth } from '../middleware/auth';
import { createHealthRoutes } from '../routes/health';
import { createSupabaseClients, requireSupabase } from '../services/supabase';
import type { AppEnv, StudentProfile, SupabaseClientFactory, WorkerEnv } from '../types/env';
import { logError, logInfo } from '../utils/logger';

function makeEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    ALLOWED_EMAIL_DOMAIN: '@g.batstate-u.edu.ph',
    SUPABASE_STORAGE_BUCKET: 'item-images',
    GOOGLE_AUTH_ENABLED: 'false',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_ANON_KEY: 'anon-test-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-test-key',
    ...overrides,
  };
}

interface MockSupabaseOptions {
  healthError?: { code?: string; message: string } | null;
  healthThrows?: Error;
  authUser?: { id: string; email?: string } | null;
  authError?: { message: string } | null;
  authThrows?: Error;
  profile?: StudentProfile | null;
  profileError?: { message: string } | null;
}

function createMockFactory(options: MockSupabaseOptions = {}): {
  factory: SupabaseClientFactory;
  getUserMock: ReturnType<typeof vi.fn>;
} {
  const getUserMock = vi.fn(async () => {
    if (options.authThrows) {
      throw options.authThrows;
    }
    return {
      data: { user: options.authUser ?? null },
      error: options.authError ?? null,
    };
  });

  const limitMock = vi.fn(async () => {
    if (options.healthThrows) {
      throw options.healthThrows;
    }
    return {
      data: [],
      error: options.healthError ?? null,
    };
  });

  const singleMock = vi.fn(async () => ({
    data: options.profile ?? null,
    error: options.profileError ?? null,
  }));

  const fromMock = vi.fn((table: string) => {
    if (table === 'profiles') {
      return {
        select: vi.fn(() => ({
          limit: limitMock,
          eq: vi.fn(() => ({
            single: singleMock,
          })),
        })),
      };
    }
    throw new Error(`Unexpected table: ${table}`);
  });

  const mockAdmin = {
    auth: {
      getUser: getUserMock,
    },
    from: fromMock,
  };

  const mockAnon = {
    auth: {},
  };

  const factory: SupabaseClientFactory = () => ({
    supabaseAdmin: mockAdmin as unknown as ReturnType<SupabaseClientFactory> extends infer R
      ? R extends { supabaseAdmin: infer A }
        ? A
        : never
      : never,
    supabaseAnon: mockAnon as unknown as ReturnType<SupabaseClientFactory> extends infer R
      ? R extends { supabaseAnon: infer A }
        ? A
        : never
      : never,
  });

  return { factory, getUserMock };
}

function buildTestApp(factory?: SupabaseClientFactory) {
  const app = new Hono<AppEnv>();

  if (factory) {
    app.use('*', async (c, next) => {
      c.set('supabaseClientFactory', factory);
      await next();
    });
  }

  app.route('/api/health', createHealthRoutes());

  app.get('/api/test/supabase', requireSupabase, (c) => {
    return c.json({
      hasAdmin: Boolean(c.var.supabaseAdmin),
      hasAnon: Boolean(c.var.supabaseAnon),
    });
  });

  app.get('/api/test/auth', requireAuth, (c) => {
    return c.json({
      userId: c.var.user?.id,
      profileId: c.var.profile?.id,
    });
  });

  app.get('/api/test/verified', requireAuth, requireActiveVerifiedStudent, (c) => {
    return c.json({ ok: true, studentNumber: c.var.profile?.student_number });
  });

  app.get('/api/test/verified-only', requireActiveVerifiedStudent, (c) => {
    return c.json({ ok: true });
  });

  return app;
}

describe('Worker env config & structured logger', () => {
  it('detects missing and placeholder Supabase env vars', () => {
    const config = getWorkerConfig(
      makeEnv({
        SUPABASE_URL: 'YOUR_SUPABASE_URL',
        SUPABASE_ANON_KEY: '',
        SUPABASE_SERVICE_ROLE_KEY: 'CHANGE_ME_KEY',
      }),
      'https://lendnborrow.workers.dev/api/health'
    );

    expect(config.isSupabaseConfigured).toBe(false);
    expect(config.missingVars).toEqual([
      'SUPABASE_URL',
      'SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
    ]);
    expect(config.appBaseUrl).toBe('https://lendnborrow.workers.dev');
  });

  it('uses configured APP_BASE_URL and parses flags', () => {
    const defaultConfig = getWorkerConfig(
      makeEnv(),
      'http://localhost:8787/api/health'
    );
    expect(defaultConfig.googleAuthEnabled).toBe(false);
    expect(defaultConfig.appBaseUrl).toBe('http://localhost:8787');

    const envWithGoogleEnabled = makeEnv({
      APP_BASE_URL: 'https://campus.example.edu/',
    });
    // Simulate runtime secret/var override for GOOGLE_AUTH_ENABLED (literal "false" in cloudflare.config.ts)
    Reflect.set(envWithGoogleEnabled, 'GOOGLE_AUTH_ENABLED', 'true');
    const config = getWorkerConfig(
      envWithGoogleEnabled,
      'http://localhost:8787/api/health'
    );

    expect(config.isSupabaseConfigured).toBe(true);
    expect(config.missingVars).toEqual([]);
    expect(config.appBaseUrl).toBe('https://campus.example.edu');
    expect(config.googleAuthEnabled).toBe(true);
    expect(config.storageBucket).toBe('item-images');
    expect(config.allowedEmailDomain).toBe('@g.batstate-u.edu.ph');
  });

  it('creates fresh per-request Supabase clients without global state', () => {
    const unconfigured = createSupabaseClients(
      makeEnv({ SUPABASE_URL: 'https://your-project-ref.supabase.co' }),
      'http://localhost/api/health'
    );
    expect(unconfigured).toBeNull();

    const env = makeEnv();
    const first = createSupabaseClients(env, 'http://localhost/api/health');
    const second = createSupabaseClients(env, 'http://localhost/api/health');

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(first?.supabaseAdmin).not.toBe(second?.supabaseAdmin);
    expect(first?.supabaseAnon).not.toBe(second?.supabaseAnon);
  });

  it('logs structured JSON for info and error', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    logInfo({ event: 'worker_ready', path: '/api/health' });
    logError({ event: 'probe_failed', status: 503 });

    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(logSpy.mock.calls[0][0] as string)).toEqual({
      level: 'info',
      event: 'worker_ready',
      path: '/api/health',
    });

    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(errSpy.mock.calls[0][0] as string)).toEqual({
      level: 'error',
      event: 'probe_failed',
      status: 503,
    });

    logSpy.mockRestore();
    errSpy.mockRestore();
  });
});

describe('GET /api/health & requireSupabase', () => {
  it('returns 503 when Supabase env vars are missing or placeholders', async () => {
    const app = buildTestApp();
    const res = await app.request(
      '/api/health',
      {},
      makeEnv({ SUPABASE_URL: 'YOUR_SUPABASE_URL' })
    );

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      ok: false,
      supabase: 'not configured',
    });

    const guardedRes = await app.request(
      '/api/test/supabase',
      {},
      makeEnv({ SUPABASE_URL: 'YOUR_SUPABASE_URL', SUPABASE_ANON_KEY: '' })
    );
    expect(guardedRes.status).toBe(503);
    expect(await guardedRes.json()).toEqual({
      error: 'Supabase is not configured. Please set real credentials in server/.env.',
      missing: ['SUPABASE_URL', 'SUPABASE_ANON_KEY'],
    });
  });

  it('returns 200 { ok: true, supabase: "connected" } when probe succeeds', async () => {
    const { factory } = createMockFactory({ healthError: null });
    const app = buildTestApp(factory);

    const res = await app.request('/api/health', {}, makeEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      supabase: 'connected',
    });
  });

  it('returns 200 when Supabase probe returns PGRST116 (empty table)', async () => {
    const { factory } = createMockFactory({
      healthError: { code: 'PGRST116', message: 'Results contain 0 rows' },
    });
    const app = buildTestApp(factory);

    const res = await app.request('/api/health', {}, makeEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      supabase: 'connected',
    });
  });

  it('returns 503 on database connection error or unreachable exception', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { factory: errorFactory } = createMockFactory({
      healthError: { code: 'PGRST500', message: 'DB error' },
    });
    const errorApp = buildTestApp(errorFactory);
    const errorRes = await errorApp.request('/api/health', {}, makeEnv());
    expect(errorRes.status).toBe(503);
    expect(await errorRes.json()).toEqual({
      ok: false,
      supabase: 'connection error',
      message: 'DB error',
    });

    const { factory: throwFactory } = createMockFactory({
      healthThrows: new Error('network timeout'),
    });
    const throwApp = buildTestApp(throwFactory);
    const throwRes = await throwApp.request('/api/health', {}, makeEnv());
    expect(throwRes.status).toBe(503);
    expect(await throwRes.json()).toEqual({
      ok: false,
      supabase: 'unreachable',
      message: 'network timeout',
    });

    errSpy.mockRestore();
  });

  it('attaches supabaseAdmin and supabaseAnon in requireSupabase', async () => {
    const { factory } = createMockFactory();
    const app = buildTestApp(factory);

    const res = await app.request('/api/test/supabase', {}, makeEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      hasAdmin: true,
      hasAnon: true,
    });
  });
});

describe('requireAuth & requireActiveVerifiedStudent', () => {
  const completeActiveProfile: StudentProfile = {
    id: 'user-1',
    email: '21-12345@g.batstate-u.edu.ph',
    full_name: 'Juan Dela Cruz',
    student_number: '21-12345',
    college: 'CICS',
    campus: 'Alangilan',
    verification_status: 'active',
  };

  it('rejects requests without cookie or bearer token with 401', async () => {
    const { factory } = createMockFactory();
    const app = buildTestApp(factory);

    const res = await app.request('/api/test/auth', {}, makeEnv());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: 'Authentication required. Please sign in.',
    });
  });

  it('accepts Cookie access_token and attaches user and profile', async () => {
    const { factory, getUserMock } = createMockFactory({
      authUser: { id: 'user-1', email: completeActiveProfile.email },
      profile: completeActiveProfile,
    });
    const app = buildTestApp(factory);

    const res = await app.request(
      '/api/test/auth',
      {
        headers: {
          Cookie: 'access_token=cookie-jwt-token',
        },
      },
      makeEnv()
    );

    expect(res.status).toBe(200);
    expect(getUserMock).toHaveBeenCalledWith('cookie-jwt-token');
    expect(await res.json()).toEqual({
      userId: 'user-1',
      profileId: 'user-1',
    });
  });

  it('accepts Authorization Bearer token and attaches user and profile', async () => {
    const { factory, getUserMock } = createMockFactory({
      authUser: { id: 'user-1', email: completeActiveProfile.email },
      profile: completeActiveProfile,
    });
    const app = buildTestApp(factory);

    const res = await app.request(
      '/api/test/auth',
      {
        headers: {
          Authorization: 'Bearer bearer-jwt-token',
        },
      },
      makeEnv()
    );

    expect(res.status).toBe(200);
    expect(getUserMock).toHaveBeenCalledWith('bearer-jwt-token');
    expect(await res.json()).toEqual({
      userId: 'user-1',
      profileId: 'user-1',
    });
  });

  it('rejects invalid or expired tokens with 401', async () => {
    const { factory } = createMockFactory({
      authUser: null,
      authError: { message: 'invalid JWT' },
    });
    const app = buildTestApp(factory);

    const res = await app.request(
      '/api/test/auth',
      {
        headers: {
          Authorization: 'Bearer bad-token',
        },
      },
      makeEnv()
    );

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: 'Session expired or invalid. Please sign in again.',
    });
  });

  it('rejects authenticated user without student profile with 401', async () => {
    const { factory } = createMockFactory({
      authUser: { id: 'user-1' },
      profile: null,
      profileError: { message: 'No rows found' },
    });
    const app = buildTestApp(factory);

    const res = await app.request(
      '/api/test/auth',
      {
        headers: {
          Authorization: 'Bearer valid-token',
        },
      },
      makeEnv()
    );

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: 'Student profile not found.',
    });
  });

  it('returns 403 UNVERIFIED_ACCOUNT for pending verification_status', async () => {
    const { factory } = createMockFactory({
      authUser: { id: 'user-1' },
      profile: {
        ...completeActiveProfile,
        verification_status: 'pending',
      },
    });
    const app = buildTestApp(factory);

    const res = await app.request(
      '/api/test/verified',
      {
        headers: {
          Cookie: 'access_token=jwt',
        },
      },
      makeEnv()
    );

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: 'Your account is pending institutional email confirmation. Please verify your email.',
      code: 'UNVERIFIED_ACCOUNT',
    });
  });

  it('returns 403 INCOMPLETE_PROFILE when full_name, student_number, or college is missing', async () => {
    const incompleteVariants: Array<Partial<StudentProfile>> = [
      { full_name: '   ' },
      { student_number: '' },
      { college: '' },
    ];

    for (const override of incompleteVariants) {
      const { factory } = createMockFactory({
        authUser: { id: 'user-1' },
        profile: {
          ...completeActiveProfile,
          ...override,
        },
      });
      const app = buildTestApp(factory);

      const res = await app.request(
        '/api/test/verified',
        {
          headers: {
            Authorization: 'Bearer jwt',
          },
        },
        makeEnv()
      );

      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({
        error:
          'Please complete your student profile (full name, student number, and college) before continuing.',
        code: 'INCOMPLETE_PROFILE',
      });
    }
  });

  it('returns 401 when requireActiveVerifiedStudent is called without profile', async () => {
    const app = buildTestApp();
    const res = await app.request('/api/test/verified-only', {}, makeEnv());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: 'Authentication required.',
    });
  });

  it('passes through requireActiveVerifiedStudent when active and complete', async () => {
    const { factory } = createMockFactory({
      authUser: { id: 'user-1' },
      profile: completeActiveProfile,
    });
    const app = buildTestApp(factory);

    const res = await app.request(
      '/api/test/verified',
      {
        headers: {
          Cookie: 'access_token=jwt',
        },
      },
      makeEnv()
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      studentNumber: '21-12345',
    });
  });
});
