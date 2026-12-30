import { useEffect } from 'react';
import type { JSX } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { setUnauthorizedHandler } from './api/client';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ModalProvider } from './context/ModalContext';
import { ToastProvider } from './context/ToastContext';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { BrowsePage } from './pages/BrowsePage';
import { CheckEmailPage } from './pages/CheckEmailPage';
import { DashboardPage } from './pages/DashboardPage';
import { HomePage } from './pages/HomePage';
import { ItemDetailPage } from './pages/ItemDetailPage';
import { ListingFormPage } from './pages/ListingFormPage';
import { MyBorrowsPage } from './pages/MyBorrowsPage';
import { MyListingsPage } from './pages/MyListingsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReturnConfirmPage } from './pages/ReturnConfirmPage';
import { SignInPage } from './pages/SignInPage';
import { SignUpPage } from './pages/SignUpPage';

function RedirectPreserveQuery({ to }: { to: string }): JSX.Element {
  const location = useLocation();
  return <Navigate to={`${to}${location.search}${location.hash}`} replace />;
}

function LegacyIdQueryRedirect({
  buildTarget,
}: {
  buildTarget: (id: string | null) => string;
}): JSX.Element {
  const [searchParams] = useSearchParams();
  const id = searchParams.get('id')?.trim() || null;
  const rest = new URLSearchParams(searchParams);
  rest.delete('id');
  const qs = rest.toString();
  const target = buildTarget(id);
  return <Navigate to={`${target}${qs ? `?${qs}` : ''}`} replace />;
}

function UnauthorizedBridge(): null {
  const navigate = useNavigate();
  const { clearUser } = useAuth();

  useEffect(() => {
    setUnauthorizedHandler((currentPath) => {
      clearUser();
      navigate(`/signin?redirect=${encodeURIComponent(currentPath)}`, { replace: true });
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [clearUser, navigate]);

  return null;
}

const listingTarget = (id: string | null): string =>
  id ? `/listings/${encodeURIComponent(id)}/edit` : '/listings/new';

const itemTarget = (id: string | null): string =>
  id ? `/items/${encodeURIComponent(id)}` : '/browse';

const returnTarget = (id: string | null): string =>
  id ? `/returns/${encodeURIComponent(id)}` : '/my-listings';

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
              <Route
                path="/item.html"
                element={<LegacyIdQueryRedirect buildTarget={itemTarget} />}
              />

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

              <Route
                path="/listing-form"
                element={<LegacyIdQueryRedirect buildTarget={listingTarget} />}
              />
              <Route
                path="/listing-form.html"
                element={<LegacyIdQueryRedirect buildTarget={listingTarget} />}
              />
              <Route
                path="/add-item.html"
                element={<LegacyIdQueryRedirect buildTarget={listingTarget} />}
              />
              <Route
                path="/edit-item.html"
                element={<LegacyIdQueryRedirect buildTarget={listingTarget} />}
              />

              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/listings/new" element={<ListingFormPage />} />
                <Route path="/listings/:id/edit" element={<ListingFormPage />} />
                <Route path="/my-listings" element={<MyListingsPage />} />
                <Route path="/my-borrows" element={<MyBorrowsPage />} />
                <Route path="/returns/:id" element={<ReturnConfirmPage />} />
              </Route>
              <Route
                path="/dashboard.html"
                element={<RedirectPreserveQuery to="/dashboard" />}
              />
              <Route path="/profile.html" element={<RedirectPreserveQuery to="/profile" />} />
              <Route
                path="/my-listings.html"
                element={<RedirectPreserveQuery to="/my-listings" />}
              />
              <Route
                path="/incoming-requests.html"
                element={<RedirectPreserveQuery to="/my-listings" />}
              />
              <Route
                path="/my-borrows.html"
                element={<RedirectPreserveQuery to="/my-borrows" />}
              />
              <Route
                path="/my-requests.html"
                element={<RedirectPreserveQuery to="/my-borrows" />}
              />
              <Route
                path="/borrowed.html"
                element={<RedirectPreserveQuery to="/my-borrows" />}
              />
              <Route
                path="/return.html"
                element={<LegacyIdQueryRedirect buildTarget={returnTarget} />}
              />

              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ModalProvider>
    </ToastProvider>
  );
}
