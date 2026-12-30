import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { createItemsRoutes } from '../routes/items';
import type {
  AppEnv,
  StudentProfile,
  SupabaseClientFactory,
  WorkerEnv,
} from '../types/env';
import {
  getImageExtension,
  normalizeItemRecord,
  parseAndValidateFacebookUrl,
  parseAndValidateLiability,
  parseBoolean,
  sanitizeSearchTerm,
  validateImageFile,
  validateImageMagicBytes,
} from '../utils/itemHelpers';

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const WEBP_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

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

interface QueryCallRecord {
  selectArg?: string;
  selectOptions?: unknown;
  eqs: Array<[string, unknown]>;
  ins: Array<[string, unknown[]]>;
  orArg?: string;
  orderArg?: [string, unknown];
  rangeArg?: [number, number];
}

interface MockItemsOptions {
  authUser?: { id: string; email?: string } | null;
  profile?: StudentProfile | null;
  browseResult?: { data: Record<string, unknown>[] | null; count: number | null; error: { message: string } | null };
  mineResult?: { data: Record<string, unknown>[] | null; error: { message: string } | null };
  singleItemResult?: { data: Record<string, unknown> | null; error: { message: string } | null };
  insertResults?: Array<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
  updateResults?: Array<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
  activeRequestsResult?: { data: Array<{ id: string; status: string }> | null; error: { message: string } | null };
  deleteResult?: { error: { message: string } | null };
  uploadError?: { message: string } | null;
  publicUrl?: string;
}

function createItemsMockFactory(options: MockItemsOptions = {}) {
  const queryCalls: QueryCallRecord[] = [];
  const insertPayloads: Record<string, unknown>[] = [];
  const updatePayloads: Record<string, unknown>[] = [];
  let insertCallCount = 0;
  let updateCallCount = 0;

  const getUserMock = vi.fn(async () => ({
    data: {
      user:
        options.authUser !== undefined
          ? options.authUser
          : { id: 'user-1', email: '21-12345@g.batstate-u.edu.ph' },
    },
    error: null,
  }));

  const uploadMock = vi.fn(
    async (
      _fileName: string,
      _bytes: Uint8Array,
      _opts: { contentType: string; upsert: boolean }
    ) => ({
      data: { path: 'uploaded' },
      error: options.uploadError ?? null,
    })
  );

  const getPublicUrlMock = vi.fn((fileName: string) => ({
    data: {
      publicUrl:
        options.publicUrl ??
        `https://example-project.supabase.co/storage/v1/object/public/item-images/${fileName}`,
    },
  }));

  const storageFromMock = vi.fn(() => ({
    upload: uploadMock,
    getPublicUrl: getPublicUrlMock,
  }));

  const deleteMock = vi.fn(() => ({
    eq: vi.fn(async () => options.deleteResult ?? { error: null }),
  }));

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

    if (table === 'borrow_requests') {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            in: vi.fn(
              async () => options.activeRequestsResult ?? { data: [], error: null }
            ),
          })),
        })),
      };
    }

    if (table === 'items') {
      return {
        select: vi.fn((selectArg?: string, selectOptions?: unknown) => {
          const call: QueryCallRecord = {
            selectArg,
            selectOptions,
            eqs: [],
            ins: [],
          };
          queryCalls.push(call);

          const builder: Record<string, unknown> = {
            eq: vi.fn((col: string, val: unknown) => {
              call.eqs.push([col, val]);
              return builder;
            }),
            or: vi.fn((expr: string) => {
              call.orArg = expr;
              return builder;
            }),
            order: vi.fn((col: string, opts: unknown) => {
              call.orderArg = [col, opts];
              return builder;
            }),
            range: vi.fn(async (from: number, to: number) => {
              call.rangeArg = [from, to];
              return (
                options.browseResult ?? {
                  data: [],
                  count: 0,
                  error: null,
                }
              );
            }),
            single: vi.fn(async () => {
              return (
                options.singleItemResult ?? {
                  data: null,
                  error: { message: 'Not found' },
                }
              );
            }),
            then: (
              onFulfilled?: (value: unknown) => unknown,
              onRejected?: (reason: unknown) => unknown
            ) => {
              const result = options.mineResult ?? { data: [], error: null };
              return Promise.resolve(result).then(onFulfilled, onRejected);
            },
          };

          return builder;
        }),
        insert: vi.fn((payload: Record<string, unknown>) => {
          insertPayloads.push(payload);
          const idx = insertCallCount++;
          const result = options.insertResults?.[idx] ??
            options.insertResults?.[0] ?? {
              data: { id: 'item-1', ...payload },
              error: null,
            };
          return {
            select: vi.fn(() => ({
              single: vi.fn(async () => result),
            })),
          };
        }),
        update: vi.fn((payload: Record<string, unknown>) => {
          updatePayloads.push(payload);
          const idx = updateCallCount++;
          const result = options.updateResults?.[idx] ??
            options.updateResults?.[0] ?? {
              data: { id: 'item-1', ...payload },
              error: null,
            };
          return {
            eq: vi.fn(() => ({
              select: vi.fn(() => ({
                single: vi.fn(async () => result),
              })),
            })),
          };
        }),
        delete: deleteMock,
      };
    }

    throw new Error(`Unexpected table: ${table}`);
  });

  const mockAdmin = {
    auth: { getUser: getUserMock },
    from: fromMock,
    storage: { from: storageFromMock },
  };

  const mockAnon = { auth: {} };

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
      queryCalls,
      insertPayloads,
      updatePayloads,
      uploadMock,
      getPublicUrlMock,
      storageFromMock,
      deleteMock,
    },
  };
}

