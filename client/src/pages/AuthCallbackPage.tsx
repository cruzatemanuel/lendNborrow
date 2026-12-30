import { useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { AuthUserResponse } from '../types/auth';

/**
 * Google OAuth callback handler rendered directly on both /auth-callback and /auth-callback.html
 * so #access_token=... hash fragments are never dropped by redirects.
 */
export function AuthCallbackPage(): JSX.Element {
  const { completeGoogleSession } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  // Preserved across React StrictMode simulated unmount/remount so token exchange runs once.
  const exchangeRef = useRef<{ token: string; promise: Promise<AuthUserResponse> } | null>(null);

  useEffect(() => {
    document.title = 'Verifying Sign-In — lendNborrow';
    let active = true;

    const rawHash =
      location.hash || (typeof window !== 'undefined' ? window.location.hash : '');
    const rawSearch =
      location.search || (typeof window !== 'undefined' ? window.location.search : '');

    const hashParams = new URLSearchParams(rawHash.startsWith('#') ? rawHash.slice(1) : rawHash);
    const queryParams = new URLSearchParams(
      rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch
    );

    const accessToken = hashParams.get('access_token') || queryParams.get('access_token');

    if (!accessToken) {
      const errorDesc =
        hashParams.get('error_description') || queryParams.get('error_description');
      setError(errorDesc || 'No authorization token found in callback.');
      return () => {
        active = false;
      };
    }

    if (exchangeRef.current?.token !== accessToken) {
      exchangeRef.current = {
        token: accessToken,
        promise: completeGoogleSession(accessToken),
      };
    }

    const sessionPromise = exchangeRef.current.promise;

    async function verifySession() {
      try {
        const result = await sessionPromise;
        if (!active) return;

        const { user } = result;
        if (!user.student_number || !user.college) {
          navigate('/profile?first_time=1', { replace: true });
        } else {
          navigate('/dashboard', { replace: true });
        }
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Authorization failed. Only @g.batstate-u.edu.ph accounts are permitted.';
        setError(message);
      }
    }

    void verifySession();

    return () => {
      active = false;
    };
  }, [completeGoogleSession, location.hash, location.search, navigate]);

  return (
    <div className="auth-container">
      {!error ? (
        <div id="loading-box" className="loading-box" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <p>Verifying BatStateU account...</p>
        </div>
      ) : (
        <div id="error-box">
          <div className="auth-header">
            <h1 className="page-title">Sign-In Restricted</h1>
            <p className="page-subtitle">Unable to complete institutional authentication</p>
          </div>
          <div id="error-message" className="alert alert-error" role="alert">
            {error}
          </div>
          <Link to="/signin" className="btn btn-maroon btn-block">
            Back to Sign In
          </Link>
        </div>
      )}
    </div>
  );
}
