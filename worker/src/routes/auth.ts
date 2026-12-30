import type { Context } from 'hono';
import { Hono } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { getWorkerConfig } from '../config/env';
import { requireAuth } from '../middleware/auth';
import { requireSupabase } from '../services/supabase';
import type { AppEnv } from '../types/env';
import { logError } from '../utils/logger';

// Strict regex check for BatStateU institutional email
const BATSTATEU_EMAIL_REGEX = /^[^@\s]+@g\.batstate-u\.edu\.ph$/i;

// Official Alangilan Campus Colleges
const ALANGILAN_COLLEGES = ['CICS', 'COE', 'CET', 'CAFAD'] as const;

const SESSION_COOKIE_NAME = 'access_token';
const DEFAULT_SESSION_MAX_AGE_SECONDS = 7 * 24 * 3600;
const INVALID_COLLEGE_ERROR =
  'Invalid college. Allowed Alangilan Campus colleges are CICS, COE, CET, and CAFAD.';

/**
 * Sets the standard `httpOnly` session cookie with `Secure` enabled on HTTPS requests.
 */
function setSessionCookie(
  c: Context<AppEnv>,
  token: string,
  expiresInSeconds = DEFAULT_SESSION_MAX_AGE_SECONDS
): void {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    maxAge: expiresInSeconds,
    path: '/',
  });
}

