import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAnalyticsRoutes } from '../routes/analytics';
import { createRequestsRoutes } from '../routes/requests';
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

const pendingProfile: StudentProfile = {
  ...completeActiveProfile,
  id: 'user-pending',
  verification_status: 'pending',
};

interface MockOptions {
  authUser?: { id: string; email?: string } | null;
  profile?: StudentProfile | null;
  singleItemResult?: {
    data: Record<string, unknown> | null;
    error: { message: string } | null;
  };
  itemsSelectResult?: {
    data: Record<string, unknown>[] | null;
    count?: number | null;
    error: { message: string } | null;
  };
  singleRequestResult?: {
    data: Record<string, unknown> | null;
    error: { message: string } | null;
  };
  requestsSelectQueue?: Array<{
    data?: Record<string, unknown>[] | null;
    count?: number | null;
    error?: { message: string } | null;
  }>;
  insertRequestResult?: {
    data: Record<string, unknown> | null;
    error: { message: string } | null;
  };
  updateRequestQueue?: Array<{
    data?: Record<string, unknown> | null;
    error?: { message: string } | null;
  }>;
  updateItemResult?: {
    data?: Record<string, unknown> | null;
    error?: { message: string } | null;
  };
  rpcResult?: {
    data: Record<string, unknown> | null;
    error: { code?: string; message: string } | null;
  };
  countQueue?: Array<{
    count: number | null;
    error?: { message: string } | null;
  }>;
}

