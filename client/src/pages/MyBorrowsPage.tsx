import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import { Link } from 'react-router-dom';
import { requestsApi } from '../api/requests';
import { StationaryGlowCard } from '../components/StationaryGlowCard';
import { StatusBadge } from '../components/StatusBadge';
import { useModal } from '../context/ModalContext';
import { useToast } from '../context/ToastContext';
import type { BorrowRequest } from '../types/request';

/**
 * Protected borrower view tracking outgoing borrow requests, active loans,
 * cancellations, and return submissions with optional condition notes.
 */
export function MyBorrowsPage(): JSX.Element {
  const { showToast } = useToast();
  const { confirm, prompt } = useModal();

  const [requests, setRequests] = useState<BorrowRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);

  const mountedRef = useRef(true);

  const loadBorrows = useCallback(async () => {
    setLoading(true);
    try {
      const result = await requestsApi.getMyRequests();
      if (!mountedRef.current) return;
      setRequests(result.requests ?? []);
    } catch {
      if (!mountedRef.current) return;
      showToast('Failed to load your borrow requests.', 'error');
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [showToast]);

  useEffect(() => {
    mountedRef.current = true;
    document.title = 'My Borrowed Items — lendNborrow';
    void loadBorrows();
    return () => {
      mountedRef.current = false;
    };
  }, [loadBorrows]);

  const handleCancelRequest = async (req: BorrowRequest) => {
    const confirmed = await confirm({
      title: 'Cancel Request',
      message: `Cancel your pending borrow request for "${req.item?.title ?? 'this item'}"?`,
      confirmText: 'Cancel Request',
    });
    if (!mountedRef.current || !confirmed) return;

    setBusyRequestId(req.id);
    try {
      await requestsApi.cancelRequest(req.id);
      if (!mountedRef.current) return;
      showToast('Request cancelled.', 'info');
      await loadBorrows();
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error && err.message ? err.message : 'Failed to cancel request.';
      showToast(msg, 'error');
    } finally {
      if (mountedRef.current) {
        setBusyRequestId(null);
      }
    }
  };

  const handleSubmitReturn = async (req: BorrowRequest) => {
    const note = await prompt({
      title: 'Submit Item Return',
      message:
        'Confirm that you have returned the item to the owner on campus. Add an optional condition note:',
      confirmText: 'Submit Return',
      promptPlaceholder: 'e.g. Returned complete with case at CICS lobby.',
    });
    if (!mountedRef.current || note === null) return;

    setBusyRequestId(req.id);
    try {
      await requestsApi.submitReturn(req.id, note);
      if (!mountedRef.current) return;
      showToast('Return submitted. Awaiting owner confirmation.', 'success');
      await loadBorrows();
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error && err.message ? err.message : 'Failed to submit return.';
      showToast(msg, 'error');
    } finally {
      if (mountedRef.current) {
        setBusyRequestId(null);
      }
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Borrowed Items</h1>
          <p className="page-subtitle">
            Track your outgoing borrow requests, active loans, and item returns
          </p>
        </div>
        <div className="page-actions">
          <Link to="/browse" className="btn btn-dark-grey">
            Browse Catalog
          </Link>
        </div>
      </div>

      <StationaryGlowCard className="card">
        <div className="card-body">
          {loading && (
            <div id="loading-box" className="loading-box" role="status">
              <div className="spinner" aria-hidden="true" />
              <p>Loading your borrowing records...</p>
            </div>
          )}

          {!loading && requests.length === 0 && (
            <StationaryGlowCard id="empty-state" className="empty-state">
              <h3>No borrow requests yet</h3>
              <p>
                You have no active or past borrow requests. Browse the catalog to find equipment or
                books for your courses.
              </p>
              <div className="empty-state-actions">
                <Link to="/browse" className="btn btn-dark-grey btn-sm">
                  Browse Catalog
                </Link>
              </div>
            </StationaryGlowCard>
          )}

          {!loading && requests.length > 0 && (
            <div className="table-responsive" id="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Owner</th>
                    <th>Borrow Period</th>
                    <th>Status</th>
                    <th>Notes</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody id="borrows-tbody">
                  {requests.map((req) => {
                    const isBusy = busyRequestId === req.id;
                    return (
                      <tr key={req.id}>
                        <td>
                          <Link to={`/items/${req.item_id}`} className="td-link">
                            {req.item?.title || 'Item'}
                          </Link>
                        </td>
                        <td>{`${req.owner?.full_name || 'Student'} (${req.owner?.college || 'Alangilan'})`}</td>
                        <td>{`${req.start_date} to ${req.due_date}`}</td>
                        <td>
                          <StatusBadge status={req.status} />
                        </td>
                        <td
                          className={
                            req.status === 'rejected' ? 'td-note-rejected' : 'td-note'
                          }
                        >
                          {req.rejection_reason || (req.status === 'borrowing' ? 'On loan' : '—')}
                        </td>
                        <td className="td-actions">
                          {req.status === 'pending' ? (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={isBusy}
                              onClick={() => void handleCancelRequest(req)}
                            >
                              Cancel Request
                            </button>
                          ) : req.status === 'borrowing' ? (
                            <button
                              type="button"
                              className="btn btn-maroon btn-sm"
                              disabled={isBusy}
                              onClick={() => void handleSubmitReturn(req)}
                            >
                              Return Item
                            </button>
                          ) : req.status === 'return_submitted' ? (
                            <span className="status-note">Awaiting Owner Confirmation</span>
                          ) : (
                            <span className="td-note">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </StationaryGlowCard>
    </>
  );
}