async function parseJsonBody(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  const parsed = await c.req.json<unknown>().catch(() => ({}));
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function isAllowedCollege(college: string): boolean {
  return (ALANGILAN_COLLEGES as readonly string[]).includes(college);
}

/**
 * Creates the `/api/auth` router mirroring all 8 Express auth endpoints.
 */
export function createAuthRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  /**
   * GET /api/auth/config
   * Tells frontend if Google OAuth is enabled, expected email domain, and Supabase readiness.
   */
  router.get('/config', (c) => {
    const config = getWorkerConfig(c.env, c.req.url);
    return c.json({
      googleAuthEnabled: config.googleAuthEnabled,
      allowedEmailDomain: config.allowedEmailDomain,
      configured: config.isSupabaseConfigured,
    });
  });

  /**
   * POST /api/auth/register
   * Enforces BatStateU GSuite institutional email domain.
   */
  router.post('/register', requireSupabase, async (c) => {
    const body = await parseJsonBody(c);
    const cleanEmail = asString(body.email).trim().toLowerCase();
    const password = asString(body.password);

    if (!cleanEmail || !BATSTATEU_EMAIL_REGEX.test(cleanEmail)) {
      return c.json(
        {
          error:
            'Registration restricted: only BatStateU GSuite accounts (@g.batstate-u.edu.ph) are allowed.',
        },
        400
      );
    }

    if (!password || password.length < 6) {
      return c.json({ error: 'Password must be at least 6 characters long.' }, 400);
    }

    const rawCollege = asString(body.college).trim();
    const cleanCollege = rawCollege.toUpperCase();
    if (cleanCollege && !isAllowedCollege(cleanCollege)) {
      return c.json({ error: INVALID_COLLEGE_ERROR }, 400);
    }

    const fullName = asString(body.full_name).trim();
    const studentNumber = asString(body.student_number).trim();
    const campus = asString(body.campus).trim() || 'Alangilan';
    const contact = asString(body.contact).trim();

    const { appBaseUrl } = getWorkerConfig(c.env, c.req.url);
    const supabaseAnon = c.var.supabaseAnon!;
    const supabaseAdmin = c.var.supabaseAdmin!;

    try {
      const { data: authData, error: authError } = await supabaseAnon.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: `${appBaseUrl}/signin.html?confirmed=1`,
          data: {
            full_name: fullName,
            student_number: studentNumber,
            college: rawCollege,
            campus,
            contact,
          },
        },
      });

      if (authError) {
        return c.json({ error: authError.message }, 400);
      }

      const userId = authData.user?.id;
      if (!userId) {
        return c.json({ error: 'Failed to create user account.' }, 500);
      }

      const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
        id: userId,
        email: cleanEmail,
        full_name: fullName,
        student_number: studentNumber,
        college: rawCollege,
        campus,
        contact,
        verification_status: 'pending',
      });

      if (profileError) {
        logError({
          event: 'auth_register_profile_error',
          message: profileError.message,
        });
        await supabaseAdmin.auth.admin.deleteUser(userId);
        return c.json(
          {
            error: `Failed to initialize student profile: ${profileError.message}`,
          },
          500
        );
      }

      return c.json(
        {
          message:
            'Registration successful! Please check your BatStateU GSuite inbox to confirm your account.',
          email: cleanEmail,
        },
        201
      );
    } catch (err) {
      logError({
        event: 'auth_register_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Registration failed due to a server error.' }, 500);
    }
  });

  /**
   * POST /api/auth/login
   * Validates credentials, auto-activates confirmed users, and sets httpOnly cookie.
   */
  router.post('/login', requireSupabase, async (c) => {
    const body = await parseJsonBody(c);
    const cleanEmail = asString(body.email).trim().toLowerCase();
    const password = asString(body.password);

    if (!cleanEmail || !password) {
      return c.json({ error: 'Email and password are required.' }, 400);
    }

    const supabaseAnon = c.var.supabaseAnon!;
    const supabaseAdmin = c.var.supabaseAdmin!;

    try {
      const { data: authData, error: authError } = await supabaseAnon.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (authError) {
        return c.json({ error: authError.message }, 401);
      }

      const user = authData.user;
      const session = authData.session;

      if (!session || !session.access_token || !user) {
        return c.json(
          {
            error: 'Unable to establish session. Please verify your email first if prompted.',
          },
          401
        );
      }

      const { data: profile, error: profileError } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profileError && profileError.code !== 'PGRST116') {
        logError({
          event: 'auth_login_profile_fetch_error',
          message: profileError.message,
        });
        return c.json({ error: 'Sign in failed due to a server error.' }, 500);
      }

      let currentProfile = profile;

      if (
        user.email_confirmed_at &&
        (!currentProfile || currentProfile.verification_status === 'pending')
      ) {
        const { data: updated, error: updateError } = await supabaseAdmin
          .from('profiles')
          .upsert({
            id: user.id,
            email: user.email,
            verification_status: 'active',
            updated_at: new Date().toISOString(),
          })
          .select()
          .single();

        if (updateError) {
          logError({
            event: 'auth_login_profile_activate_error',
            message: updateError.message,
          });
        } else if (updated) {
          currentProfile = updated;
        }
      }

      setSessionCookie(
        c,
        session.access_token,
        session.expires_in || DEFAULT_SESSION_MAX_AGE_SECONDS
      );

      return c.json({
        message: 'Signed in successfully.',
        user: currentProfile || {
          id: user.id,
          email: user.email,
          verification_status: user.email_confirmed_at ? 'active' : 'pending',
        },
      });
    } catch (err) {
      logError({
        event: 'auth_login_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Sign in failed due to a server error.' }, 500);
    }
  });

  /**
   * POST /api/auth/logout
   * Clears the session cookie.
   */
  router.post('/logout', (c) => {
    deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' });
    return c.json({ message: 'Signed out successfully.' });
  });

  /**
   * GET /api/auth/me
   * Returns current authenticated user profile.
   */
  router.get('/me', requireAuth, (c) => {
    return c.json({ user: c.var.profile });
  });

  /**
   * PATCH /api/auth/profile
   * Updates student profile while preserving immutable fields once set.
   */
  router.patch('/profile', requireAuth, async (c) => {
    const body = await parseJsonBody(c);
    const profile = c.var.profile!;
    const user = c.var.user!;
    const supabaseAdmin = c.var.supabaseAdmin!;

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.full_name !== undefined && !profile.full_name && typeof body.full_name === 'string') {
      updates.full_name = body.full_name.trim();
    }
    if (
      body.student_number !== undefined &&
      !profile.student_number &&
      typeof body.student_number === 'string'
    ) {
      updates.student_number = body.student_number.trim();
    }
    if (body.college !== undefined) {
      const cleanCollege = asString(body.college).trim().toUpperCase();
      if (cleanCollege && !isAllowedCollege(cleanCollege)) {
        return c.json({ error: INVALID_COLLEGE_ERROR }, 400);
      }
      updates.college = cleanCollege;
    }
    if (body.campus !== undefined) {
      updates.campus = 'Alangilan';
    }
    if (body.contact !== undefined && typeof body.contact === 'string') {
      updates.contact = body.contact.trim();
    }
    if (body.avatar_url !== undefined) {
      updates.avatar_url = body.avatar_url;
    }

    try {
      const { data: updatedProfile, error } = await supabaseAdmin
        .from('profiles')
        .update(updates)
        .eq('id', user.id)
        .select()
        .single();

      if (error) {
        return c.json({ error: error.message }, 400);
      }

      return c.json({
        message: 'Profile updated successfully.',
        user: updatedProfile,
      });
    } catch (err) {
      logError({
        event: 'auth_profile_update_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to update profile.' }, 500);
    }
  });

  /**
   * GET /api/auth/google/start
   * Generates Google OAuth redirect URL (only when enabled).
   */
  router.get('/google/start', requireSupabase, async (c) => {
    const config = getWorkerConfig(c.env, c.req.url);
    if (!config.googleAuthEnabled) {
      return c.json({ error: 'Google authentication is currently disabled.' }, 400);
    }

    const supabaseAnon = c.var.supabaseAnon!;

    try {
      const { data, error } = await supabaseAnon.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${config.appBaseUrl}/auth-callback.html`,
          queryParams: {
            hd: 'g.batstate-u.edu.ph',
          },
        },
      });

      if (error) {
        return c.json({ error: error.message }, 400);
      }

      return c.json({ url: data.url });
    } catch (err) {
      logError({
        event: 'auth_google_start_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to initiate Google sign in.' }, 500);
    }
  });

  /**
   * POST /api/auth/google/session
   * Validates Google OAuth callback token, enforces institutional domain,
   * deletes unauthorized accounts, and sets session cookie.
   */
  router.post('/google/session', requireSupabase, async (c) => {
    const config = getWorkerConfig(c.env, c.req.url);
    if (!config.googleAuthEnabled) {
      return c.json({ error: 'Google authentication is currently disabled.' }, 400);
    }

    const body = await parseJsonBody(c);
    const accessToken = asString(body.access_token).trim();
    if (!accessToken) {
      return c.json({ error: 'Missing access token.' }, 400);
    }

    const supabaseAdmin = c.var.supabaseAdmin!;

    try {
      const {
        data: { user },
        error: authError,
      } = await supabaseAdmin.auth.getUser(accessToken);

      if (authError || !user) {
        return c.json({ error: 'Invalid Google session token.' }, 401);
      }

      const email = (user.email || '').trim().toLowerCase();

      if (!BATSTATEU_EMAIL_REGEX.test(email)) {
        await supabaseAdmin.auth.admin.deleteUser(user.id);
        return c.json(
          {
            error:
              'Only BatStateU GSuite accounts (@g.batstate-u.edu.ph) are permitted. Access was denied.',
          },
          403
        );
      }

      const { data: existingProfile, error: profileError } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profileError && profileError.code !== 'PGRST116') {
        logError({
          event: 'auth_google_profile_fetch_error',
          message: profileError.message,
        });
        return c.json({ error: 'Internal error processing Google session.' }, 500);
      }

      let profile = existingProfile;

      if (!profile) {
        const meta = (user.user_metadata || {}) as Record<string, unknown>;
        const fullName = asString(meta.full_name) || asString(meta.name);
        const avatarUrl =
          typeof meta.avatar_url === 'string'
            ? meta.avatar_url
            : typeof meta.picture === 'string'
              ? meta.picture
              : null;

        const { data: newProfile, error: createError } = await supabaseAdmin
          .from('profiles')
          .insert({
            id: user.id,
            email,
            full_name: fullName,
            avatar_url: avatarUrl,
            verification_status: 'active',
          })
          .select()
          .single();

        if (createError) {
          logError({
            event: 'auth_google_profile_create_error',
            message: createError.message,
          });
          return c.json({ error: 'Failed to initialize profile for Google user.' }, 500);
        }
        profile = newProfile;
      } else if (profile.verification_status === 'pending') {
        const { data: updated, error: updateError } = await supabaseAdmin
          .from('profiles')
          .update({ verification_status: 'active' })
          .eq('id', user.id)
          .select()
          .single();
        if (updateError) {
          logError({
            event: 'auth_google_profile_activate_error',
            message: updateError.message,
          });
        } else if (updated) {
          profile = updated;
        }
      }

      setSessionCookie(c, accessToken);

      return c.json({
        message: 'Google sign-in successful.',
        user: profile,
      });
    } catch (err) {
      logError({
        event: 'auth_google_session_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Internal error processing Google session.' }, 500);
    }
  });

  return router;
}
