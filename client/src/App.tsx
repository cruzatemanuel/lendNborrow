import { useEffect } from 'react';
import type { JSX } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { setUnauthorizedHandler } from './api/client';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ModalProvider } from './context/ModalContext';
import { ToastProvider } from './context/ToastContext';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { CheckEmailPage } from './pages/CheckEmailPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';
import { SignInPage } from './pages/SignInPage';
import { SignUpPage } from './pages/SignUpPage';

function RedirectPreserveQuery({ to }: { to: string }): JSX.Element {
  const location = useLocation();
  return <Navigate to={`${to}${location.search}${location.hash}`} replace />;
}

function UnauthorizedBridge(): null {
  const navigate = useNavigate();

  useEffect(() => {
    setUnauthorizedHandler((currentPath) => {
      navigate(`/signin?redirect=${encodeURIComponent(currentPath)}`, { replace: true });
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [navigate]);

  return null;
}

function HomePlaceholder(): JSX.Element {
  return (
    <div className="container">
      <h1>lendNborrow</h1>
    </div>
  );
}

/**
 * Root application component wiring global providers, auth redirect bridge,
 * shared layout shell, and routes (including legacy .html compatibility).
 */
export function App(): JSX.Element {
  return (
    <ToastProvider>
      <ModalProvider>
        <AuthProvider>
          <UnauthorizedBridge />
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePlaceholder />} />
              <Route path="/index.html" element={<RedirectPreserveQuery to="/" />} />

              <Route path="/signin" element={<SignInPage />} />
              <Route path="/signin.html" element={<RedirectPreserveQuery to="/signin" />} />
              <Route path="/login" element={<RedirectPreserveQuery to="/signin" />} />
              <Route path="/login.html" element={<RedirectPreserveQuery to="/signin" />} />

              <Route path="/signup" element={<SignUpPage />} />
              <Route path="/signup.html" element={<RedirectPreserveQuery to="/signup" />} />
              <Route path="/register" element={<RedirectPreserveQuery to="/signup" />} />
              <Route path="/register.html" element={<RedirectPreserveQuery to="/signup" />} />

              <Route path="/check-email" element={<CheckEmailPage />} />
              <Route
                path="/check-email.html"
                element={<RedirectPreserveQuery to="/check-email" />}
              />

              {/* Direct mount on both paths preserves #access_token=... hash fragments */}
              <Route path="/auth-callback" element={<AuthCallbackPage />} />
              <Route path="/auth-callback.html" element={<AuthCallbackPage />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
              <Route path="/profile.html" element={<RedirectPreserveQuery to="/profile" />} />

              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ModalProvider>
    </ToastProvider>
  );
}
