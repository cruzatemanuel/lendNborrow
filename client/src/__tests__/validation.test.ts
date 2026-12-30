import { describe, it, expect } from 'vitest';
import { formatPesoAmount, hasItemLiability } from '../utils/format';
import {
  validateFacebookProfileUrl,
  getSafeFacebookUrl,
  isBatStateUEmail,
} from '../utils/validation';
import { prepareImageForUpload } from '../utils/imageUpload';

describe('format helpers', () => {
  it('formatPesoAmount formats positive numbers and returns null for non-positive or invalid values', () => {
    expect(formatPesoAmount(1500)).toBe('₱1,500.00');
    expect(formatPesoAmount('250.5')).toBe('₱250.50');
    expect(formatPesoAmount(0)).toBeNull();
    expect(formatPesoAmount(-100)).toBeNull();
    expect(formatPesoAmount(null)).toBeNull();
    expect(formatPesoAmount(undefined)).toBeNull();
    expect(formatPesoAmount('')).toBeNull();
    expect(formatPesoAmount(Number.NaN)).toBeNull();
  });

  it('hasItemLiability returns true only when has_liability is true and liability_amount > 0', () => {
    expect(hasItemLiability({ has_liability: true, liability_amount: 500 })).toBe(true);
    expect(hasItemLiability({ has_liability: false, liability_amount: 500 })).toBe(false);
    expect(hasItemLiability({ has_liability: true, liability_amount: 0 })).toBe(false);
    expect(hasItemLiability({ has_liability: true, liability_amount: null })).toBe(false);
    expect(hasItemLiability(null)).toBe(false);
  });
});

describe('validation helpers', () => {
  it('validateFacebookProfileUrl handles empty, valid FB links, and invalid URLs/domains', () => {
    expect(validateFacebookProfileUrl('')).toEqual({ valid: true, url: null });
    expect(validateFacebookProfileUrl('   ')).toEqual({ valid: true, url: null });
    expect(validateFacebookProfileUrl(null)).toEqual({ valid: true, url: null });

    expect(validateFacebookProfileUrl('https://www.facebook.com/user')).toEqual({
      valid: true,
      url: 'https://www.facebook.com/user',
    });
    expect(validateFacebookProfileUrl('https://fb.com/profile.php?id=12345')).toEqual({
      valid: true,
      url: 'https://fb.com/profile.php?id=12345',
    });

    const nonFb = validateFacebookProfileUrl('https://example.com/user');
    expect(nonFb.valid).toBe(false);

    const rootOnly = validateFacebookProfileUrl('https://facebook.com/');
    expect(rootOnly.valid).toBe(false);

    const badProtocol = validateFacebookProfileUrl('javascript:alert(1)');
    expect(badProtocol.valid).toBe(false);
  });

  it('getSafeFacebookUrl extracts and sanitizes facebook_url from item or string', () => {
    expect(getSafeFacebookUrl({ facebook_url: 'https://www.facebook.com/juan.delacruz' })).toBe(
      'https://www.facebook.com/juan.delacruz'
    );
    expect(getSafeFacebookUrl({ facebook_url: 'https://evil.com/phish' })).toBeNull();
    expect(getSafeFacebookUrl(null)).toBeNull();
  });

  it('isBatStateUEmail validates @g.batstate-u.edu.ph emails strictly', () => {
    expect(isBatStateUEmail('21-12345@g.batstate-u.edu.ph')).toBe(true);
    expect(isBatStateUEmail('  Student@G.BATSTATE-U.EDU.PH  ')).toBe(true);
    expect(isBatStateUEmail('student@gmail.com')).toBe(false);
    expect(isBatStateUEmail('student@batstate-u.edu.ph')).toBe(false);
    expect(isBatStateUEmail('')).toBe(false);
  });
});

describe('imageUpload DE Phase 2 seam', () => {
  it('prepareImageForUpload resolves to the same File instance as a pass-through', async () => {
    const file = new File(['dummy-bytes'], 'calculator.jpg', { type: 'image/jpeg' });
    const result = await prepareImageForUpload(file);
    expect(result).toBeInstanceOf(File);
    expect(result).toBe(file);
  });
});