function createMockFactory(options: MockOptions = {}) {
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const requestInserts: Array<Record<string, unknown>> = [];
  const requestUpdates: Array<{
    payload: Record<string, unknown>;
    eqs: Array<[string, unknown]>;
    neqs: Array<[string, unknown]>;
  }> = [];
  const itemUpdates: Array<{
    payload: Record<string, unknown>;
    eqs: Array<[string, unknown]>;
  }> = [];

  let requestsSelectIdx = 0;
  let updateRequestIdx = 0;
  let countIdx = 0;

  const getUserMock = vi.fn(async () => ({
    data: {
      user:
        options.authUser !== undefined
          ? options.authUser
          : { id: 'user-1', email: '21-12345@g.batstate-u.edu.ph' },
    },
    error: null,
  }));

  const rpcMock = vi.fn(async (fn: string, args: Record<string, unknown>) => {
    rpcCalls.push({ fn, args });
    return options.rpcResult ?? { data: null, error: null };
  });

  const fromMock = vi.fn((table: string) => {
    if (table === 'profiles') {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn(async () => ({
              data: options.profile !== undefined ? options.profile : completeActiveProfile,
              error: null,
            })),
          })),
        })),
      };
    }

    if (table === 'items') {
      return {
        select: vi.fn((_cols?: string, selectOpts?: { count?: string; head?: boolean }) => {
          const builder: Record<string, unknown> = {
            eq: vi.fn(() => builder),
            single: vi.fn(
              async () =>
                options.singleItemResult ?? {
                  data: null,
                  error: { message: 'Not found' },
                }
            ),
            then: (
              onFulfilled?: (val: unknown) => unknown,
              onRejected?: (reason: unknown) => unknown
            ) => {
              if (selectOpts?.head) {
                const nextCount = options.countQueue?.[countIdx++] ?? {
                  count: 0,
                  error: null,
                };
                return Promise.resolve(nextCount).then(onFulfilled, onRejected);
              }
              return Promise.resolve(
                options.itemsSelectResult ?? { data: [], error: null }
              ).then(onFulfilled, onRejected);
            },
          };
          return builder;
        }),
        update: vi.fn((payload: Record<string, unknown>) => {
          const record = { payload, eqs: [] as Array<[string, unknown]> };
          itemUpdates.push(record);
          const builder: Record<string, unknown> = {
            eq: vi.fn((col: string, val: unknown) => {
              record.eqs.push([col, val]);
              return builder;
            }),
            then: (
              onFulfilled?: (val: unknown) => unknown,
              onRejected?: (reason: unknown) => unknown
            ) =>
              Promise.resolve(
                options.updateItemResult ?? { data: null, error: null }
              ).then(onFulfilled, onRejected),
          };
          return builder;
        }),
      };
    }

    if (table === 'borrow_requests') {
      return {
        select: vi.fn((_cols?: string, selectOpts?: { count?: string; head?: boolean }) => {
          const builder: Record<string, unknown> = {
            eq: vi.fn(() => builder),
            or: vi.fn(() => builder),
            order: vi.fn(() => builder),
            limit: vi.fn(() => builder),
            single: vi.fn(
              async () =>
                options.singleRequestResult ?? {
                  data: null,
                  error: { message: 'Not found' },
                }
            ),
            then: (
              onFulfilled?: (val: unknown) => unknown,
              onRejected?: (reason: unknown) => unknown
            ) => {
              if (selectOpts?.head) {
                const nextCount = options.countQueue?.[countIdx++] ?? {
                  count: 0,
                  error: null,
                };
                return Promise.resolve(nextCount).then(onFulfilled, onRejected);
              }
              const nextSelect = options.requestsSelectQueue?.[requestsSelectIdx++] ?? {
                data: [],
                error: null,
              };
              return Promise.resolve(nextSelect).then(onFulfilled, onRejected);
            },
          };
          return builder;
        }),
        insert: vi.fn((payload: Record<string, unknown>) => {
          requestInserts.push(payload);
          return {
            select: vi.fn(() => ({
              single: vi.fn(
                async () =>
                  options.insertRequestResult ?? {
                    data: { id: 'req-new', ...payload },
                    error: null,
                  }
              ),
            })),
          };
        }),
        update: vi.fn((payload: Record<string, unknown>) => {
          const record = {
            payload,
            eqs: [] as Array<[string, unknown]>,
            neqs: [] as Array<[string, unknown]>,
          };
          requestUpdates.push(record);
          const idx = updateRequestIdx++;
          const result = options.updateRequestQueue?.[idx] ?? {
            data: { id: 'req-1', ...payload },
            error: null,
          };

          const builder: Record<string, unknown> = {
            eq: vi.fn((col: string, val: unknown) => {
              record.eqs.push([col, val]);
              return builder;
            }),
            neq: vi.fn((col: string, val: unknown) => {
              record.neqs.push([col, val]);
              return builder;
            }),
            select: vi.fn(() => ({
              single: vi.fn(async () => result),
            })),
            then: (
              onFulfilled?: (val: unknown) => unknown,
              onRejected?: (reason: unknown) => unknown
            ) => Promise.resolve(result).then(onFulfilled, onRejected),
          };
          return builder;
        }),
      };
    }

    throw new Error(`Unexpected table: ${table}`);
  });

  const mockAdmin = {
    auth: { getUser: getUserMock },
    from: fromMock,
    rpc: rpcMock,
  };

  const factory: SupabaseClientFactory = () => ({
    supabaseAdmin: mockAdmin as unknown as NonNullable<
      ReturnType<SupabaseClientFactory>
    >['supabaseAdmin'],
    supabaseAnon: { auth: {} } as unknown as NonNullable<
      ReturnType<SupabaseClientFactory>
    >['supabaseAnon'],
  });

  return {
    factory,
    mocks: {
      rpcCalls,
      requestInserts,
      requestUpdates,
      itemUpdates,
    },
  };
}