function buildItemsApp(factory: SupabaseClientFactory) {
  const app = new Hono<AppEnv>();
  app.use('*', async (c, next) => {
    c.set('supabaseClientFactory', factory);
    await next();
  });
  app.route('/api/items', createItemsRoutes());
  return app;
}

describe('itemHelpers', () => {
  it('parseBoolean handles booleans, numbers, and strings', () => {
    expect(parseBoolean(true)).toBe(true);
    expect(parseBoolean(1)).toBe(true);
    expect(parseBoolean('true')).toBe(true);
    expect(parseBoolean('YES')).toBe(true);
    expect(parseBoolean('on')).toBe(true);
    expect(parseBoolean('false')).toBe(false);
    expect(parseBoolean(0)).toBe(false);
    expect(parseBoolean(undefined)).toBe(false);
  });

  it('parseAndValidateLiability enforces positive numeric compensation when enabled', () => {
    expect(parseAndValidateLiability({ has_liability: 'false' })).toEqual({
      has_liability: false,
      liability_amount: null,
      liability_terms: null,
    });

    expect(parseAndValidateLiability({ has_liability: true })).toEqual({
      error: 'Compensation amount is required when damage/liability compensation is enabled.',
    });

    expect(
      parseAndValidateLiability({ has_liability: 'true', liability_amount: '-5' })
    ).toEqual({
      error: 'Compensation amount must be a valid positive number greater than 0.',
    });

    expect(
      parseAndValidateLiability({
        has_liability: 'true',
        liability_amount: '150.556',
        liability_terms: '  Repair cost  ',
      })
    ).toEqual({
      has_liability: true,
      liability_amount: 150.56,
      liability_terms: 'Repair cost',
    });
  });

  it('parseAndValidateFacebookUrl permits only facebook.com/fb.com profile links', () => {
    expect(parseAndValidateFacebookUrl('')).toEqual({ facebook_url: null });
    expect(parseAndValidateFacebookUrl('javascript:alert(1)')).toEqual({
      error: 'Facebook Profile Link must use http:// or https://.',
    });
    expect(parseAndValidateFacebookUrl('https://evil.com/user')).toEqual({
      error: 'Please enter a valid Facebook profile link (facebook.com or fb.com).',
    });
    expect(parseAndValidateFacebookUrl('https://www.facebook.com')).toEqual({
      error:
        'Please include a specific Facebook profile path or ID (e.g., https://www.facebook.com/your.profile).',
    });
    expect(parseAndValidateFacebookUrl('https://www.facebook.com/juan.delacruz')).toEqual({
      facebook_url: 'https://www.facebook.com/juan.delacruz',
    });
    expect(parseAndValidateFacebookUrl('https://fb.com/profile.php?id=12345')).toEqual({
      facebook_url: 'https://fb.com/profile.php?id=12345',
    });
  });

  it('normalizeItemRecord normalizes legacy null/invalid liability and facebook_url', () => {
    expect(
      normalizeItemRecord({
        id: 'i1',
        has_liability: true,
        liability_amount: '250.5',
        liability_terms: '  ',
        facebook_url: 'javascript:alert(1)',
      })
    ).toEqual({
      id: 'i1',
      has_liability: true,
      liability_amount: 250.5,
      liability_terms: null,
      facebook_url: null,
    });
  });

  it('validateImageFile enforces MIME whitelist and 5 MB limit', () => {
    const validPng = new File([new Uint8Array([1, 2, 3])], 'photo.png', {
      type: 'image/png',
    });
    expect(validateImageFile(validPng)).toEqual({ ok: true });

    const invalidPdf = new File([new Uint8Array([1, 2, 3])], 'doc.pdf', {
      type: 'application/pdf',
    });
    expect(validateImageFile(invalidPdf)).toEqual({
      ok: false,
      error: 'Invalid image format. Only JPEG, PNG, and WebP are supported.',
    });

    const oversized = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'huge.jpg', {
      type: 'image/jpeg',
    });
    expect(validateImageFile(oversized)).toEqual({
      ok: false,
      error: 'Image file size must be 5 MB or less.',
    });
  });

  it('getImageExtension derives extension strictly from MIME type and ignores client filename', () => {
    expect(getImageExtension(new File([PNG_HEADER], 'evil.html', { type: 'image/png' }))).toBe('.png');
    expect(getImageExtension(new File([JPEG_HEADER], 'photo.svg', { type: 'image/jpeg' }))).toBe('.jpg');
    expect(getImageExtension(new File([WEBP_HEADER], 'pic.exe', { type: 'image/webp' }))).toBe('.webp');
  });

  it('validateImageMagicBytes verifies JPEG, PNG, and WebP signatures', () => {
    expect(validateImageMagicBytes(JPEG_HEADER, 'image/jpeg')).toBe(true);
    expect(validateImageMagicBytes(PNG_HEADER, 'image/png')).toBe(true);
    expect(validateImageMagicBytes(WEBP_HEADER, 'image/webp')).toBe(true);
    expect(validateImageMagicBytes(new Uint8Array([0x3c, 0x73, 0x76, 0x67]), 'image/png')).toBe(false);
    expect(validateImageMagicBytes(JPEG_HEADER, 'image/png')).toBe(false);
  });

  it('sanitizeSearchTerm strips PostgREST filter control characters', () => {
    expect(sanitizeSearchTerm('calc,status.eq.lost)')).toBe('calcstatus.eq.lost');
    expect(sanitizeSearchTerm('  ,,,()*\\"  ')).toBe('');
  });
});

