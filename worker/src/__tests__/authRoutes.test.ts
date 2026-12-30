import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { createAuthRoutes } from '../routes/auth';
import type {
  AppEnv,
  StudentProfile,
  SupabaseClientFactory,
  WorkerEnv,
} from '../types/env';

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

function makeGoogleEnabledEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  const env = makeEnv(overrides);
  Reflect.set(env, 'GOOGLE_AUTH_ENABLED', 'true');
  return env;
}

const completeActiveProfile: StudentProfile = {
  id: 'user-1',
  email: '21-12345@g.batstate-u.edu.ph',
  full_name: 'Juan Dela Cruz',
  student_number: '21-12345',
  college: 'CICS',
  campus: 'Alangilan',
  contact: '09171234567',
  verification_status: 'active',
};

interface MockAuthSupabaseOptions {
  signUpResult?: {
    data: { user: { id: string; email?: string } | null };
    error: { message: string } | null;
  };
  signInResult?: {
    data: {
      user: { id: string; email: string; email_confirmed_at?: string | null } | null;
      session: { access_token: string; expires_in?: number } | null;
    };
    error: { message: string } | null;
  };
  signInWithOAuthResult?: {
    data: { url: string | null };
    error: { message: string } | null;
  };
  getUserResult?: {
    data: {
      user: {
        id: string;
        email?: string;
        user_metadata?: Record<string, unknown>;
      } | null;
    };
    error: { message: string } | null;
  };
  profileSingleResult?: {
    data: StudentProfile | null;
    error: { code?: string; message: string } | null;
  };
  upsertError?: { message: string } | null;
  upsertSingleResult?: {
    data: StudentProfile | null;
    error: { message: string } | null;
  };
  insertSingleResult?: {
    data: StudentProfile | null;
    error: { message: string } | null;
  };
  updateSingleResult?: {
    data: StudentProfile | null;
    error: { message: string } | null;
  };
}

