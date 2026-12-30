import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { itemsApi } from '../api/items';
import { requestsApi } from '../api/requests';
import { useAuth } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { useToast } from '../context/ToastContext';
import type { Item } from '../types/item';
import { formatPesoAmount, hasItemLiability } from '../utils/format';
import { getSafeFacebookUrl } from '../utils/validation';

const manilaDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatIsoDate(date: Date): string {
  return manilaDateFormatter.format(date);
}

function addCalendarDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function BackArrowIcon(): JSX.Element {
  return (
    <svg
      className="back-btn-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

/**
 * Displays item specifications, liability compensation notice, lender Facebook link,
 * owner management controls, and the borrow request modal.
 */
export function ItemDetailPage(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useModal();

  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [reqMessage, setReqMessage] = useState('');
  const [requestError, setRequestError] = useState<string | null>(null);
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const loadItem = useCallback(async () => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFound(false);

    try {
      const result = await itemsApi.getItem(id);
      setItem(result.item);
      document.title = `${result.item.title} — lendNborrow`;
    } catch {
      setItem(null);
      setNotFound(true);
      document.title = 'Item Details — lendNborrow';
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadItem();
  }, [loadItem]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModalOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const handleToggleAvailability = async () => {
    if (!item) return;
    setToggling(true);
    try {
      await itemsApi.toggleAvailability(item.id);
      showToast('Listing status updated.', 'success');
      await loadItem();
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Unable to update status.';
      showToast(msg, 'error');
    } finally {
      setToggling(false);
    }
  };

  const handleDelete = async () => {
    if (!item) return;
    const confirmed = await confirm({
      title: 'Delete Listing',
      message: `Permanently delete "${item.title}"?`,
      confirmText: 'Delete',
    });
    if (!confirmed) return;

    setDeleting(true);
    try {
      await itemsApi.deleteItem(item.id);
      showToast('Listing deleted.', 'success');
      navigate('/my-listings');
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Unable to delete listing.';
      showToast(msg, 'error');
      setDeleting(false);
    }
  };

  const openRequestModal = () => {
    if (!item) return;
    if (!user) {
      const redirect = `${location.pathname}${location.search}`;
      navigate(`/signin?redirect=${encodeURIComponent(redirect)}`);
      return;
    }

    const todayIso = formatIsoDate(new Date());
    const defaultDueIso = addCalendarDays(todayIso, Math.min(3, item.max_borrow_days || 1));

    setStartDate(todayIso);
    setDueDate(defaultDueIso);
    setReqMessage('');
    setRequestError(null);
    setModalOpen(true);
  };

  const handleBorrowSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!item) return;

    setRequestError(null);
    setSubmittingRequest(true);

    try {
      await requestsApi.createRequest({
        item_id: item.id,
        start_date: startDate,
        due_date: dueDate,
        message: reqMessage.trim(),
      });

      setModalOpen(false);
      showToast('Borrow request sent.', 'success');
      navigate('/my-borrows');
    } catch (err) {
      const msg =
        err instanceof Error && err.message ? err.message : 'Failed to submit request.';
      setRequestError(msg);
    } finally {
      setSubmittingRequest(false);
    }
  };

  const todayMin = formatIsoDate(new Date());
  const rawStatus = String(item?.status || 'available');
  const statusLabel = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
  const showLiability = hasItemLiability(item);
  const formattedFee = showLiability && item ? formatPesoAmount(item.liability_amount) : null;
  const cleanTerms =
    showLiability && item?.liability_terms ? String(item.liability_terms).trim() : '';
  const safeFacebookUrl = item ? getSafeFacebookUrl(item) : null;
  const isOwner = Boolean(user && item && user.id === item.owner_id);

  return (
    <>
      <div className="breadcrumb-bar">
        <Link to="/browse" className="back-btn">
          <BackArrowIcon />
          <span>Back to Catalog</span>
        </Link>
      </div>

      {loading && (
        <div id="loading-box" className="loading-box" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Loading item details...</p>
        </div>
      )}

      {!loading && (notFound || !item) && (
        <div id="error-box" className="empty-state">
          <h3>Item Not Found</h3>
          <p>This listing may have been removed or is no longer available.</p>
          <div className="empty-state-actions">
            <Link to="/browse" className="back-btn">
              <BackArrowIcon />
              <span>Back to Catalog</span>
            </Link>
          </div>
        </div>
      )}

      {!loading && item && (
        <div id="item-layout" className="item-detail-layout">
          <div className="item-detail-media">
            <div id="img-container" className="item-media-box">
              {item.image_url ? (
                <img src={item.image_url} alt={item.title} />
              ) : (
                'No Photo Available'
              )}
            </div>
          </div>

          <div className="item-detail-info">
            <div className="item-detail-badges">
              <span
                id="item-category"
                className="badge badge-category"
                data-category={item.category || 'Other'}
              >
                {item.category}
              </span>
              <span
                id="item-status"
                className={`badge ${item.status === 'available' ? 'badge-green' : 'badge-muted'}`}
              >
                {statusLabel}
              </span>
              {showLiability && formattedFee && (
                <span id="item-liability-badge" className="badge badge-liability">
                  Damage Fee: {formattedFee}
                </span>
              )}
            </div>

            <h1 id="item-title">{item.title}</h1>
            <p id="item-desc" className="item-description">
              {item.description || 'No description provided.'}
            </p>

            <div className="item-specs-grid">
              <div className="spec-item">
                <span className="spec-label">Condition</span>
                <span className="spec-value" id="item-condition">
                  {item.condition || 'Good'}
                </span>
              </div>
              <div className="spec-item">
                <span className="spec-label">Max Borrow Duration</span>
                <span className="spec-value" id="item-duration">
                  {item.max_borrow_days} days max
                </span>
              </div>
              <div className="spec-item">
                <span className="spec-label">Pickup Location</span>
                <span className="spec-value" id="item-location">
                  {item.pickup_location || 'Alangilan Campus'}
                </span>
              </div>
              <div className="spec-item">
                <span className="spec-label">Listed By</span>
                <span className="spec-value" id="item-owner">
                  {item.owner?.full_name || 'Student'} ({item.owner?.college || 'Alangilan'})
                </span>
              </div>
              <div className="spec-item">
                <span className="spec-label">Damage / Liability Fee</span>
                <span
                  className={
                    showLiability && formattedFee ? 'spec-value spec-value-liability' : 'spec-value'
                  }
                  id="item-liability-spec"
                >
                  {showLiability && formattedFee ? formattedFee : 'None Required'}
                </span>
              </div>
              <div className="spec-item spec-item-full" id="item-facebook-row">
                <span className="spec-label">Lender Facebook Profile</span>
                <div className="spec-value" id="item-facebook-spec">
                  {safeFacebookUrl ? (
                    <a
                      href={safeFacebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="spec-fb-link"
                      aria-label="View lender Facebook profile (opens in a new tab)"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="spec-fb-icon"
                        aria-hidden="true"
                      >
                        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                      </svg>
                      <span>View Facebook Profile</span>
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="spec-fb-ext-icon"
                        aria-hidden="true"
                      >
                        <path d="M7 17 17 7" />
                        <path d="M7 7h10v10" />
                      </svg>
                    </a>
                  ) : (
                    <span className="spec-value-muted">Not provided</span>
                  )}
                </div>
              </div>
            </div>

            {showLiability && formattedFee && (
              <div id="item-liability-notice" className="liability-detail-notice" role="note">
                <div className="liability-detail-header">
                  <span className="liability-detail-title">
                    Damage &amp; Liability Compensation Required
                  </span>
                  <span id="item-liability-amount" className="liability-detail-amount">
                    {formattedFee}
                  </span>
                </div>
                <p id="item-liability-terms" className="liability-detail-terms">
                  {cleanTerms
                    ? `Terms & Conditions: ${cleanTerms}`
                    : `Borrowers are responsible for up to ${formattedFee} in compensation if this item is damaged, lost, or improperly returned.`}
                </p>
              </div>
            )}

            <div id="action-area" className="item-action-bar">
              {isOwner ? (
                <div className="owner-actions">
                  <Link to={`/listings/${item.id}/edit`} className="btn btn-outline btn-sm">
                    Edit Listing
                  </Link>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={item.status === 'borrowed' || toggling}
                    onClick={() => void handleToggleAvailability()}
                  >
                    {item.status === 'available' ? 'Mark Unavailable' : 'Mark Available'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={deleting}
                    onClick={() => void handleDelete()}
                  >
                    Delete Listing
                  </button>
                </div>
              ) : item.status === 'available' ? (
                <button type="button" className="btn btn-maroon" onClick={openRequestModal}>
                  Request to Borrow
                </button>
              ) : (
                <p className="unavailable-notice">
                  This item is currently {item.status} and unavailable for requests.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {modalOpen && item && (
        <div
          id="request-modal"
          className="modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setModalOpen(false);
            }
          }}
        >
          <div
            className="modal-content"
            role="dialog"
            aria-modal="true"
            aria-labelledby="borrow-modal-title"
          >
            <div className="modal-header">
              <h3 id="borrow-modal-title" className="modal-title">
                Request to Borrow
              </h3>
              <button
                type="button"
                id="close-modal-btn"
                className="modal-close"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form id="borrow-form" onSubmit={(event) => void handleBorrowSubmit(event)}>
              <div className="modal-body">
                <p className="modal-intro">
                  Requesting item: <strong id="modal-item-title">{item.title}</strong>
                </p>

                {showLiability && formattedFee && (
                  <div id="modal-liability-notice" className="liability-modal-notice">
                    <div className="liability-modal-title">
                      <span>Damage / Liability Fee:</span>
                      <strong id="modal-liability-amount">{formattedFee}</strong>
                    </div>
                    <p id="modal-liability-terms" className="liability-modal-terms">
                      {cleanTerms
                        ? cleanTerms
                        : `By requesting this item, you acknowledge the ${formattedFee} damage/loss compensation requirement set by the lender.`}
                    </p>
                  </div>
                )}

                {requestError && (
                  <div id="request-error" className="alert alert-error" role="alert">
                    {requestError}
                  </div>
                )}

                <div className="form-row">
                  <div className="form-group">
                    <label htmlFor="start_date">Pickup Date *</label>
                    <input
                      type="date"
                      id="start_date"
                      required
                      min={todayMin}
                      value={startDate}
                      onChange={(event) => setStartDate(event.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="due_date">Return Date *</label>
                    <input
                      type="date"
                      id="due_date"
                      required
                      min={todayMin}
                      value={dueDate}
                      onChange={(event) => setDueDate(event.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="req_message">Note to Owner (Optional)</label>
                  <textarea
                    id="req_message"
                    rows={3}
                    placeholder="Include your class schedule or preferred handover time on campus..."
                    value={reqMessage}
                    onChange={(event) => setReqMessage(event.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  id="cancel-req-btn"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="submit-req-btn"
                  className="btn btn-maroon btn-sm"
                  disabled={submittingRequest}
                >
                  {submittingRequest ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
