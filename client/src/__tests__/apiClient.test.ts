import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, ApiError, setUnauthorizedHandler } from '../api/client';

function mockLocation(pathname: string, search = '') {
  Object.defineProperty(window, 'location', {
    writable: true,
    value: {
      pathname,
      search,
      href: `http://localhost:5173${pathname}${search}`,
    },
  });
}

function makeJsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('api client', () => {
  const originalLocation = window.location;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    setUnauthorizedHandler(null);
    mockLocation('/dashboard');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setUnauthorizedHandler(null);
    Object.defineProperty(window, 'location', {
      writable: true,
      value: originalLocation,
    });
  });

  it("sends credentials: 'same-origin' and omits Content-Type for FormData", async () => {
    fetchMock.mockResolvedValueOnce(makeJsonResponse({ item: { id: '1' } }, 201));

    const formData = new FormData();
    formData.append('title', 'Scientific Calculator');

    await api.post('/items', formData);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/items');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(init.body).toBe(formData);
    expect(init.headers).toEqual({});
  });

  it('sets Content-Type application/json for JSON payloads', async () => {
    fetchMock.mockResolvedValueOnce(makeJsonResponse({ user: { id: 'u1' } }, 200));

    await api.post('/auth/login', { email: 'a@g.batstate-u.edu.ph', password: 'secret' });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/auth/login');
    expect(init.credentials).toBe('same-origin');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(init.body).toBe(JSON.stringify({ email: 'a@g.batstate-u.edu.ph', password: 'secret' }));
  });

  it('invokes unauthorized handler on 401 for protected paths', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockLocation('/my-listings', '?tab=incoming');

    fetchMock.mockResolvedValueOnce(makeJsonResponse({ error: 'Authentication required.' }, 401));

    await expect(api.get('/items/mine')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).toHaveBeenCalledWith('/my-listings?tab=incoming');
  });

  it.each([
    '/',
    '/index.html',
    '/browse',
    '/browse.html',
    '/signin',
    '/signin.html',
    '/signup',
    '/signup.html',
    '/check-email',
    '/check-email.html',
    '/auth-callback',
    '/auth-callback.html',
  ])(
    'does NOT invoke unauthorized handler on 401 for public path %s',
    async (publicPath) => {
      const onUnauthorized = vi.fn();
      setUnauthorizedHandler(onUnauthorized);
      mockLocation(publicPath);

      fetchMock.mockResolvedValueOnce(makeJsonResponse({ error: 'Unauthorized' }, 401));

      await expect(api.get('/auth/me')).rejects.toBeInstanceOf(ApiError);
      expect(onUnauthorized).not.toHaveBeenCalled();
    }
  );

  it('does NOT invoke unauthorized handler on 401 when skipAuthRedirect is true', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockLocation('/dashboard');

    fetchMock.mockResolvedValueOnce(makeJsonResponse({ error: 'Unauthorized' }, 401));

    await expect(api.get('/auth/me', { skipAuthRedirect: true })).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('throws ApiError with status and backend error message on non-2xx responses', async () => {
    fetchMock.mockResolvedValueOnce(
      makeJsonResponse({ error: 'Item not found.' }, 404)
    );

    try {
      await api.get('/items/missing-id');
      expect.unreachable('Expected api.get to throw ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(404);
      expect(apiErr.message).toBe('Item not found.');
      expect(apiErr.data).toEqual({ error: 'Item not found.' });
    }
  });
});