function createAuthMockFactory(options: MockAuthSupabaseOptions = {}) {
  const signUpMock = vi.fn(
    async () =>
      options.signUpResult ?? {
        data: { user: { id: 'new-user-1', email: '21-12345@g.batstate-u.edu.ph' } },
        error: null,
      }
  );

  const signInWithPasswordMock = vi.fn(
    async () =>
      options.signInResult ?? {
        data: {
          user: {
            id: 'user-1',
            email: '21-12345@g.batstate-u.edu.ph',
            email_confirmed_at: '2026-01-01T00:00:00.000Z',
          },
          session: { access_token: 'jwt-session-token', expires_in: 3600 },
        },
        error: null,
      }
  );

  const signInWithOAuthMock = vi.fn(
    async () =>
      options.signInWithOAuthResult ?? {
        data: { url: 'https://accounts.google.com/o/oauth2/v2/auth?hd=g.batstate-u.edu.ph' },
        error: null,
      }
  );

  const getUserMock = vi.fn(
    async () =>
      options.getUserResult ?? {
        data: {
          user: {
            id: 'user-1',
            email: '21-12345@g.batstate-u.edu.ph',
            user_metadata: { full_name: 'Juan Dela Cruz', picture: 'https://img.test/a.png' },
          },
        },
        error: null,
      }
  );

  const deleteUserMock = vi.fn(async () => ({ data: { user: null }, error: null }));

  const upsertSingleMock = vi.fn(
    async () =>
      options.upsertSingleResult ?? {
        data: { ...completeActiveProfile, verification_status: 'active' },
        error: null,
      }
  );

  const upsertMock = vi.fn(() => {
    const promise = Promise.resolve({
      data: null,
      error: options.upsertError ?? null,
    });
    return Object.assign(promise, {
      select: vi.fn(() => ({
        single: upsertSingleMock,
      })),
    });
  });

  const insertSingleMock = vi.fn(
    async () =>
      options.insertSingleResult ?? {
        data: completeActiveProfile,
        error: null,
      }
  );

  const insertMock = vi.fn(() => ({
    select: vi.fn(() => ({
      single: insertSingleMock,
    })),
  }));

  const updateSingleMock = vi.fn(
    async () =>
      options.updateSingleResult ?? {
        data: completeActiveProfile,
        error: null,
      }
  );

  const updateEqMock = vi.fn(() => ({
    select: vi.fn(() => ({
      single: updateSingleMock,
    })),
  }));

  const updateMock = vi.fn(() => ({
    eq: updateEqMock,
  }));

  const selectSingleMock = vi.fn(
    async () =>
      options.profileSingleResult ?? {
        data: completeActiveProfile,
        error: null,
      }
  );

  const fromMock = vi.fn((table: string) => {
    if (table !== 'profiles') {
      throw new Error(`Unexpected table: ${table}`);
    }
    return {
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: selectSingleMock,
        })),
      })),
      upsert: upsertMock,
      insert: insertMock,
      update: updateMock,
    };
  });

  const mockAdmin = {
    auth: {
      getUser: getUserMock,
      admin: {
        deleteUser: deleteUserMock,
      },
    },
    from: fromMock,
  };

  const mockAnon = {
    auth: {
      signUp: signUpMock,
      signInWithPassword: signInWithPasswordMock,
      signInWithOAuth: signInWithOAuthMock,
    },
  };

  const factory: SupabaseClientFactory = () => ({
    supabaseAdmin: mockAdmin as unknown as NonNullable<
      ReturnType<SupabaseClientFactory>
    >['supabaseAdmin'],
    supabaseAnon: mockAnon as unknown as NonNullable<
      ReturnType<SupabaseClientFactory>
    >['supabaseAnon'],
  });

  return {
    factory,
    mocks: {
      signUpMock,
      signInWithPasswordMock,
      signInWithOAuthMock,
      getUserMock,
      deleteUserMock,
      upsertMock,
      insertMock,
      updateMock,
      selectSingleMock,
    },
  };
}

function buildApp(factory?: SupabaseClientFactory) {
  const app = new Hono<AppEnv>();
  if (factory) {
    app.use('*', async (c, next) => {
      c.set('supabaseClientFactory', factory);
      await next();
    });
  }
  app.route('/api/auth', createAuthRoutes());
  return app;
}

describe('GET /api/auth/config', () => {
  it('returns googleAuthEnabled, allowedEmailDomain, and configured flags', async () => {
    const app = buildApp();

    const unconfiguredRes = await app.request(
      '/api/auth/config',
      {},
      makeEnv({ SUPABASE_URL: 'YOUR_SUPABASE_URL' })
    );
    expect(unconfiguredRes.status).toBe(200);
    expect(await unconfiguredRes.json()).toEqual({
      googleAuthEnabled: false,
      allowedEmailDomain: '@g.batstate-u.edu.ph',
      configured: false,
    });

    const configuredRes = await app.request(
      '/api/auth/config',
      {},
      makeGoogleEnabledEnv()
    );
    expect(configuredRes.status).toBe(200);
    expect(await configuredRes.json()).toEqual({
      googleAuthEnabled: true,
      allowedEmailDomain: '@g.batstate-u.edu.ph',
      configured: true,
    });
  });
});

