import { useEffect, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authApi } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function sanitizeRedirect(rawRedirect: string | null): string {
  if (!rawRedirect) return '/dashboard';
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/dashboard';
  }
  return trimmed;
}

/**
 * BatStateU student sign-in page with email/password login, ?confirmed=1 banner,
 * ?redirect=... forwarding, and conditional Google OAuth button.
 */
export function SignInPage(): JSX.Element {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const isConfirmed = searchParams.get('confirmed') === '1';
  const redirectTarget = sanitizeRedirect(searchParams.get('redirect'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleAuthEnabled, setGoogleAuthEnabled] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    document.title = 'Sign In — lendNborrow';
    let active = true;

    authApi
      .getAuthConfig()
      .then((config) => {
        if (active && config?.googleAuthEnabled) {
          setGoogleAuthEnabled(true);
        }
      })
      .catch(() => {
        // Ignore auth config failures so standard sign-in remains usable
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await login({ email: email.trim(), password });
      showToast('Signed in.', 'success');
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Sign in failed. Check your email and password.';
      setError(message);
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      const url = await authApi.getGoogleAuthUrl();
      if (url) {
        window.location.href = url;
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message ? err.message : 'Unable to start Google sign-in.';
      showToast(message, 'error');
      setGoogleLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-header">
        <h1 className="page-title">Student Sign In</h1>
        <p className="page-subtitle">Sign in with your BatStateU GSuite account</p>
      </div>

      {isConfirmed && (
        <div id="confirmed-banner" className="alert alert-success">
          Your BatStateU email has been confirmed. You can now sign in.
        </div>
      )}

      {error && (
        <div id="error-alert" className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <form id="signin-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="form-group">
          <label htmlFor="email">BatStateU GSuite Email</label>
          <input
            type="email"
            id="email"
            required
            placeholder="sr-code@g.batstate-u.edu.ph"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <div className="form-help">Use your official @g.batstate-u.edu.ph address</div>
        </div>

        <div className="form-group">
          <label htmlFor="password">Password</label>
          <input
            type="password"
            id="password"
            required
            placeholder="Enter your password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        <button
          type="submit"
          id="submit-btn"
          className="btn btn-maroon btn-block"
          disabled={submitting}
        >
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      {googleAuthEnabled && (
        <div id="google-auth-container">
          <div className="auth-divider">
            <span>or</span>
          </div>
          <button
            type="button"
            id="btn-google"
            className="btn btn-secondary btn-block"
            disabled={googleLoading}
            onClick={() => void handleGoogleSignIn()}
          >
            <span>Sign in with Google (@g.batstate-u.edu.ph)</span>
          </button>
        </div>
      )}

      <div className="auth-footer">
        Need an account? <Link to="/signup">Create a student account</Link>
      </div>
    </div>
  );
}
