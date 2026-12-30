export const BATSTATEU_EMAIL_REGEX = /^[^@\s]+@g\.batstate-u\.edu\.ph$/i;

export function isBatStateUEmail(email: string): boolean {
  return BATSTATEU_EMAIL_REGEX.test(email.trim());
}

export type FacebookUrlValidationResult =
  | { valid: true; url: string | null }
  | { valid: false; error: string };

/**
 * Validates an optional Facebook profile URL on the client.
 * Allows empty values (returns `{ valid: true, url: null }`) and requires
 * a valid http(s)://facebook.com or fb.com profile link when provided.
 */
export function validateFacebookProfileUrl(
  rawValue: string | null | undefined
): FacebookUrlValidationResult {
  if (rawValue === undefined || rawValue === null) {
    return { valid: true, url: null };
  }

  const trimmed = String(rawValue).trim();
  if (trimmed === '') {
    return { valid: true, url: null };
  }

  if (trimmed.length > 500) {
    return {
      valid: false,
      error: 'Facebook Profile Link must be 500 characters or fewer.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error:
        'Please enter a valid http:// or https:// Facebook URL (e.g., https://www.facebook.com/your.profile).',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Facebook Profile Link must start with http:// or https://.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isFacebookDomain =
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'fb.com' ||
    host.endsWith('.fb.com');

  if (!isFacebookDomain) {
    return {
      valid: false,
      error: 'Please enter a valid Facebook profile link on facebook.com or fb.com.',
    };
  }

  const cleanPath = (parsed.pathname || '').replace(/\/+$/, '');
  if (!cleanPath && !parsed.searchParams.has('id')) {
    return {
      valid: false,
      error:
        'Please enter your full Facebook profile link (e.g., https://www.facebook.com/your.profile).',
    };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Returns a sanitized http(s) Facebook profile URL for rendering, or null if absent/invalid.
 */
export function getSafeFacebookUrl(
  itemOrUrl: { facebook_url?: string | null } | string | null | undefined
): string | null {
  const raw =
    itemOrUrl && typeof itemOrUrl === 'object' ? itemOrUrl.facebook_url : itemOrUrl;
  const result = validateFacebookProfileUrl(raw);
  return result.valid ? result.url : null;
}