function buildApp(factory: SupabaseClientFactory) {
  const app = new Hono<AppEnv>();
  app.use('*', async (c, next) => {
    c.set('supabaseClientFactory', factory);
    await next();
  });
  app.route('/api/requests', createRequestsRoutes());
  app.route('/api/analytics', createAnalyticsRoutes());
  return app;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('/api/requests routes', () => {
  describe('GET /incoming, /mine, /:id', () => {
    it('returns incoming and outgoing requests with normalized item records', async () => {
      const { factory } = createMockFactory({
        requestsSelectQueue: [
          {
            data: [
              {
                id: 'req-in-1',
                owner_id: 'user-1',
                item: {
                  id: 'item-1',
                  has_liability: true,
                  liability_amount: '150.5',
                  facebook_url: 'javascript:alert(1)',
                },
              },
            ],
            error: null,
          },
          {
            data: [
              {
                id: 'req-mine-1',
                borrower_id: 'user-1',
                item: {
                  id: 'item-2',
                  has_liability: false,
                  liability_amount: 99,
                  facebook_url: 'https://www.facebook.com/lender.ok',
                },
              },
            ],
            error: null,
          },
        ],
      });
      const app = buildApp(factory);

      const unauth = await app.request('/api/requests/incoming', {}, makeEnv());
      expect(unauth.status).toBe(401);

      const incomingRes = await app.request(
        '/api/requests/incoming',
        { headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(incomingRes.status).toBe(200);
      const incomingBody = (await incomingRes.json()) as {
        requests: Array<{ item: Record<string, unknown> }>;
      };
      expect(incomingBody.requests[0].item.liability_amount).toBe(150.5);
      expect(incomingBody.requests[0].item.facebook_url).toBeNull();

      const mineRes = await app.request(
        '/api/requests/mine',
        { headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(mineRes.status).toBe(200);
      const mineBody = (await mineRes.json()) as {
        requests: Array<{ item: Record<string, unknown> }>;
      };
      expect(mineBody.requests[0].item.liability_amount).toBeNull();
      expect(mineBody.requests[0].item.facebook_url).toBe(
        'https://www.facebook.com/lender.ok'
      );
    });

    it('enforces party authorization and 404 on GET /api/requests/:id', async () => {
      const missingApp = buildApp(
        createMockFactory({
          singleRequestResult: { data: null, error: { message: 'Not found' } },
        }).factory
      );
      const missingRes = await missingApp.request(
        '/api/requests/req-404',
        { headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(missingRes.status).toBe(404);

      const forbiddenApp = buildApp(
        createMockFactory({
          singleRequestResult: {
            data: { id: 'req-1', borrower_id: 'other-1', owner_id: 'other-2' },
            error: null,
          },
        }).factory
      );
      const forbiddenRes = await forbiddenApp.request(
        '/api/requests/req-1',
        { headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(forbiddenRes.status).toBe(403);
      expect(await forbiddenRes.json()).toEqual({
        error: 'Unauthorized to view this request.',
      });

      const okApp = buildApp(
        createMockFactory({
          singleRequestResult: {
            data: {
              id: 'req-1',
              borrower_id: 'user-1',
              owner_id: 'other-2',
              item: { id: 'item-1', has_liability: false, facebook_url: null },
            },
            error: null,
          },
        }).factory
      );
      const okRes = await okApp.request(
        '/api/requests/req-1',
        { headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(okRes.status).toBe(200);
    });
  });

  describe('POST /api/requests', () => {
    it('blocks unverified students with 403', async () => {
      const app = buildApp(
        createMockFactory({ profile: pendingProfile }).factory
      );
      const res = await app.request(
        '/api/requests',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            item_id: 'item-1',
            start_date: '2026-05-11',
            due_date: '2026-05-12',
          }),
        },
        makeEnv()
      );
      expect(res.status).toBe(403);
    });

    it('rejects self-borrowing and unavailable items with 400', async () => {
      const selfApp = buildApp(
        createMockFactory({
          singleItemResult: {
            data: {
              id: 'item-1',
              owner_id: 'user-1',
              status: 'available',
              max_borrow_days: 7,
            },
            error: null,
          },
        }).factory
      );
      const selfRes = await selfApp.request(
        '/api/requests',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            item_id: 'item-1',
            start_date: '2026-05-11',
            due_date: '2026-05-12',
          }),
        },
        makeEnv()
      );
      expect(selfRes.status).toBe(400);
      expect(await selfRes.json()).toEqual({
        error: 'You cannot borrow your own listed item.',
      });

      const unavailApp = buildApp(
        createMockFactory({
          singleItemResult: {
            data: {
              id: 'item-1',
              owner_id: 'owner-2',
              status: 'borrowed',
              max_borrow_days: 7,
            },
            error: null,
          },
        }).factory
      );
      const unavailRes = await unavailApp.request(
        '/api/requests',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            item_id: 'item-1',
            start_date: '2026-05-11',
            due_date: '2026-05-12',
          }),
        },
        makeEnv()
      );
      expect(unavailRes.status).toBe(400);
      expect(await unavailRes.json()).toEqual({
        error: 'This item is currently borrowed and cannot be requested.',
      });
    });

    it('uses Asia/Manila calendar date at 2026-05-10T18:00:00Z (2026-05-11 02:00 PHT)', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-05-10T18:00:00Z'));

      const { factory, mocks } = createMockFactory({
        singleItemResult: {
          data: {
            id: 'item-1',
            owner_id: 'owner-2',
            status: 'available',
            max_borrow_days: 5,
          },
          error: null,
        },
        requestsSelectQueue: [{ data: [], error: null }],
      });
      const app = buildApp(factory);

      const pastManilaRes = await app.request(
        '/api/requests',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            item_id: 'item-1',
            start_date: '2026-05-10',
            due_date: '2026-05-11',
          }),
        },
        makeEnv()
      );
      expect(pastManilaRes.status).toBe(400);
      expect(await pastManilaRes.json()).toEqual({
        error: 'Pickup date cannot be in the past.',
      });

      const todayManilaRes = await app.request(
        '/api/requests',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            item_id: 'item-1',
            start_date: '2026-05-11',
            due_date: '2026-05-13',
            message: '  Need for lab class  ',
          }),
        },
        makeEnv()
      );
      expect(todayManilaRes.status).toBe(201);
      const body = (await todayManilaRes.json()) as {
        message: string;
        request: Record<string, unknown>;
      };
      expect(body.message).toBe('Borrow request submitted successfully.');
      expect(mocks.requestInserts[0]).toEqual({
        item_id: 'item-1',
        borrower_id: 'user-1',
        owner_id: 'owner-2',
        status: 'pending',
        start_date: '2026-05-11',
        due_date: '2026-05-13',
        message: 'Need for lab class',
      });
    });

    it('rejects duration exceeding max_borrow_days and duplicate pending requests with 400', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-05-11T04:00:00Z'));

      const overMaxApp = buildApp(
        createMockFactory({
          singleItemResult: {
            data: {
              id: 'item-1',
              owner_id: 'owner-2',
              status: 'available',
              max_borrow_days: 3,
            },
            error: null,
          },
        }).factory
      );

      const overMaxRes = await overMaxApp.request(
        '/api/requests',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            item_id: 'item-1',
            start_date: '2026-05-11',
            due_date: '2026-05-15',
          }),
        },
        makeEnv()
      );
      expect(overMaxRes.status).toBe(400);
      expect(await overMaxRes.json()).toEqual({
        error:
          'Requested duration (5 days) exceeds maximum allowed for this item (3 days).',
      });

      const dupApp = buildApp(
        createMockFactory({
          singleItemResult: {
            data: {
              id: 'item-1',
              owner_id: 'owner-2',
              status: 'available',
              max_borrow_days: 5,
            },
            error: null,
          },
          requestsSelectQueue: [{ data: [{ id: 'existing-pending' }], error: null }],
        }).factory
      );

      const dupRes = await dupApp.request(
        '/api/requests',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            item_id: 'item-1',
            start_date: '2026-05-11',
            due_date: '2026-05-12',
          }),
        },
        makeEnv()
      );
      expect(dupRes.status).toBe(400);
      expect(await dupRes.json()).toEqual({
        error: 'You already have an active pending request for this item.',
      });
    });
  });

  describe('Lifecycle transitions: approve, reject, cancel, pickup, return, confirm-return', () => {
    it('approve enforces owner & pending status and uses approve_request RPC', async () => {
      const nonOwnerApp = buildApp(
        createMockFactory({
          singleRequestResult: {
            data: {
              id: 'req-1',
              owner_id: 'other-owner',
              status: 'pending',
              item: { status: 'available' },
            },
            error: null,
          },
        }).factory
      );
      const nonOwnerRes = await nonOwnerApp.request(
        '/api/requests/req-1/approve',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(nonOwnerRes.status).toBe(403);

      const nonPendingApp = buildApp(
        createMockFactory({
          singleRequestResult: {
            data: {
              id: 'req-1',
              owner_id: 'user-1',
              status: 'approved',
              item: { status: 'available' },
            },
            error: null,
          },
        }).factory
      );
      const nonPendingRes = await nonPendingApp.request(
        '/api/requests/req-1/approve',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(nonPendingRes.status).toBe(400);

      const { factory, mocks } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            item_id: 'item-1',
            owner_id: 'user-1',
            status: 'pending',
            item: { status: 'available' },
          },
          error: null,
        },
        rpcResult: {
          data: { id: 'req-1', status: 'approved' },
          error: null,
        },
      });
      const rpcRes = await buildApp(factory).request(
        '/api/requests/req-1/approve',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(rpcRes.status).toBe(200);
      expect(mocks.rpcCalls).toEqual([
        {
          fn: 'approve_request',
          args: { p_request_id: 'req-1', p_owner_id: 'user-1' },
        },
      ]);
      expect(await rpcRes.json()).toEqual({
        message:
          'Request approved successfully. Other pending requests have been declined.',
        request: { id: 'req-1', status: 'approved' },
      });
    });

    it('approve falls back cleanly only when approve_request RPC function is missing (PGRST202)', async () => {
      const { factory, mocks } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            item_id: 'item-1',
            owner_id: 'user-1',
            status: 'pending',
            item: { status: 'available' },
          },
          error: null,
        },
        rpcResult: {
          data: null,
          error: { code: 'PGRST202', message: 'Could not find the function public.approve_request' },
        },
      });

      const res = await buildApp(factory).request(
        '/api/requests/req-1/approve',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        message: 'Request approved successfully.',
      });
      expect(mocks.requestUpdates).toHaveLength(2);
      expect(mocks.requestUpdates[0].payload.status).toBe('approved');
      expect(mocks.requestUpdates[1].payload.status).toBe('rejected');
      expect(mocks.requestUpdates[1].neqs).toEqual([['id', 'req-1']]);
    });

    it('approve returns 409 without fallback when approve_request RPC returns a conflict error (P0001)', async () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { factory, mocks } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            item_id: 'item-1',
            owner_id: 'user-1',
            status: 'pending',
            item: { status: 'available' },
          },
          error: null,
        },
        rpcResult: {
          data: null,
          error: { code: 'P0001', message: 'Request is no longer pending' },
        },
      });

      const res = await buildApp(factory).request(
        '/api/requests/req-1/approve',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({
        error: 'Request is no longer pending',
      });
      expect(mocks.requestUpdates).toHaveLength(0);
      errSpy.mockRestore();
    });

    it('approve returns 500 if fallback update fails', async () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { factory } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            item_id: 'item-1',
            owner_id: 'user-1',
            status: 'pending',
            item: { status: 'available' },
          },
          error: null,
        },
        rpcResult: {
          data: null,
          error: { code: '42883', message: 'function approve_request does not exist' },
        },
        updateRequestQueue: [
          {
            data: null,
            error: { message: 'fallback update failed' },
          },
        ],
      });

      const res = await buildApp(factory).request(
        '/api/requests/req-1/approve',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'Failed to approve request.' });
      errSpy.mockRestore();
    });

    it('reject requires non-empty reason and transitions pending -> rejected', async () => {
      const { factory, mocks } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            owner_id: 'user-1',
            status: 'pending',
          },
          error: null,
        },
      });
      const app = buildApp(factory);

      const emptyRes = await app.request(
        '/api/requests/req-1/reject',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: '   ' }),
        },
        makeEnv()
      );
      expect(emptyRes.status).toBe(400);
      expect(await emptyRes.json()).toEqual({
        error: 'A rejection reason is required.',
      });

      const okRes = await app.request(
        '/api/requests/req-1/reject',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: '  Item reserved for exam  ' }),
        },
        makeEnv()
      );
      expect(okRes.status).toBe(200);
      expect(mocks.requestUpdates[0].payload.rejection_reason).toBe(
        'Item reserved for exam'
      );
    });

    it('cancel allows borrower only on pending requests', async () => {
      const nonBorrowerApp = buildApp(
        createMockFactory({
          singleRequestResult: {
            data: { id: 'req-1', borrower_id: 'other-borrower', status: 'pending' },
            error: null,
          },
        }).factory
      );
      const nonBorrowerRes = await nonBorrowerApp.request(
        '/api/requests/req-1/cancel',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(nonBorrowerRes.status).toBe(403);

      const approvedApp = buildApp(
        createMockFactory({
          singleRequestResult: {
            data: { id: 'req-1', borrower_id: 'user-1', status: 'approved' },
            error: null,
          },
        }).factory
      );
      const approvedRes = await approvedApp.request(
        '/api/requests/req-1/cancel',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(approvedRes.status).toBe(400);

      const okApp = buildApp(
        createMockFactory({
          singleRequestResult: {
            data: { id: 'req-1', borrower_id: 'user-1', status: 'pending' },
            error: null,
          },
        }).factory
      );
      const okRes = await okApp.request(
        '/api/requests/req-1/cancel',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(okRes.status).toBe(200);
    });

    it('pickup transitions approved -> borrowing and marks item borrowed', async () => {
      const { factory, mocks } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            item_id: 'item-1',
            owner_id: 'user-1',
            status: 'approved',
          },
          error: null,
        },
      });
      const res = await buildApp(factory).request(
        '/api/requests/req-1/pickup',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(res.status).toBe(200);
      expect(mocks.requestUpdates[0].payload.status).toBe('borrowing');
      expect(mocks.itemUpdates[0].payload.status).toBe('borrowed');
      expect(mocks.itemUpdates[0].eqs).toEqual([['id', 'item-1']]);
    });

    it('pickup returns 500 when updating item status fails', async () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { factory } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            item_id: 'item-1',
            owner_id: 'user-1',
            status: 'approved',
          },
          error: null,
        },
        updateItemResult: {
          data: null,
          error: { message: 'item update failed' },
        },
      });
      const res = await buildApp(factory).request(
        '/api/requests/req-1/pickup',
        { method: 'POST', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'Failed to record item pickup.' });
      errSpy.mockRestore();
    });

    it('return transitions borrowing -> return_submitted', async () => {
      const { factory, mocks } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            borrower_id: 'user-1',
            status: 'borrowing',
          },
          error: null,
        },
      });
      const res = await buildApp(factory).request(
        '/api/requests/req-1/return',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ condition_note: '  No scratches  ' }),
        },
        makeEnv()
      );
      expect(res.status).toBe(200);
      expect(mocks.requestUpdates[0].payload.status).toBe('return_submitted');
      expect(mocks.requestUpdates[0].payload.return_condition).toBe('No scratches');
    });

    it('confirm-return calls confirm_return RPC and falls back cleanly on RPC error', async () => {
      const { factory: rpcFactory, mocks: rpcMocks } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            item_id: 'item-1',
            owner_id: 'user-1',
            status: 'return_submitted',
          },
          error: null,
        },
        rpcResult: {
          data: { id: 'req-1', status: 'returned' },
          error: null,
        },
      });
      const rpcRes = await buildApp(rpcFactory).request(
        '/api/requests/req-1/confirm-return',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ condition: 'Like New' }),
        },
        makeEnv()
      );
      expect(rpcRes.status).toBe(200);
      expect(rpcMocks.rpcCalls).toEqual([
        {
          fn: 'confirm_return',
          args: {
            p_request_id: 'req-1',
            p_owner_id: 'user-1',
            p_condition: 'Like New',
          },
        },
      ]);

      const { factory: fallbackFactory, mocks: fallbackMocks } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            item_id: 'item-1',
            owner_id: 'user-1',
            status: 'borrowing',
          },
          error: null,
        },
        rpcResult: {
          data: null,
          error: { code: 'PGRST202', message: 'Could not find the function public.confirm_return' },
        },
      });
      const fallbackRes = await buildApp(fallbackFactory).request(
        '/api/requests/req-1/confirm-return',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ condition: '  Good  ' }),
        },
        makeEnv()
      );
      expect(fallbackRes.status).toBe(200);
      expect(fallbackMocks.requestUpdates[0].payload.status).toBe('returned');
      expect(fallbackMocks.itemUpdates[0].payload).toMatchObject({
        status: 'available',
        condition: 'Good',
      });

      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { factory: conflictFactory, mocks: conflictMocks } = createMockFactory({
        singleRequestResult: {
          data: {
            id: 'req-1',
            item_id: 'item-1',
            owner_id: 'user-1',
            status: 'return_submitted',
          },
          error: null,
        },
        rpcResult: {
          data: null,
          error: { code: 'P0001', message: 'Return already confirmed' },
        },
      });
      const conflictRes = await buildApp(conflictFactory).request(
        '/api/requests/req-1/confirm-return',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ condition: 'Good' }),
        },
        makeEnv()
      );
      expect(conflictRes.status).toBe(409);
      expect(await conflictRes.json()).toEqual({ error: 'Return already confirmed' });
      expect(conflictMocks.requestUpdates).toHaveLength(0);
      expect(conflictMocks.itemUpdates).toHaveLength(0);
      errSpy.mockRestore();
    });
  });
});

