import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import { Link } from 'react-router-dom';
import { itemsApi } from '../api/items';
import { requestsApi } from '../api/requests';
import { StationaryGlowCard } from '../components/StationaryGlowCard';
import { StatusBadge } from '../components/StatusBadge';
import { useModal } from '../context/ModalContext';
import { useToast } from '../context/ToastContext';
import type { Item } from '../types/item';
import type { BorrowRequest } from '../types/request';
import { formatPesoAmount, hasItemLiability } from '../utils/format';

/**
 * Protected owner management view for reviewing incoming borrow requests,
 * confirming handovers, and managing listed items.
 */
export function MyListingsPage(): JSX.Element {
  const { showToast } = useToast();
  const { confirm, prompt } = useModal();

  const [incomingRequests, setIncomingRequests] = useState<BorrowRequest[]>([]);
  const [incomingLoading, setIncomingLoading] = useState(true);

  const [items, setItems] = useState<Item[]>([]);
  const [itemsLoading, setItemsLoading] = useState(true);

  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const mountedRef = useRef(true);

  const loadIncomingRequests = useCallback(async () => {
    setIncomingLoading(true);
    try {
      const result = await requestsApi.getIncomingRequests();
      if (!mountedRef.current) return;
      setIncomingRequests(result.requests ?? []);
    } catch {
      if (!mountedRef.current) return;
      showToast('Failed to load incoming requests.', 'error');
    } finally {
      if (mountedRef.current) {
        setIncomingLoading(false);
      }
    }
  }, [showToast]);

  const loadMyItems = useCallback(async () => {
    setItemsLoading(true);
    try {
      const result = await itemsApi.getMyItems();
      if (!mountedRef.current) return;
      setItems(result.items ?? []);
    } catch {
      if (!mountedRef.current) return;
      showToast('Failed to load your listings.', 'error');
    } finally {
      if (mountedRef.current) {
        setItemsLoading(false);
      }
    }
  }, [showToast]);

  const loadAll = useCallback(async () => {
    await Promise.all([loadIncomingRequests(), loadMyItems()]);
  }, [loadIncomingRequests, loadMyItems]);

  useEffect(() => {
    mountedRef.current = true;
    document.title = 'My Listings & Pending Approvals — lendNborrow';
    void loadAll();
    return () => {
      mountedRef.current = false;
    };
  }, [loadAll]);

  const handleApprove = async (requestId: string) => {
    setBusyRequestId(requestId);
    try {
      await requestsApi.approveRequest(requestId);
      if (!mountedRef.current) return;
      showToast('Request approved.', 'success');
      await loadAll();
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error && err.message ? err.message : 'Failed to approve request.';
      showToast(msg, 'error');
    } finally {
      if (mountedRef.current) {
        setBusyRequestId(null);
      }
    }
  };

  const handleDecline = async (requestId: string) => {
    const reason = await prompt({
      title: 'Decline Request',
      message: 'Provide a brief reason for declining this request:',
      confirmText: 'Decline',
      promptPlaceholder: 'e.g. Scheduled conflict or item needed for lab exam...',
    });

    if (!mountedRef.current || reason === null) return;
    if (!reason.trim()) {
      showToast('A reason is required to decline a request.', 'error');
      return;
    }

    setBusyRequestId(requestId);
    try {
      await requestsApi.rejectRequest(requestId, reason.trim());
      if (!mountedRef.current) return;
      showToast('Request declined.', 'info');
      await loadAll();
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error && err.message ? err.message : 'Failed to decline request.';
      showToast(msg, 'error');
    } finally {
      if (mountedRef.current) {
        setBusyRequestId(null);
      }
    }
  };

  const handleConfirmHandover = async (req: BorrowRequest) => {
    const confirmed = await confirm({
      title: 'Confirm Handover',
      message: `Confirm that you handed over "${req.item?.title ?? 'this item'}" to ${req.borrower?.full_name ?? 'the borrower'}?`,
      confirmText: 'Confirm Handover',
    });
    if (!mountedRef.current || !confirmed) return;

    setBusyRequestId(req.id);
    try {
      await requestsApi.confirmPickup(req.id);
      if (!mountedRef.current) return;
      showToast('Pickup confirmed.', 'success');
      await loadAll();
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error && err.message ? err.message : 'Failed to confirm handover.';
      showToast(msg, 'error');
    } finally {
      if (mountedRef.current) {
        setBusyRequestId(null);
      }
    }
  };

  const handleToggleAvailability = async (itemId: string) => {
    setBusyItemId(itemId);
    try {
      await itemsApi.toggleAvailability(itemId);
      if (!mountedRef.current) return;
      showToast('Availability updated.', 'success');
      await loadMyItems();
    } catch (err) {
      if (!mountedRef.current) return;
      const msg =
        err instanceof Error && err.message ? err.message : 'Failed to update availability.';
      showToast(msg, 'error');
    } finally {
      if (mountedRef.current) {
        setBusyItemId(null);
      }
    }
  };

  const handleDeleteItem = async (item: Item) => {
    const confirmed = await confirm({
      title: 'Delete Item',
      message: `Permanently delete "${item.title}"?`,
      confirmText: 'Delete',
    });
    if (!mountedRef.current || !confirmed) return;

    setBusyItemId(item.id);
    try {
      await itemsApi.deleteItem(item.id);
      if (!mountedRef.current) return;
      showToast('Item deleted.', 'success');
      await loadMyItems();
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error && err.message ? err.message : 'Failed to delete item.';
      showToast(msg, 'error');
    } finally {
      if (mountedRef.current) {
        setBusyItemId(null);
      }
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Listings &amp; Pending Approvals</h1>
          <p className="page-subtitle">
            Manage your listed items, review incoming borrow requests, and confirm handovers
          </p>
        </div>
        <div className="page-actions">
          <Link to="/listings/new" className="btn btn-maroon">
            List an Item
          </Link>
        </div>
      </div>

      <StationaryGlowCard className="card section-block">
        <div className="card-body">
          <div className="card-header-row">
            <h2 className="section-title">Incoming Borrow Requests</h2>
          </div>

          {incomingLoading && (
            <div id="incoming-loading" className="loading-box" role="status">
              <div className="spinner" aria-hidden="true" />
              <p>Loading incoming requests...</p>
            </div>
          )}

          {!incomingLoading && incomingRequests.length === 0 && (
            <StationaryGlowCard id="incoming-empty" className="empty-state">
              <h3>No incoming requests</h3>
              <p>Requests from students who want to borrow your items will appear here.</p>
            </StationaryGlowCard>
          )}

          {!incomingLoading && incomingRequests.length > 0 && (
            <div className="table-responsive" id="incoming-table-container">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Borrower</th>
                    <th>Requested Dates</th>
                    <th>Message</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody id="incoming-tbody">
                  {incomingRequests.map((req) => {
                    const isBusy = busyRequestId === req.id;
                    return (
                      <tr key={req.id}>
                        <td className="td-title">{req.item?.title || 'Item'}</td>
                        <td>{`${req.borrower?.full_name || 'Student'} (${req.borrower?.college || 'Alangilan'})`}</td>
                        <td>{`${req.start_date} to ${req.due_date}`}</td>
                        <td className="td-note">{req.message || '—'}</td>
                        <td>
                          <StatusBadge status={req.status} />
                        </td>
                        <td className="td-actions">
                          {req.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-maroon btn-sm"
                                disabled={isBusy}
                                onClick={() => void handleApprove(req.id)}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                disabled={isBusy}
                                onClick={() => void handleDecline(req.id)}
                              >
                                Decline
                              </button>
                            </>
                          ) : req.status === 'approved' ? (
                            <button
                              type="button"
                              className="btn btn-maroon btn-sm"
                              disabled={isBusy}
                              onClick={() => void handleConfirmHandover(req)}
                            >
                              Confirm Handover
                            </button>
                          ) : req.status === 'return_submitted' ? (
                            <Link to={`/returns/${req.id}`} className="btn btn-maroon btn-sm">
                              Confirm Return
                            </Link>
                          ) : (
                            <span className="td-note">
                              {req.status === 'returned'
                                ? 'Completed'
                                : req.rejection_reason || '—'}
                            </span>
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

      <StationaryGlowCard className="card">
        <div className="card-body">
          <div className="card-header-row">
            <h2 className="section-title">My Listed Items</h2>
          </div>

          {itemsLoading && (
            <div id="items-loading" className="loading-box" role="status">
              <div className="spinner" aria-hidden="true" />
              <p>Loading your listings...</p>
            </div>
          )}

          {!itemsLoading && items.length === 0 && (
            <StationaryGlowCard id="items-empty" className="empty-state">
              <h3>No items listed yet</h3>
              <p>
                Post the first item for your college so fellow students can request to borrow it.
              </p>
              <div className="empty-state-actions">
                <Link to="/listings/new" className="btn btn-maroon btn-sm">
                  List an Item
                </Link>
              </div>
            </StationaryGlowCard>
          )}

          {!itemsLoading && items.length > 0 && (
            <div className="table-responsive" id="items-table-container">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Category</th>
                    <th>Max Duration</th>
                    <th>Pickup Location</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody id="items-tbody">
                  {items.map((item) => {
                    const showLiability = hasItemLiability(item);
                    const formattedFee = showLiability
                      ? formatPesoAmount(item.liability_amount)
                      : null;
                    const rawStatus = String(item.status || 'available');
                    const statusLabel = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
                    const isBusy = busyItemId === item.id;

                    return (
                      <tr key={item.id}>
                        <td>
                          <Link to={`/items/${item.id}`} className="td-link">
                            {item.title}
                          </Link>
                          {showLiability && formattedFee && (
                            <div className="td-liability-sub">
                              <span
                                className="badge badge-liability"
                                title={item.liability_terms || undefined}
                              >
                                Liability: {formattedFee}
                              </span>
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            className="badge badge-category"
                            data-category={item.category || 'Other'}
                          >
                            {item.category || 'Other'}
                          </span>
                        </td>
                        <td>{`${item.max_borrow_days} days`}</td>
                        <td>{item.pickup_location || 'Campus'}</td>
                        <td>
                          <span
                            className={`badge ${item.status === 'available' ? 'badge-green' : 'badge-muted'}`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                        <td className="td-actions">
                          <Link
                            to={`/listings/${item.id}/edit`}
                            className="btn btn-secondary btn-sm"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={item.status === 'borrowed' || isBusy}
                            onClick={() => void handleToggleAvailability(item.id)}
                          >
                            {item.status === 'available' ? 'Set Unavailable' : 'Set Available'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={isBusy}
                            onClick={() => void handleDeleteItem(item)}
                          >
                            Delete
                          </button>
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
