const API_BASE = '/api';

const PUBLIC_AUTH_PATHS = new Set<string>([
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
]);

export type UnauthorizedHandler = (currentPath: string) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Registers a callback (typically wired to React Router navigation) invoked when
 * a protected request receives a 401 response on a non-public route.
 */
export function setUnauthorizedHandler(fn: UnauthorizedHandler | null): void {
  unauthorizedHandler = fn;
}

export class ApiError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(message: string, status: number, data: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body' | 'method' | 'headers'> {
  headers?: Record<string, string>;
  skipAuthRedirect?: boolean;
}

interface InternalRequestOptions extends RequestOptions {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: BodyInit;
}

function hasContentTypeHeader(headers: Record<string, string>): boolean {
  return Object.keys(headers).some((key) => key.toLowerCase() === 'content-type');
}

function extractErrorMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error;
    }
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message;
    }
  }
  return `Request failed with status ${status}`;
}

async function request<T>(endpoint: string, options: InternalRequestOptions): Promise<T> {
  const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const { skipAuthRedirect, headers: customHeaders, body, method, ...rest } = options;

  const headers: Record<string, string> = { ...(customHeaders ?? {}) };
  if (body !== undefined && !(body instanceof FormData) && !hasContentTypeHeader(headers)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    ...rest,
    method,
    body,
    headers,
    credentials: 'same-origin',
  });

  if (response.status === 401) {
    const currentPath = window.location.pathname;
    if (!PUBLIC_AUTH_PATHS.has(currentPath) && !skipAuthRedirect && unauthorizedHandler) {
      unauthorizedHandler(`${currentPath}${window.location.search}`);
    }
  }

  const contentType = response.headers?.get('content-type') ?? '';
  let data: unknown;
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = { text: await response.text() };
  }

  if (!response.ok) {
    throw new ApiError(extractErrorMessage(data, response.status), response.status, data);
  }

  return data as T;
}

function serializeBody(body: unknown): BodyInit | undefined {
  if (body === undefined) return undefined;
  return body instanceof FormData ? body : JSON.stringify(body);
}

export const api = {
  get: <T>(endpoint: string, options: RequestOptions = {}): Promise<T> =>
    request<T>(endpoint, { ...options, method: 'GET' }),

  post: <T>(endpoint: string, body?: unknown, options: RequestOptions = {}): Promise<T> =>
    request<T>(endpoint, { ...options, method: 'POST', body: serializeBody(body) }),

  patch: <T>(endpoint: string, body?: unknown, options: RequestOptions = {}): Promise<T> =>
    request<T>(endpoint, { ...options, method: 'PATCH', body: serializeBody(body) }),

  put: <T>(endpoint: string, body?: unknown, options: RequestOptions = {}): Promise<T> =>
    request<T>(endpoint, { ...options, method: 'PUT', body: serializeBody(body) }),

  delete: <T>(endpoint: string, options: RequestOptions = {}): Promise<T> =>
    request<T>(endpoint, { ...options, method: 'DELETE' }),
};