describe('/api/analytics routes', () => {
  it('GET /api/analytics/me returns stats, normalized recentActivity, and borrowingHistory', async () => {
    const { factory } = createMockFactory({
      countQueue: [
        { count: 4 }, // activeListings
        { count: 1 }, // itemsBorrowing
        { count: 2 }, // incomingPending
        { count: 3 }, // outgoingPending
        { count: 7 }, // completedReturns
      ],
      requestsSelectQueue: [
        {
          data: [
            {
              id: 'req-a1',
              status: 'borrowing',
              item: {
                id: 'item-1',
                has_liability: true,
                liability_amount: '200',
                facebook_url: 'https://evil.com/phish',
              },
            },
          ],
          error: null,
        },
        {
          data: [
            {
              id: 'req-h1',
              status: 'returned',
              item: {
                id: 'item-2',
                has_liability: false,
                liability_amount: 100,
              },
            },
          ],
          error: null,
        },
      ],
    });
    const app = buildApp(factory);

    const unauth = await app.request('/api/analytics/me', {}, makeEnv());
    expect(unauth.status).toBe(401);

    const res = await app.request(
      '/api/analytics/me',
      { headers: { Authorization: 'Bearer tok' } },
      makeEnv()
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      stats: Record<string, number>;
      recentActivity: Array<{ item: Record<string, unknown> }>;
      borrowingHistory: Array<{ item: Record<string, unknown> }>;
    };

    expect(body.stats).toEqual({
      activeListings: 4,
      itemsBorrowing: 1,
      pendingRequests: 5,
      completedReturns: 7,
    });
    expect(body.recentActivity[0].item.liability_amount).toBe(200);
    expect(body.recentActivity[0].item.facebook_url).toBeNull();
    expect(body.borrowingHistory[0].item.liability_amount).toBeNull();
  });

  it('GET /api/analytics/community aggregates topCategories and restricts collegeActivity to CICS/COE/CET/CAFAD', async () => {
    const { factory } = createMockFactory({
      itemsSelectResult: {
        data: [
          { id: '1', category: 'Electronics', status: 'available' },
          { id: '2', category: 'Electronics', status: 'borrowed' },
          { id: '3', category: 'Books', status: 'available' },
          { id: '4', category: null, status: 'available' },
        ],
        error: null,
      },
      requestsSelectQueue: [
        {
          data: [
            { id: 'r1', borrower: { college: 'CICS' } },
            { id: 'r2', borrower: { college: 'CICS' } },
            { id: 'r3', borrower: { college: 'COE' } },
            { id: 'r4', borrower: { college: 'CET' } },
            { id: 'r5', borrower: { college: 'CAFAD' } },
            { id: 'r6', borrower: { college: 'CAS' } },
            { id: 'r7', borrower: null },
          ],
          error: null,
        },
      ],
    });
    const app = buildApp(factory);

    const res = await app.request('/api/analytics/community', {}, makeEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      topCategories: [
        { name: 'Electronics', count: 2 },
        { name: 'Books', count: 1 },
        { name: 'Other', count: 1 },
      ],
      collegeActivity: [
        { college: 'CICS', count: 2 },
        { college: 'COE', count: 1 },
        { college: 'CET', count: 1 },
        { college: 'CAFAD', count: 1 },
      ],
    });
  });
});
