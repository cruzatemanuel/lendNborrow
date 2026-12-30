const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export type LiabilityValidationResult =
  | { error: string }
  | {
      has_liability: boolean;
      liability_amount: number | null;
      liability_terms: string | null;
    };

export type FacebookUrlValidationResult =
  | { error: string }
  | { facebook_url: string | null };

export type ImageValidationResult =
  | { ok: true; error?: undefined }
  | { ok: false; error: string };

/**
 * Coerces form or JSON boolean inputs cleanly.
 */
export function parseBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
  }
  return false;
}

/**
 * Validates and sanitizes damage/liability compensation fields.
 */
export function parseAndValidateLiability(
  body: Record<string, unknown> = {},
  existingItem: Record<string, unknown> | null = null
): LiabilityValidationResult {
  const hasLiabilityInput =
    body.has_liability !== undefined
      ? parseBoolean(body.has_liability)
      : Boolean(existingItem?.has_liability);

  if (!hasLiabilityInput) {
    return {
      has_liability: false,
      liability_amount: null,
      liability_terms: null,
    };
  }

  const rawAmount =
    body.liability_amount !== undefined
      ? body.liability_amount
      : existingItem?.liability_amount;

  if (rawAmount === undefined || rawAmount === null || String(rawAmount).trim() === '') {
    return {
      error: 'Compensation amount is required when damage/liability compensation is enabled.',
    };
  }

  const parsedAmount = Number(rawAmount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return {
      error: 'Compensation amount must be a valid positive number greater than 0.',
    };
  }

  if (parsedAmount > 99999999.99) {
    return {
      error: 'Compensation amount exceeds the maximum allowed limit.',
    };
  }

  const roundedAmount = Math.round(parsedAmount * 100) / 100;

  const rawTerms =
    body.liability_terms !== undefined
      ? body.liability_terms
      : existingItem?.liability_terms;

  const trimmedTerms =
    rawTerms !== undefined && rawTerms !== null ? String(rawTerms).trim() : '';

  return {
    has_liability: true,
    liability_amount: roundedAmount,
    liability_terms: trimmedTerms.length > 0 ? trimmedTerms : null,
  };
}

function isAllowedFacebookHost(hostname: string): boolean {
  const host = String(hostname || '').toLowerCase();
  return (
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'fb.com' ||
    host.endsWith('.fb.com')
  );
}

/**
 * Validates and sanitizes an optional lender Facebook profile URL.
 * Rejects non-HTTP(S) schemes and non-Facebook domains.
 */
export function parseAndValidateFacebookUrl(
  rawValue: unknown
): FacebookUrlValidationResult {
  if (rawValue === undefined || rawValue === null) {
    return { facebook_url: null };
  }

  const trimmed = String(rawValue).trim();
  if (trimmed === '') {
    return { facebook_url: null };
  }

  if (trimmed.length > 500) {
    return { error: 'Facebook Profile Link must be 500 characters or fewer.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      error:
        'Facebook Profile Link must be a valid http:// or https:// URL (e.g., https://www.facebook.com/your.profile).',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      error: 'Facebook Profile Link must use http:// or https://.',
    };
  }

  if (!isAllowedFacebookHost(parsed.hostname)) {
    return {
      error: 'Please enter a valid Facebook profile link (facebook.com or fb.com).',
    };
  }

  const cleanPath = (parsed.pathname || '').replace(/\/+$/, '');
  if (!cleanPath && !parsed.searchParams.has('id')) {
    return {
      error:
        'Please include a specific Facebook profile path or ID (e.g., https://www.facebook.com/your.profile).',
    };
  }

  return { facebook_url: parsed.toString() };
}

function sanitizeStoredFacebookUrl(rawValue: unknown): string | null {
  if (typeof rawValue !== 'string' || !rawValue.trim()) return null;
  try {
    const parsed = new URL(rawValue.trim());
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      isAllowedFacebookHost(parsed.hostname)
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Normalizes an item record so liability and `facebook_url` fields are consistently
 * typed even for legacy records where values are null or false.
 */
export function normalizeItemRecord<T>(item: T): T {
  if (!item || typeof item !== 'object') return item;
  const record = item as Record<string, unknown>;
  const hasLiability = Boolean(record.has_liability);
  const parsedAmount =
    hasLiability &&
    record.liability_amount !== null &&
    record.liability_amount !== undefined
      ? Number(record.liability_amount)
      : null;
  const cleanAmount =
    parsedAmount !== null && Number.isFinite(parsedAmount) && parsedAmount > 0
      ? Math.round(parsedAmount * 100) / 100
      : null;
  const cleanTerms =
    hasLiability &&
    typeof record.liability_terms === 'string' &&
    record.liability_terms.trim()
      ? record.liability_terms.trim()
      : null;

  return {
    ...record,
    has_liability: hasLiability && cleanAmount !== null,
    liability_amount: hasLiability ? cleanAmount : null,
    liability_terms: hasLiability && cleanAmount !== null ? cleanTerms : null,
    facebook_url: sanitizeStoredFacebookUrl(record.facebook_url),
  } as T;
}

/**
 * Validates an uploaded Web `File` against the allowed image MIME types and 5 MB limit.
 */
export function validateImageFile(file: File): ImageValidationResult {
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    return {
      ok: false,
      error: 'Invalid image format. Only JPEG, PNG, and WebP are supported.',
    };
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      ok: false,
      error: 'Image file size must be 5 MB or less.',
    };
  }

  return { ok: true };
}

/**
 * Derives a safe lowercase file extension from `file.name` or its MIME type.
 */
export function getImageExtension(file: File): string {
  const baseName = (file.name || '').trim().split(/[/\\]/).pop() ?? '';
  const lastDot = baseName.lastIndexOf('.');
  if (lastDot > 0 && lastDot < baseName.length - 1) {
    const ext = baseName.slice(lastDot).toLowerCase();
    if (/^\.[a-z0-9]+$/.test(ext)) {
      return ext;
    }
  }
  return MIME_TO_EXT[file.type] ?? '.jpg';
}
