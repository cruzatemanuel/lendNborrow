import { getCookie } from 'hono/cookie';
import { defineMiddleware } from 'hono/handler';
import { resolveSupabaseClients } from '../services/supabase';
import type { AppEnv, StudentProfile } from '../types/env';
import { logError } from '../utils/logger';

/**
 * Verifies that the incoming request has a valid Supabase auth session token
 * from the `access_token` httpOnly cookie or `Authorization: Bearer` header.
 * Attaches `user` and `profile` to `c.var`.
 */
export const requireAuth = defineMiddleware<AppEnv>(async (c, next) => {
  const clients = resolveSupabaseClients(c);
  if (!clients) {
    return c.json(
      {
        error: 'Supabase is not configured. Please set credentials in server/.env.',
      },
      503
    );
  }

  const cookieToken = getCookie(c, 'access_token');
  const authHeader = c.req.header('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : undefined;
  const token = cookieToken || bearerToken || null;

  if (!token) {
    return c.json({ error: 'Authentication required. Please sign in.' }, 401);
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await clients.supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return c.json({ error: 'Session expired or invalid. Please sign in again.' }, 401);
    }

    const { data: profile, error: profileError } = await clients.supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      return c.json({ error: 'Student profile not found.' }, 401);
    }

    c.set('user', user);
    c.set('profile', profile as StudentProfile);
    await next();
  } catch (err) {
    logError({
      event: 'auth_verification_error',
      message: err instanceof Error ? err.message : String(err),
    });
    return c.json({ error: 'Internal authentication error.' }, 500);
  }
});

/**
 * Ensures that the authenticated student has `active` verification status AND
 * completed mandatory profile fields (`full_name`, `student_number`, `college`)
 * before creating listings or submitting borrow requests.
 */
export const requireActiveVerifiedStudent = defineMiddleware<AppEnv>(async (c, next) => {
  const profile = c.get('profile');
  if (!profile) {
    return c.json({ error: 'Authentication required.' }, 401);
  }

  if (profile.verification_status !== 'active') {
    return c.json(
      {
        error:
          'Your account is pending institutional email confirmation. Please verify your email.',
        code: 'UNVERIFIED_ACCOUNT',
      },
      403
    );
  }

  const isProfileComplete =
    Boolean(profile.full_name && profile.full_name.trim()) &&
    Boolean(profile.student_number && profile.student_number.trim()) &&
    Boolean(profile.college && profile.college.trim());

  if (!isProfileComplete) {
    return c.json(
      {
        error:
          'Please complete your student profile (full name, student number, and college) before continuing.',
        code: 'INCOMPLETE_PROFILE',
      },
      403
    );
  }

  await next();
});