describe('POST /api/auth/register', () => {
  it('rejects empty/non-JSON payloads, non-BatStateU emails, short passwords, and invalid colleges with 400', async () => {
    const { factory } = createAuthMockFactory();
    const app = buildApp(factory);

    const badJsonRes = await app.request(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'not-valid-json',
      },
      makeEnv()
    );
    expect(badJsonRes.status).toBe(400);

    const nonBsuRes = await app.request(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'student@gmail.com',
          password: 'password123',
        }),
      },
      makeEnv()
    );
    expect(nonBsuRes.status).toBe(400);
    expect(await nonBsuRes.json()).toEqual({
      error:
        'Registration restricted: only BatStateU GSuite accounts (@g.batstate-u.edu.ph) are allowed.',
    });

    const shortPwRes = await app.request(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '21-12345@g.batstate-u.edu.ph',
          password: '123',
        }),
      },
      makeEnv()
    );
    expect(shortPwRes.status).toBe(400);
    expect(await shortPwRes.json()).toEqual({
      error: 'Password must be at least 6 characters long.',
    });

    const badCollegeRes = await app.request(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '21-12345@g.batstate-u.edu.ph',
          password: 'password123',
          college: 'CAS',
        }),
      },
      makeEnv()
    );
    expect(badCollegeRes.status).toBe(400);
    expect(await badCollegeRes.json()).toEqual({
      error: 'Invalid college. Allowed Alangilan Campus colleges are CICS, COE, CET, and CAFAD.',
    });
  });

  it('creates auth user and pending profile, returning 201', async () => {
    const { factory, mocks } = createAuthMockFactory();
    const app = buildApp(factory);

    const res = await app.request(
      'https://lendnborrow.workers.dev/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '  21-12345@G.BATSTATE-U.EDU.PH  ',
          password: 'password123',
          full_name: '  Juan Dela Cruz ',
          student_number: '21-12345',
          college: 'CICS',
          contact: '09171234567',
        }),
      },
      makeEnv()
    );

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      message:
        'Registration successful! Please check your BatStateU GSuite inbox to confirm your account.',
      email: '21-12345@g.batstate-u.edu.ph',
    });
    expect(mocks.signUpMock).toHaveBeenCalledWith({
      email: '21-12345@g.batstate-u.edu.ph',
      password: 'password123',
      options: {
        emailRedirectTo: 'https://lendnborrow.workers.dev/signin.html?confirmed=1',
        data: {
          full_name: 'Juan Dela Cruz',
          student_number: '21-12345',
          college: 'CICS',
          campus: 'Alangilan',
          contact: '09171234567',
        },
      },
    });
    expect(mocks.upsertMock).toHaveBeenCalledWith({
      id: 'new-user-1',
      email: '21-12345@g.batstate-u.edu.ph',
      full_name: 'Juan Dela Cruz',
      student_number: '21-12345',
      college: 'CICS',
      campus: 'Alangilan',
      contact: '09171234567',
      verification_status: 'pending',
    });
  });

  it('cleans up created auth user when profile upsert fails', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { factory, mocks } = createAuthMockFactory({
      upsertError: { message: 'db constraint error' },
    });
    const app = buildApp(factory);

    const res = await app.request(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '21-12345@g.batstate-u.edu.ph',
          password: 'password123',
          college: 'COE',
        }),
      },
      makeEnv()
    );

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: 'Failed to initialize student profile: db constraint error',
    });
    expect(mocks.deleteUserMock).toHaveBeenCalledWith('new-user-1');
    errSpy.mockRestore();
  });
});