describe('/api/items routes', () => {
  describe('GET /api/items', () => {
    it('applies q, category, college inner join, status, sort, and capped pagination', async () => {
      const { factory, mocks } = createItemsMockFactory({
        browseResult: {
          data: [
            {
              id: 'item-1',
              title: 'Oscilloscope',
              has_liability: false,
              liability_amount: null,
              facebook_url: 'https://www.facebook.com/lender.one',
            },
          ],
          count: 105,
          error: null,
        },
      });
      const app = buildItemsApp(factory);

      const res = await app.request(
        '/api/items?q=oscillo&category=Electronics&college=COE&status=available&sort=title_asc&page=2&limit=999',
        {},
        makeEnv()
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        items: Array<Record<string, unknown>>;
        pagination: Record<string, number>;
      };
      expect(body.items).toHaveLength(1);
      expect(body.items[0].facebook_url).toBe('https://www.facebook.com/lender.one');
      expect(body.pagination).toEqual({
        page: 2,
        limit: 50,
        total: 105,
        totalPages: 3,
      });

      const call = mocks.queryCalls[0];
      expect(call.selectArg).toBe('*, owner:profiles!inner(id, full_name, college, campus)');
      expect(call.eqs).toEqual([
        ['status', 'available'],
        ['category', 'Electronics'],
        ['owner.college', 'COE'],
      ]);
      expect(call.orArg).toBe('title.ilike.%oscillo%,description.ilike.%oscillo%');
      expect(call.orderArg).toEqual(['title', { ascending: true }]);
      expect(call.rangeArg).toEqual([50, 99]);
    });

    it('uses left join when college filter is omitted or All', async () => {
      const { factory, mocks } = createItemsMockFactory({
        browseResult: { data: [], count: 0, error: null },
      });
      const app = buildItemsApp(factory);

      const res = await app.request('/api/items?college=All&status=all&sort=oldest', {}, makeEnv());
      expect(res.status).toBe(200);

      const call = mocks.queryCalls[0];
      expect(call.selectArg).toBe('*, owner:profiles(id, full_name, college, campus)');
      expect(call.eqs).toEqual([]);
      expect(call.orderArg).toEqual(['created_at', { ascending: true }]);
      expect(call.rangeArg).toEqual([0, 11]);
    });

    it('sanitizes q to prevent PostgREST .or() filter injection', async () => {
      const { factory, mocks } = createItemsMockFactory({
        browseResult: { data: [], count: 0, error: null },
      });
      const app = buildItemsApp(factory);

      const injectedRes = await app.request(
        '/api/items?q=calc,status.eq.lost)',
        {},
        makeEnv()
      );
      expect(injectedRes.status).toBe(200);
      expect(mocks.queryCalls[0].orArg).toBe(
        'title.ilike.%calcstatus.eq.lost%,description.ilike.%calcstatus.eq.lost%'
      );

      const onlyControlCharsRes = await app.request(
        '/api/items?q=,,,()*',
        {},
        makeEnv()
      );
      expect(onlyControlCharsRes.status).toBe(200);
      expect(mocks.queryCalls[1].orArg).toBeUndefined();
    });
  });

  describe('GET /api/items/mine & GET /api/items/:id', () => {
    it('returns authenticated user listings on GET /mine', async () => {
      const { factory } = createItemsMockFactory({
        mineResult: {
          data: [{ id: 'item-1', owner_id: 'user-1', title: 'Multimeter' }],
          error: null,
        },
      });
      const app = buildItemsApp(factory);

      const unauth = await app.request('/api/items/mine', {}, makeEnv());
      expect(unauth.status).toBe(401);

      const res = await app.request(
        '/api/items/mine',
        { headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { items: Array<Record<string, unknown>> };
      expect(body.items).toHaveLength(1);
      expect(body.items[0].has_liability).toBe(false);
    });

    it('returns 404 when item is missing and 200 when found on GET /:id', async () => {
      const missingFactory = createItemsMockFactory({
        singleItemResult: { data: null, error: { message: 'Not found' } },
      }).factory;
      const missingRes = await buildItemsApp(missingFactory).request(
        '/api/items/missing-id',
        {},
        makeEnv()
      );
      expect(missingRes.status).toBe(404);

      const foundFactory = createItemsMockFactory({
        singleItemResult: {
          data: { id: 'item-1', title: 'Calipers', has_liability: true, liability_amount: 300 },
          error: null,
        },
      }).factory;
      const foundRes = await buildItemsApp(foundFactory).request(
        '/api/items/item-1',
        {},
        makeEnv()
      );
      expect(foundRes.status).toBe(200);
      const body = (await foundRes.json()) as { item: Record<string, unknown> };
      expect(body.item.liability_amount).toBe(300);
    });
  });

  describe('POST /api/items', () => {
    it('blocks unverified students with 403', async () => {
      const { factory } = createItemsMockFactory({ profile: pendingProfile });
      const app = buildItemsApp(factory);

      const res = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ title: 'Calculator', category: 'Tools' }),
        },
        makeEnv()
      );

      expect(res.status).toBe(403);
      const body = (await res.json()) as { code: string };
      expect(body.code).toBe('UNVERIFIED_ACCOUNT');
    });

    it('accepts multipart/form-data with PNG File, uploads via UUID key, and returns 201', async () => {
      const { factory, mocks } = createItemsMockFactory();
      const app = buildItemsApp(factory);

      const form = new FormData();
      form.append('title', 'Sci Calculator');
      form.append('description', 'Casio fx-991EX');
      form.append('category', 'Electronics');
      form.append('condition', 'Like New');
      form.append('pickup_location', 'CEA Building');
      form.append('max_borrow_days', '5');
      form.append('has_liability', 'true');
      form.append('liability_amount', '800');
      form.append('liability_terms', 'Replace if screen cracks');
      form.append('facebook_url', 'https://www.facebook.com/juan.bsu');
      form.append(
        'image',
        new File([PNG_HEADER], 'calc.png', { type: 'image/png' })
      );

      const res = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer tok' },
          body: form,
        },
        makeEnv()
      );

      expect(res.status).toBe(201);
      const body = (await res.json()) as {
        message: string;
        item: Record<string, unknown>;
      };
      expect(body.message).toBe('Item listed successfully.');
      expect(body.item.title).toBe('Sci Calculator');
      expect(body.item.liability_amount).toBe(800);

      expect(mocks.storageFromMock).toHaveBeenCalledWith('item-images');
      expect(mocks.uploadMock).toHaveBeenCalledTimes(1);
      const [storageKey, fileBytes, uploadOpts] = mocks.uploadMock.mock.calls[0];
      expect(storageKey).toMatch(/^user-1\/\d+_[0-9a-f-]{36}\.png$/);
      expect(fileBytes).toBeInstanceOf(Uint8Array);
      expect(uploadOpts).toEqual({ contentType: 'image/png', upsert: true });
      expect(mocks.insertPayloads[0].image_url).toContain(storageKey);
    });

    it('rejects unsupported MIME type (application/pdf) with 400', async () => {
      const { factory, mocks } = createItemsMockFactory();
      const app = buildItemsApp(factory);

      const form = new FormData();
      form.append('title', 'Lab Manual');
      form.append('category', 'Books');
      form.append(
        'image',
        new File([new Uint8Array([1, 2, 3])], 'manual.pdf', { type: 'application/pdf' })
      );

      const res = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer tok' },
          body: form,
        },
        makeEnv()
      );

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: 'Invalid image format. Only JPEG, PNG, and WebP are supported.',
      });
      expect(mocks.uploadMock).not.toHaveBeenCalled();
    });

    it('rejects > 5 MB image file with 400', async () => {
      const { factory, mocks } = createItemsMockFactory();
      const app = buildItemsApp(factory);

      const form = new FormData();
      form.append('title', 'Camera');
      form.append('category', 'Media');
      form.append(
        'image',
        new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'camera.jpg', {
          type: 'image/jpeg',
        })
      );

      const res = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer tok' },
          body: form,
        },
        makeEnv()
      );

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: 'Image file size must be 5 MB or less.',
      });
      expect(mocks.uploadMock).not.toHaveBeenCalled();
    });

    it('rejects oversized multipart Content-Length (7 MB) before buffering or uploading', async () => {
      const { factory, mocks } = createItemsMockFactory();
      const app = buildItemsApp(factory);

      const res = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'multipart/form-data; boundary=----testboundary',
            'Content-Length': '7340032',
          },
          body: 'not-even-parsed-multipart-body',
        },
        makeEnv()
      );

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: 'Image file size must be 5 MB or less.',
      });
      expect(mocks.uploadMock).not.toHaveBeenCalled();
    });

    it('stores valid PNG claiming evil.html filename strictly as .png', async () => {
      const { factory, mocks } = createItemsMockFactory();
      const app = buildItemsApp(factory);

      const form = new FormData();
      form.append('title', 'Tripod');
      form.append('category', 'Media');
      form.append(
        'image',
        new File([PNG_HEADER], 'evil.html', { type: 'image/png' })
      );

      const res = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer tok' },
          body: form,
        },
        makeEnv()
      );

      expect(res.status).toBe(201);
      expect(mocks.uploadMock).toHaveBeenCalledTimes(1);
      const [storageKey] = mocks.uploadMock.mock.calls[0];
      expect(storageKey).toMatch(/^user-1\/\d+_[0-9a-f-]{36}\.png$/);
    });

    it('rejects non-image bytes claiming image/png with 400 before uploading', async () => {
      const { factory, mocks } = createItemsMockFactory();
      const app = buildItemsApp(factory);

      const form = new FormData();
      form.append('title', 'Fake Image');
      form.append('category', 'Media');
      form.append(
        'image',
        new File([new TextEncoder().encode('<script>alert(1)</script>')], 'fake.png', {
          type: 'image/png',
        })
      );

      const res = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer tok' },
          body: form,
        },
        makeEnv()
      );

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: 'Invalid image format. Only JPEG, PNG, and WebP are supported.',
      });
      expect(mocks.uploadMock).not.toHaveBeenCalled();
    });

    it('returns generic 500 message when storage upload fails', async () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { factory } = createItemsMockFactory({
        uploadError: { message: 'internal bucket ACL secret error' },
      });
      const app = buildItemsApp(factory);

      const form = new FormData();
      form.append('title', 'Lens');
      form.append('category', 'Media');
      form.append(
        'image',
        new File([JPEG_HEADER], 'lens.jpg', { type: 'image/jpeg' })
      );

      const res = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer tok' },
          body: form,
        },
        makeEnv()
      );

      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({
        error: 'Failed to upload item image.',
      });
      errSpy.mockRestore();
    });

    it('accepts application/json and validates liability and facebook_url', async () => {
      const { factory } = createItemsMockFactory();
      const app = buildItemsApp(factory);

      const badLiabilityRes = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: 'Drill',
            category: 'Tools',
            has_liability: true,
            liability_amount: 0,
          }),
        },
        makeEnv()
      );
      expect(badLiabilityRes.status).toBe(400);

      const badFbRes = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: 'Drill',
            category: 'Tools',
            facebook_url: 'https://instagram.com/lender',
          }),
        },
        makeEnv()
      );
      expect(badFbRes.status).toBe(400);

      const validRes = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: 'Drill',
            category: 'Tools',
            has_liability: true,
            liability_amount: 500,
            facebook_url: 'https://fb.com/lender.profile',
          }),
        },
        makeEnv()
      );
      expect(validRes.status).toBe(201);
      const validBody = (await validRes.json()) as { item: Record<string, unknown> };
      expect(validBody.item.facebook_url).toBe('https://fb.com/lender.profile');
    });

    it('falls back gracefully when optional 003/004 columns do not exist yet', async () => {
      const { factory, mocks } = createItemsMockFactory({
        insertResults: [
          {
            data: null,
            error: { message: 'Could not find the facebook_url column of items' },
          },
          {
            data: { id: 'item-fallback', title: 'Ruler', category: 'Tools', owner_id: 'user-1' },
            error: null,
          },
        ],
      });
      const app = buildItemsApp(factory);

      const res = await app.request(
        '/api/items',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ title: 'Ruler', category: 'Tools' }),
        },
        makeEnv()
      );

      expect(res.status).toBe(201);
      expect(mocks.insertPayloads).toHaveLength(2);
      expect('facebook_url' in mocks.insertPayloads[1]).toBe(false);
    });
  });

  describe('PATCH / PUT / availability / DELETE', () => {
    it('rejects non-owners with 403 and blocks status change while borrowed', async () => {
      const nonOwnerFactory = createItemsMockFactory({
        singleItemResult: {
          data: { id: 'item-1', owner_id: 'other-user', status: 'available' },
          error: null,
        },
      }).factory;

      const nonOwnerRes = await buildItemsApp(nonOwnerFactory).request(
        '/api/items/item-1',
        {
          method: 'PATCH',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ title: 'Updated' }),
        },
        makeEnv()
      );
      expect(nonOwnerRes.status).toBe(403);

      const borrowedFactory = createItemsMockFactory({
        singleItemResult: {
          data: { id: 'item-1', owner_id: 'user-1', status: 'borrowed' },
          error: null,
        },
      }).factory;

      const borrowedRes = await buildItemsApp(borrowedFactory).request(
        '/api/items/item-1',
        {
          method: 'PUT',
          headers: {
            Authorization: 'Bearer tok',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: 'available' }),
        },
        makeEnv()
      );
      expect(borrowedRes.status).toBe(400);
      expect(await borrowedRes.json()).toEqual({
        error: 'Cannot change status while item is borrowed.',
      });
    });

    it('updates item with multipart image on PATCH /:id', async () => {
      const { factory, mocks } = createItemsMockFactory({
        singleItemResult: {
          data: {
            id: 'item-1',
            owner_id: 'user-1',
            status: 'available',
            has_liability: false,
          },
          error: null,
        },
        updateResults: [
          {
            data: {
              id: 'item-1',
              owner_id: 'user-1',
              title: 'Updated Tripod',
              status: 'available',
              image_url:
                'https://example-project.supabase.co/storage/v1/object/public/item-images/user-1/img.webp',
            },
            error: null,
          },
        ],
      });
      const app = buildItemsApp(factory);

      const form = new FormData();
      form.append('title', 'Updated Tripod');
      form.append(
        'image',
        new File([WEBP_HEADER], 'tripod.webp', { type: 'image/webp' })
      );

      const res = await app.request(
        '/api/items/item-1',
        {
          method: 'PATCH',
          headers: { Authorization: 'Bearer tok' },
          body: form,
        },
        makeEnv()
      );

      expect(res.status).toBe(200);
      expect(mocks.uploadMock).toHaveBeenCalledTimes(1);
      expect(mocks.updatePayloads[0].title).toBe('Updated Tripod');
      expect(String(mocks.updatePayloads[0].image_url)).toContain('.webp');
    });

    it('toggles availability between available and unavailable unless borrowed', async () => {
      const borrowedFactory = createItemsMockFactory({
        singleItemResult: {
          data: { id: 'item-1', owner_id: 'user-1', status: 'borrowed' },
          error: null,
        },
      }).factory;

      const blockedRes = await buildItemsApp(borrowedFactory).request(
        '/api/items/item-1/availability',
        { method: 'PATCH', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(blockedRes.status).toBe(400);

      const { factory, mocks } = createItemsMockFactory({
        singleItemResult: {
          data: { id: 'item-1', owner_id: 'user-1', status: 'available' },
          error: null,
        },
        updateResults: [
          {
            data: { id: 'item-1', owner_id: 'user-1', status: 'unavailable' },
            error: null,
          },
        ],
      });

      const okRes = await buildItemsApp(factory).request(
        '/api/items/item-1/availability',
        { method: 'PATCH', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(okRes.status).toBe(200);
      const okBody = (await okRes.json()) as { message: string };
      expect(okBody.message).toBe('Item marked as unavailable.');
      expect(mocks.updatePayloads[0].status).toBe('unavailable');
    });

    it('blocks DELETE when approved/borrowing requests exist and deletes cleanly otherwise', async () => {
      const blocked = createItemsMockFactory({
        singleItemResult: {
          data: { id: 'item-1', owner_id: 'user-1', status: 'available' },
          error: null,
        },
        activeRequestsResult: {
          data: [{ id: 'req-1', status: 'approved' }],
          error: null,
        },
      });

      const blockedRes = await buildItemsApp(blocked.factory).request(
        '/api/items/item-1',
        { method: 'DELETE', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(blockedRes.status).toBe(400);
      expect(await blockedRes.json()).toEqual({
        error: 'Cannot delete item while an active or approved borrowing request exists.',
      });
      expect(blocked.mocks.deleteMock).not.toHaveBeenCalled();

      const allowed = createItemsMockFactory({
        singleItemResult: {
          data: { id: 'item-1', owner_id: 'user-1', status: 'available' },
          error: null,
        },
        activeRequestsResult: { data: [], error: null },
      });

      const okRes = await buildItemsApp(allowed.factory).request(
        '/api/items/item-1',
        { method: 'DELETE', headers: { Authorization: 'Bearer tok' } },
        makeEnv()
      );
      expect(okRes.status).toBe(200);
      expect(await okRes.json()).toEqual({ message: 'Listing deleted successfully.' });
      expect(allowed.mocks.deleteMock).toHaveBeenCalledTimes(1);
    });
  });
});
