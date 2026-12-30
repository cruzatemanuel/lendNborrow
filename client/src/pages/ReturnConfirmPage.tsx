import { useEffect, useRef, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { requestsApi } from '../api/requests';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { BorrowRequest, BorrowRequestStatus } from '../types/request';

const RETURNABLE_STATUSES: readonly BorrowRequestStatus[] = ['return_submitted', 'borrowing'];

const RETURN_CONDITION_OPTIONS = [
  { value: 'Like New', label: 'Like New (as lent)' },
  { value: 'Good', label: 'Good (normal wear, functional)' },
  { value: 'Fair', label: 'Fair (minor cosmetic wear)' },
] as const;

/**
 * Protected owner return inspection and confirmation page.
 */
export function ReturnConfirmPage(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [request, setRequest] = useState<BorrowRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [condition, setCondition] = useState('Good');
  const [submitting, setSubmitting] = useState(false);

  const mountedRef = useRef(true);
  const requestId = id?.trim() ?? '';

  useEffect(() => {
    mountedRef.current = true;
    document.title = 'Confirm Return — lendNborrow';
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!requestId || !user) return;
    let active = true;
    setLoading(true);
    setError(null);

    requestsApi
      .getRequest(requestId)
      .then((result) => {
        if (!active || !mountedRef.current) return;
        const req = result.request;
        if (req.owner_id !== user.id) {
          setError('You are not authorized to confirm return for this item.');
          setRequest(null);
          return;
        }
        if (!RETURNABLE_STATUSES.includes(req.status)) {
          setError(`Cannot confirm return for a request with status '${req.status}'.`);
          setRequest(null);
          return;
        }
        setRequest(req);
      })
      .catch((err: unknown) => {
        if (!active || !mountedRef.current) return;
        const msg =
          err instanceof Error && err.message ? err.message : 'Failed to load request details.';
        setError(msg);
      })
      .finally(() => {
        if (active && mountedRef.current) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [requestId, user]);

  if (!requestId) {
    return <Navigate to="/my-listings" replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await requestsApi.confirmReturn(requestId, condition);
      if (!mountedRef.current) return;
      showToast('Return confirmed. Item is now available.', 'success');
      navigate('/my-listings');
    } catch (err) {
      if (!mountedRef.current) return;
      const msg =
        err instanceof Error && err.message ? err.message : 'Failed to confirm return.';
      setError(msg);
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="breadcrumb-bar">
        <Link to="/my-listings" className="back-link">
          Back to My Listings
        </Link>
      </div>

      <div className="auth-container auth-container-lg">
        <div className="auth-header-left">
          <h1 className="page-title">Confirm Item Return</h1>
          <p className="page-subtitle">
            Record the returned item&apos;s condition to make it available in the catalog again
          </p>
        </div>

        {loading && (
          <div id="loading-box" className="loading-box" role="status">
            <div className="spinner" aria-hidden="true" />
            <p>Loading return details...</p>
          </div>
        )}

        {error && (
          <div id="error-box" className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {!loading && request && (
          <div id="return-content">
            <div className="return-summary-card">
              <h3 id="item-title">{request.item?.title || 'Item'}</h3>
              <p className="return-summary-meta">
                Borrower:{' '}
                <strong id="borrower-name">{request.borrower?.full_name || 'Student'}</strong> (
                <span id="borrower-college">{request.borrower?.college || 'Alangilan'}</span>)
              </p>
              <p className="return-summary-meta">
                Borrow period:{' '}
                <span id="borrow-dates">{`${request.start_date} to ${request.due_date}`}</span>
              </p>
              <div id="borrower-note-box" className="return-note-box">
                <strong>Borrower Note:</strong>{' '}
                <span id="borrower-note">{request.return_condition || 'No note provided.'}</span>
              </div>
            </div>

            <form id="confirm-return-form" onSubmit={(event) => void handleSubmit(event)}>
              <div className="form-group">
                <label htmlFor="return_condition">Returned Condition *</label>
                <select
                  id="return_condition"
                  required
                  value={condition}
                  onChange={(event) => setCondition(event.target.value)}
                >
                  {RETURN_CONDITION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="form-help">
                  Updates the listing condition for future borrowers
                </div>
              </div>

              <div className="form-actions">
                <button
                  type="submit"
                  id="submit-btn"
                  className="btn btn-maroon btn-primary-flex"
                  disabled={submitting}
                >
                  {submitting ? 'Confirming...' : 'Confirm Return'}
                </button>
                <Link to="/my-listings" className="btn btn-secondary">
                  Cancel
                </Link>
              </div>
            </form>
          </div>
        )}
      </div>
    </>
  );
}