describe('POST /api/auth/login & POST /api/auth/logout', () => {
  it('validates missing credentials with 400 and invalid credentials with 401', async () => {
    const { factory } = createAuthMockFactory({
      signInResult: {
        data: { user: null, session: null },
        error: { message: 'Invalid login credentials' },
      },
    });
    const app = buildApp(factory);

    const missingRes = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: '' }),
      },
      makeEnv()
    );
    expect(missingRes.status).toBe(400);

    const invalidRes = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '21-12345@g.batstate-u.edu.ph',
          password: 'wrong',
        }),
      },
      makeEnv()
    );
    expect(invalidRes.status).toBe(401);
    expect(await invalidRes.json()).toEqual({
      error: 'Invalid login credentials',
    });
  });

  it('auto-activates confirmed pending user and sets httpOnly cookie without Secure on http://localhost', async () => {
    const { factory, mocks } = createAuthMockFactory({
      profileSingleResult: {
        data: { ...completeActiveProfile, verification_status: 'pending' },
        error: null,
      },
      upsertSingleResult: {
        data: { ...completeActiveProfile, verification_status: 'active' },
        error: null,
      },
    });
    const app = buildApp(factory);

    const res = await app.request(
      'http://localhost:8787/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '21-12345@g.batstate-u.edu.ph',
          password: 'password123',
        }),
      },
      makeEnv()
    );

    expect(res.status).toBe(200);
    expect(mocks.upsertMock).toHaveBeenCalled();
    const setCookieHeader = res.headers.get('set-cookie') || '';
    expect(setCookieHeader).toContain('access_token=jwt-session-token');
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');
    expect(setCookieHeader).toContain('Path=/');
    expect(setCookieHeader).not.toContain('Secure');

    const body = (await res.json()) as { message: string; user: StudentProfile };
    expect(body.message).toBe('Signed in successfully.');
    expect(body.user.verification_status).toBe('active');
  });

  it('keeps suspended users suspended and skips upsert on POST /api/auth/login', async () => {
    const suspendedProfile: StudentProfile = {
      ...completeActiveProfile,
      verification_status: 'suspended',
    };
    const { factory, mocks } = createAuthMockFactory({
      profileSingleResult: {
        data: suspendedProfile,
        error: null,
      },
    });
    const app = buildApp(factory);

    const res = await app.request(
      'https://lendnborrow.workers.dev/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '21-12345@g.batstate-u.edu.ph',
          password: 'password123',
        }),
      },
      makeEnv()
    );

    expect(res.status).toBe(200);
    expect(mocks.upsertMock).not.toHaveBeenCalled();
    const body = (await res.json()) as { user: StudentProfile };
    expect(body.user.verification_status).toBe('suspended');
  });

  it('returns 500 without upserting on transient profile DB error during POST /api/auth/login', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { factory, mocks } = createAuthMockFactory({
      profileSingleResult: {
        data: null,
        error: { code: 'XX000', message: 'transient connection reset' },
      },
    });
    const app = buildApp(factory);

    const res = await app.request(
      'https://lendnborrow.workers.dev/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '21-12345@g.batstate-u.edu.ph',
          password: 'password123',
        }),
      },
      makeEnv()
    );

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: 'Sign in failed due to a server error.',
    });
    expect(mocks.upsertMock).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it('sets Secure flag on Set-Cookie when request protocol is https:', async () => {
    const { factory } = createAuthMockFactory();
    const app = buildApp(factory);

    const res = await app.request(
      'https://lendnborrow.workers.dev/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: '21-12345@g.batstate-u.edu.ph',
          password: 'password123',
        }),
      },
      makeEnv()
    );

    expect(res.status).toBe(200);
    const setCookieHeader = res.headers.get('set-cookie') || '';
    expect(setCookieHeader).toContain('access_token=jwt-session-token');
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');
    expect(setCookieHeader).toContain('Path=/');
    expect(setCookieHeader).toContain('Secure');
  });

  it('clears access_token cookie on POST /api/auth/logout', async () => {
    const app = buildApp();

    const res = await app.request(
      'https://lendnborrow.workers.dev/api/auth/logout',
      {
        method: 'POST',
      },
      makeEnv()
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: 'Signed out successfully.' });
    const setCookieHeader = res.headers.get('set-cookie') || '';
    expect(setCookieHeader).toContain('access_token=');
    expect(setCookieHeader).toContain('Path=/');
    expect(setCookieHeader).toContain('Max-Age=0');
  });
});

