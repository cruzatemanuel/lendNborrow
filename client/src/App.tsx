import { useEffect } from 'react';
import type { JSX } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { setUnauthorizedHandler } from './api/client';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ModalProvider } from './context/ModalContext';
import { ToastProvider } from './context/ToastContext';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { BrowsePage } from './pages/BrowsePage';
import { CheckEmailPage } from './pages/CheckEmailPage';
import { HomePage } from './pages/HomePage';
import { ItemDetailPage } from './pages/ItemDetailPage';
import { ListingFormPage } from './pages/ListingFormPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';
import { SignInPage } from './pages/SignInPage';
import { SignUpPage } from './pages/SignUpPage';

function RedirectPreserveQuery({ to }: { to: string }): JSX.Element {
  const location = useLocation();
  return <Navigate to={`${to}${location.search}${location.hash}`} replace />;
}

function LegacyItemRedirect(): JSX.Element {
  const [searchParams] = useSearchParams();
  const id = searchParams.get('id')?.trim();
  if (!id) {
    return <Navigate to="/browse" replace />;
  }
  const rest = new URLSearchParams(searchParams);
  rest.delete('id');
  const qs = rest.toString();
  return <Navigate to={`/items/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`} replace />;
}

function LegacyListingFormRedirect(): JSX.Element {
  const [searchParams] = useSearchParams();
  const id = searchParams.get('id')?.trim();
  const rest = new URLSearchParams(searchParams);
  rest.delete('id');
  const qs = rest.toString();
  const target = id ? `/listings/${encodeURIComponent(id)}/edit` : '/listings/new';
  return <Navigate to={`${target}${qs ? `?${qs}` : ''}`} replace />;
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
              <Route path="/" element={<HomePage />} />
              <Route path="/index.html" element={<RedirectPreserveQuery to="/" />} />

              <Route path="/browse" element={<BrowsePage />} />
              <Route path="/browse.html" element={<RedirectPreserveQuery to="/browse" />} />

              <Route path="/items/:id" element={<ItemDetailPage />} />
              <Route path="/item.html" element={<LegacyItemRedirect />} />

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

              <Route path="/listing-form" element={<LegacyListingFormRedirect />} />
              <Route path="/listing-form.html" element={<LegacyListingFormRedirect />} />
              <Route path="/add-item.html" element={<LegacyListingFormRedirect />} />
              <Route path="/edit-item.html" element={<LegacyListingFormRedirect />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/listings/new" element={<ListingFormPage />} />
                <Route path="/listings/:id/edit" element={<ListingFormPage />} />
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