describe('GET /api/auth/me & PATCH /api/auth/profile', () => {
  it('returns current authenticated user profile on GET /api/auth/me', async () => {
    const { factory } = createAuthMockFactory();
    const app = buildApp(factory);

    const res = await app.request(
      '/api/auth/me',
      {
        headers: {
          Cookie: 'access_token=valid-token',
        },
      },
      makeEnv()
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: completeActiveProfile });
  });

  it('rejects invalid college with 400 on PATCH /api/auth/profile', async () => {
    const { factory } = createAuthMockFactory();
    const app = buildApp(factory);

    const res = await app.request(
      '/api/auth/profile',
      {
        method: 'PATCH',
        headers: {
          Cookie: 'access_token=valid-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ college: 'CBA' }),
      },
      makeEnv()
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: 'Invalid college. Allowed Alangilan Campus colleges are CICS, COE, CET, and CAFAD.',
    });
  });

  it('fills empty student_number, forces campus=Alangilan, and refuses overwriting already-set full_name', async () => {
    const profileWithEmptyStudentNumber: StudentProfile = {
      ...completeActiveProfile,
      full_name: 'Juan Dela Cruz',
      student_number: '',
    };
    const updatedProfile: StudentProfile = {
      ...profileWithEmptyStudentNumber,
      student_number: '22-99999',
      college: 'CET',
      campus: 'Alangilan',
      contact: '09998887777',
    };

    const { factory, mocks } = createAuthMockFactory({
      profileSingleResult: { data: profileWithEmptyStudentNumber, error: null },
      updateSingleResult: { data: updatedProfile, error: null },
    });
    const app = buildApp(factory);

    const res = await app.request(
      '/api/auth/profile',
      {
        method: 'PATCH',
        headers: {
          Cookie: 'access_token=valid-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          full_name: 'Overwrite Attempt',
          student_number: ' 22-99999 ',
          college: 'cet',
          campus: 'Pablo Borbon',
          contact: ' 09998887777 ',
        }),
      },
      makeEnv()
    );

    expect(res.status).toBe(200);
    expect(mocks.updateMock).toHaveBeenCalledTimes(1);
    const updateArg = (mocks.updateMock.mock.calls[0] as unknown[])[0] as Record<
      string,
      unknown
    >;
    expect(updateArg.full_name).toBeUndefined();
    expect(updateArg.student_number).toBe('22-99999');
    expect(updateArg.college).toBe('CET');
    expect(updateArg.campus).toBe('Alangilan');
    expect(updateArg.contact).toBe('09998887777');
    expect(await res.json()).toEqual({
      message: 'Profile updated successfully.',
      user: updatedProfile,
    });
  });
});

describe('GET /api/auth/google/start & POST /api/auth/google/session', () => {
  it('returns 400 when Google authentication is disabled', async () => {
    const { factory } = createAuthMockFactory();
    const app = buildApp(factory);

    const startRes = await app.request('/api/auth/google/start', {}, makeEnv());
    expect(startRes.status).toBe(400);
    expect(await startRes.json()).toEqual({
      error: 'Google authentication is currently disabled.',
    });

    const sessionRes = await app.request(
      '/api/auth/google/session',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: 'tok' }),
      },
      makeEnv()
    );
    expect(sessionRes.status).toBe(400);
    expect(await sessionRes.json()).toEqual({
      error: 'Google authentication is currently disabled.',
    });
  });

  it('generates OAuth redirect URL with Alangilan hd param when Google auth is enabled', async () => {
    const { factory, mocks } = createAuthMockFactory();
    const app = buildApp(factory);

    const res = await app.request(
      'https://lendnborrow.workers.dev/api/auth/google/start',
      {},
      makeGoogleEnabledEnv()
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      url: 'https://accounts.google.com/o/oauth2/v2/auth?hd=g.batstate-u.edu.ph',
    });
    expect(mocks.signInWithOAuthMock).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: 'https://lendnborrow.workers.dev/auth-callback.html',
        queryParams: {
          hd: 'g.batstate-u.edu.ph',
        },
      },
    });
  });

  it('deletes unauthorized non-BatStateU Google user and returns 403', async () => {
    const { factory, mocks } = createAuthMockFactory({
      getUserResult: {
        data: {
          user: {
            id: 'rogue-google-user',
            email: 'outsider@gmail.com',
          },
        },
        error: null,
      },
    });
    const app = buildApp(factory);

    const res = await app.request(
      '/api/auth/google/session',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: 'google-access-token' }),
      },
      makeGoogleEnabledEnv()
    );

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error:
        'Only BatStateU GSuite accounts (@g.batstate-u.edu.ph) are permitted. Access was denied.',
    });
    expect(mocks.deleteUserMock).toHaveBeenCalledWith('rogue-google-user');
  });

  it('creates active profile and sets session cookie for valid @g.batstate-u.edu.ph Google account', async () => {
    const createdProfile: StudentProfile = {
      id: 'google-user-1',
      email: '21-54321@g.batstate-u.edu.ph',
      full_name: 'Maria Clara',
      student_number: '',
      college: '',
      campus: 'Alangilan',
      verification_status: 'active',
      avatar_url: 'https://img.test/maria.png',
    };

    const { factory, mocks } = createAuthMockFactory({
      getUserResult: {
        data: {
          user: {
            id: 'google-user-1',
            email: '21-54321@g.batstate-u.edu.ph',
            user_metadata: {
              full_name: 'Maria Clara',
              avatar_url: 'https://img.test/maria.png',
            },
          },
        },
        error: null,
      },
      profileSingleResult: {
        data: null,
        error: { code: 'PGRST116', message: 'No rows' },
      },
      insertSingleResult: {
        data: createdProfile,
        error: null,
      },
    });
    const app = buildApp(factory);

    const res = await app.request(
      'https://lendnborrow.workers.dev/api/auth/google/session',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: 'valid-google-jwt' }),
      },
      makeGoogleEnabledEnv()
    );

    expect(res.status).toBe(200);
    expect(mocks.insertMock).toHaveBeenCalledWith({
      id: 'google-user-1',
      email: '21-54321@g.batstate-u.edu.ph',
      full_name: 'Maria Clara',
      avatar_url: 'https://img.test/maria.png',
      verification_status: 'active',
    });
    const setCookieHeader = res.headers.get('set-cookie') || '';
    expect(setCookieHeader).toContain('access_token=valid-google-jwt');
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('Secure');
    expect(await res.json()).toEqual({
      message: 'Google sign-in successful.',
      user: createdProfile,
    });
  });

  it('keeps suspended users suspended on POST /api/auth/google/session', async () => {
    const suspendedProfile: StudentProfile = {
      ...completeActiveProfile,
      verification_status: 'suspended',
    };
    const { factory, mocks } = createAuthMockFactory({
      profileSingleResult: {
        data: suspendedProfile,
        error: null,
      },
    });
    const app = buildApp(factory);

    const res = await app.request(
      'https://lendnborrow.workers.dev/api/auth/google/session',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: 'valid-google-jwt' }),
      },
      makeGoogleEnabledEnv()
    );

    expect(res.status).toBe(200);
    expect(mocks.insertMock).not.toHaveBeenCalled();
    expect(mocks.updateMock).not.toHaveBeenCalled();
    const body = (await res.json()) as { user: StudentProfile };
    expect(body.user.verification_status).toBe('suspended');
  });

  it('returns 500 without inserting on transient profile DB error during POST /api/auth/google/session', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { factory, mocks } = createAuthMockFactory({
      profileSingleResult: {
        data: null,
        error: { code: 'XX000', message: 'transient db outage' },
      },
    });
    const app = buildApp(factory);

    const res = await app.request(
      'https://lendnborrow.workers.dev/api/auth/google/session',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: 'valid-google-jwt' }),
      },
      makeGoogleEnabledEnv()
    );

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: 'Internal error processing Google session.',
    });
    expect(mocks.insertMock).not.toHaveBeenCalled();
    expect(mocks.updateMock).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });
});
