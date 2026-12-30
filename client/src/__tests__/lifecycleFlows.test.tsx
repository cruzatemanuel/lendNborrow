import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { StudentProfile } from '../types/auth';
import type { Item } from '../types/item';
import type { BorrowRequest } from '../types/request';

const ownerUser: StudentProfile = {
  id: 'student-1',
  email: '21-12345@g.batstate-u.edu.ph',
  full_name: 'Juan Dela Cruz',
  student_number: '21-12345',
  college: 'CICS',
  campus: 'Alangilan',
  contact: '09171234567',
  verification_status: 'active',
};

const borrowerUser: StudentProfile = {
  id: 'student-2',
  email: '22-54321@g.batstate-u.edu.ph',
  full_name: 'Maria Santos',
  student_number: '22-54321',
  college: 'COE',
  campus: 'Alangilan',
  contact: '09187654321',
  verification_status: 'active',
};

const ownedItemAvailable: Item = {
  id: 'item-1',
  owner_id: 'student-1',
  title: 'Casio FX-991EX Scientific Calculator',
  description: 'Solar scientific calculator.',
  category: 'Electronics & Gadgets',
  condition: 'Good',
  pickup_location: 'CICS Lobby',
  max_borrow_days: 5,
  has_liability: true,
  liability_amount: 1200,
  liability_terms: 'Full replacement if LCD breaks.',
  facebook_url: null,
  image_url: null,
  status: 'available',
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
};

const ownedItemBorrowed: Item = {
  ...ownedItemAvailable,
  id: 'item-2',
  title: 'Staedtler T-Square',
  category: 'Drafting & Art Supplies',
  has_liability: false,
  liability_amount: null,
  liability_terms: null,
  status: 'borrowed',
};

const incomingRequestsFixture: BorrowRequest[] = [
  {
    id: 'req-pending',
    item_id: 'item-1',
    borrower_id: 'student-2',
    owner_id: 'student-1',
    status: 'pending',
    start_date: '2026-12-20',
    due_date: '2026-12-22',
    picked_up_at: null,
    return_submitted_at: null,
    returned_at: null,
    return_condition: null,
    message: 'Need for physics exam',
    rejection_reason: null,
    created_at: '2026-12-18T00:00:00.000Z',
    updated_at: '2026-12-18T00:00:00.000Z',
    item: ownedItemAvailable,
    borrower: {
      id: 'student-2',
      full_name: 'Maria Santos',
      college: 'COE',
      campus: 'Alangilan',
    },
  },
  {
    id: 'req-approved',
    item_id: 'item-1',
    borrower_id: 'student-3',
    owner_id: 'student-1',
    status: 'approved',
    start_date: '2026-12-21',
    due_date: '2026-12-23',
    picked_up_at: null,
    return_submitted_at: null,
    returned_at: null,
    return_condition: null,
    message: null,
    rejection_reason: null,
    created_at: '2026-12-17T00:00:00.000Z',
    updated_at: '2026-12-17T00:00:00.000Z',
    item: ownedItemAvailable,
    borrower: {
      id: 'student-3',
      full_name: 'Pedro Reyes',
      college: 'CET',
      campus: 'Alangilan',
    },
  },
  {
    id: 'req-9',
    item_id: 'item-2',
    borrower_id: 'student-2',
    owner_id: 'student-1',
    status: 'return_submitted',
    start_date: '2026-12-10',
    due_date: '2026-12-15',
    picked_up_at: '2026-12-10T08:00:00.000Z',
    return_submitted_at: '2026-12-15T10:00:00.000Z',
    returned_at: null,
    return_condition: 'Returned clean in sleeve.',
    message: 'For drafting plate',
    rejection_reason: null,
    created_at: '2026-12-09T00:00:00.000Z',
    updated_at: '2026-12-15T10:00:00.000Z',
    item: ownedItemBorrowed,
    borrower: {
      id: 'student-2',
      full_name: 'Maria Santos',
      college: 'COE',
      campus: 'Alangilan',
    },
  },
];

const outgoingRequestsFixture: BorrowRequest[] = [
  {
    id: 'req-out-pending',
    item_id: 'item-88',
    borrower_id: 'student-2',
    owner_id: 'student-1',
    status: 'pending',
    start_date: '2026-12-20',
    due_date: '2026-12-22',
    picked_up_at: null,
    return_submitted_at: null,
    returned_at: null,
    return_condition: null,
    message: 'Lab use',
    rejection_reason: null,
    created_at: '2026-12-18T00:00:00.000Z',
    updated_at: '2026-12-18T00:00:00.000Z',
    item: { ...ownedItemAvailable, id: 'item-88', title: 'Digital Multimeter' },
    owner: {
      id: 'student-1',
      full_name: 'Juan Dela Cruz',
      college: 'CICS',
      campus: 'Alangilan',
    },
  },
  {
    id: 'req-out-borrowing',
    item_id: 'item-89',
    borrower_id: 'student-2',
    owner_id: 'student-1',
    status: 'borrowing',
    start_date: '2026-12-12',
    due_date: '2026-12-19',
    picked_up_at: '2026-12-12T09:00:00.000Z',
    return_submitted_at: null,
    returned_at: null,
    return_condition: null,
    message: null,
    rejection_reason: null,
    created_at: '2026-12-11T00:00:00.000Z',
    updated_at: '2026-12-12T09:00:00.000Z',
    item: { ...ownedItemAvailable, id: 'item-89', title: 'Arduino Mega Kit' },
    owner: {
      id: 'student-1',
      full_name: 'Juan Dela Cruz',
      college: 'CICS',
      campus: 'Alangilan',
    },
  },
  {
    id: 'req-out-submitted',
    item_id: 'item-90',
    borrower_id: 'student-2',
    owner_id: 'student-1',
    status: 'return_submitted',
    start_date: '2026-12-05',
    due_date: '2026-12-08',
    picked_up_at: '2026-12-05T09:00:00.000Z',
    return_submitted_at: '2026-12-08T14:00:00.000Z',
    returned_at: null,
    return_condition: 'Dropped off at STEER Hub',
    message: null,
    rejection_reason: null,
    created_at: '2026-12-04T00:00:00.000Z',
    updated_at: '2026-12-08T14:00:00.000Z',
    item: { ...ownedItemAvailable, id: 'item-90', title: 'Drawing Compass' },
    owner: {
      id: 'student-1',
      full_name: 'Juan Dela Cruz',
      college: 'CICS',
      campus: 'Alangilan',
    },
  },
  {
    id: 'req-out-rejected',
    item_id: 'item-91',
    borrower_id: 'student-2',
    owner_id: 'student-1',
    status: 'rejected',
    start_date: '2026-12-01',
    due_date: '2026-12-03',
    picked_up_at: null,
    return_submitted_at: null,
    returned_at: null,
    return_condition: null,
    message: null,
    rejection_reason: 'Needed for lab exam',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    item: { ...ownedItemAvailable, id: 'item-91', title: 'Oscilloscope Probe' },
    owner: {
      id: 'student-1',
      full_name: 'Juan Dela Cruz',
      college: 'CICS',
      campus: 'Alangilan',
    },
  },
];

function makeJsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location-probe">{`${loc.pathname}${loc.search}${loc.hash}`}</div>;
}

function renderAppAt(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <App />
      <LocationProbe />
    </MemoryRouter>
  );
}

describe('Borrowing and lending lifecycle pages', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('MyListingsPage lists owned items and incoming requests, supports approve, reject with reason, confirm pickup, toggle availability, and delete', async () => {
    let currentItems = [{ ...ownedItemAvailable }, { ...ownedItemBorrowed }];
    let currentRequests = [...incomingRequestsFixture];

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: ownerUser }));
      }
      if (url === '/api/requests/incoming') {
        return Promise.resolve(makeJsonResponse({ requests: currentRequests }));
      }
      if (url === '/api/items/mine') {
        return Promise.resolve(makeJsonResponse({ items: currentItems }));
      }
      if (url === '/api/requests/req-pending/approve' && init?.method === 'POST') {
        currentRequests = currentRequests.map((r) =>
          r.id === 'req-pending' ? { ...r, status: 'approved' } : r
        );
        return Promise.resolve(makeJsonResponse({ message: 'Approved' }));
      }
      if (url === '/api/requests/req-pending/reject' && init?.method === 'POST') {
        currentRequests = currentRequests.filter((r) => r.id !== 'req-pending');
        return Promise.resolve(makeJsonResponse({ message: 'Rejected' }));
      }
      if (url === '/api/requests/req-approved/pickup' && init?.method === 'POST') {
        currentRequests = currentRequests.map((r) =>
          r.id === 'req-approved' ? { ...r, status: 'borrowing' } : r
        );
        return Promise.resolve(makeJsonResponse({ message: 'Pickup confirmed' }));
      }
      if (url === '/api/items/item-1/availability' && init?.method === 'PATCH') {
        currentItems = currentItems.map((it) =>
          it.id === 'item-1'
            ? { ...it, status: it.status === 'available' ? 'unavailable' : 'available' }
            : it
        );
        return Promise.resolve(
          makeJsonResponse({ message: 'Updated', item: currentItems[0] })
        );
      }
      if (url === '/api/items/item-1' && init?.method === 'DELETE') {
        currentItems = currentItems.filter((it) => it.id !== 'item-1');
        return Promise.resolve(makeJsonResponse({ message: 'Deleted' }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/incoming-requests.html');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/my-listings');
    });

    expect(
      await screen.findByRole('heading', { name: 'My Listings & Pending Approvals' })
    ).toBeInTheDocument();
    expect(await screen.findByText('Liability: ₱1,200.00')).toBeInTheDocument();
    expect(await screen.findByText('Need for physics exam')).toBeInTheDocument();

    const confirmReturnLink = screen.getByRole('link', { name: 'Confirm Return' });
    expect(confirmReturnLink).toHaveAttribute('href', '/returns/req-9');

    const editLinks = screen.getAllByRole('link', { name: 'Edit' });
    expect(editLinks[0]).toHaveAttribute('href', '/listings/item-1/edit');

    // Borrowed item's availability toggle should be disabled
    const borrowedRow = screen.getByRole('link', { name: 'Staedtler T-Square' }).closest('tr')!;
    expect(within(borrowedRow).getByRole('button', { name: 'Set Available' })).toBeDisabled();

    // Stationary card glow bound on section cards without tilt
    const incomingSectionCard = screen
      .getByRole('heading', { name: 'Incoming Borrow Requests' })
      .closest('.card-glow-stationary');
    expect(incomingSectionCard).toHaveAttribute('data-glow-card');
    expect(incomingSectionCard).not.toHaveAttribute('data-tilt-card');

    // Decline with empty reason shows validation toast and skips API
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    let dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Decline' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'A reason is required to decline a request.'
    );
    expect(
      fetchMock.mock.calls.some(([url]) => url === '/api/requests/req-pending/reject')
    ).toBe(false);

    // Decline with valid reason
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Using it this week');
    await user.click(within(dialog).getByRole('button', { name: 'Decline' }));

    await waitFor(() => {
      const rejectCall = fetchMock.mock.calls.find(
        ([url, init]) => url === '/api/requests/req-pending/reject' && init?.method === 'POST'
      );
      expect(rejectCall).toBeDefined();
      expect(JSON.parse(rejectCall![1]!.body as string)).toEqual({
        reason: 'Using it this week',
      });
    });

    // Approve & Confirm Handover on remaining approved request
    await user.click(screen.getByRole('button', { name: 'Confirm Handover' }));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm Handover' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => url === '/api/requests/req-approved/pickup' && init?.method === 'POST'
        )
      ).toBe(true);
    });

    // Toggle availability and delete owned item
    const calcRow = screen
      .getByRole('link', { name: 'Casio FX-991EX Scientific Calculator' })
      .closest('tr')!;
    await user.click(within(calcRow).getByRole('button', { name: 'Set Unavailable' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => url === '/api/items/item-1/availability' && init?.method === 'PATCH'
        )
      ).toBe(true);
    });

    const updatedCalcRow = screen
      .getByRole('link', { name: 'Casio FX-991EX Scientific Calculator' })
      .closest('tr')!;
    await user.click(within(updatedCalcRow).getByRole('button', { name: 'Delete' }));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => url === '/api/items/item-1' && init?.method === 'DELETE'
        )
      ).toBe(true);
    });
  });

  it('MyListingsPage supports approving a pending incoming request and binds stationary glow on async empty states', async () => {
    let currentRequests = [incomingRequestsFixture[0]];

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: ownerUser }));
      }
      if (url === '/api/requests/incoming') {
        return Promise.resolve(makeJsonResponse({ requests: currentRequests }));
      }
      if (url === '/api/items/mine') {
        return Promise.resolve(makeJsonResponse({ items: [] }));
      }
      if (url === '/api/requests/req-pending/approve' && init?.method === 'POST') {
        currentRequests = [{ ...incomingRequestsFixture[0], status: 'approved' }];
        return Promise.resolve(makeJsonResponse({ message: 'Approved' }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/my-listings.html');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/my-listings');
    });

    // Empty state mounted asynchronously should still get data-glow-card attached
    const emptyHeading = await screen.findByRole('heading', { name: 'No items listed yet' });
    const emptyCard = emptyHeading.closest('.empty-state.card-glow-stationary');
    expect(emptyCard).toHaveAttribute('data-glow-card');

    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => url === '/api/requests/req-pending/approve' && init?.method === 'POST'
        )
      ).toBe(true);
    });
    expect(await screen.findByRole('button', { name: 'Confirm Handover' })).toBeInTheDocument();
  });

  it('MyBorrowsPage renders outgoing requests with StatusBadge, cancels pending request, and submits return note', async () => {
    let currentRequests = [...outgoingRequestsFixture];

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: borrowerUser }));
      }
      if (url === '/api/requests/mine') {
        return Promise.resolve(makeJsonResponse({ requests: currentRequests }));
      }
      if (url === '/api/requests/req-out-pending/cancel' && init?.method === 'POST') {
        currentRequests = currentRequests.map((r) =>
          r.id === 'req-out-pending' ? { ...r, status: 'cancelled' } : r
        );
        return Promise.resolve(makeJsonResponse({ message: 'Cancelled' }));
      }
      if (url === '/api/requests/req-out-borrowing/return' && init?.method === 'POST') {
        currentRequests = currentRequests.map((r) =>
          r.id === 'req-out-borrowing' ? { ...r, status: 'return_submitted' } : r
        );
        return Promise.resolve(makeJsonResponse({ message: 'Return submitted' }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/borrowed.html');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/my-borrows');
    });

    expect(await screen.findByRole('heading', { name: 'My Borrowed Items' })).toBeInTheDocument();
    expect(await screen.findByText('Pending')).toHaveClass('badge', 'badge-gold');
    expect(screen.getByText('Borrowing')).toHaveClass('badge', 'badge-green');
    expect(screen.getByText('Return Pending')).toHaveClass('badge', 'badge-gold');
    expect(screen.getByText('Rejected')).toHaveClass('badge', 'badge-maroon');
    expect(screen.getByText('Needed for lab exam')).toHaveClass('td-note-rejected');
    expect(screen.getByText('Awaiting Owner Confirmation')).toHaveClass('status-note');

    // Cancel pending request
    await user.click(screen.getByRole('button', { name: 'Cancel Request' }));
    let dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel Request' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            url === '/api/requests/req-out-pending/cancel' && init?.method === 'POST'
        )
      ).toBe(true);
    });

    // Submit return with condition note
    await user.click(screen.getByRole('button', { name: 'Return Item' }));
    dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Returned complete at CICS lobby.');
    await user.click(within(dialog).getByRole('button', { name: 'Submit Return' }));

    await waitFor(() => {
      const returnCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          url === '/api/requests/req-out-borrowing/return' && init?.method === 'POST'
      );
      expect(returnCall).toBeDefined();
      expect(JSON.parse(returnCall![1]!.body as string)).toEqual({
        condition_note: 'Returned complete at CICS lobby.',
      });
    });
  });

  it('ReturnConfirmPage loads via /return.html?id=req-9, verifies owner, and submits confirmReturn condition', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: ownerUser }));
      }
      if (url === '/api/requests/req-9' && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(makeJsonResponse({ request: incomingRequestsFixture[2] }));
      }
      if (url === '/api/requests/req-9/confirm-return' && init?.method === 'POST') {
        return Promise.resolve(makeJsonResponse({ message: 'Return confirmed!' }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();
    renderAppAt('/return.html?id=req-9');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/returns/req-9');
    });

    expect(await screen.findByRole('heading', { name: 'Staedtler T-Square' })).toBeInTheDocument();
    expect(screen.getByText('Returned clean in sleeve.')).toBeInTheDocument();

    const select = screen.getByLabelText(/Returned Condition/i);
    expect(select).toHaveValue('Good');
    await user.selectOptions(select, 'Fair');
    await user.click(screen.getByRole('button', { name: 'Confirm Return' }));

    await waitFor(() => {
      const confirmCall = fetchMock.mock.calls.find(
        ([url, init]) => url === '/api/requests/req-9/confirm-return' && init?.method === 'POST'
      );
      expect(confirmCall).toBeDefined();
      expect(JSON.parse(confirmCall![1]!.body as string)).toEqual({ condition: 'Fair' });
    });

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/my-listings');
    });
  });

  it('ReturnConfirmPage blocks non-owners cleanly and redirects /return.html without id to /my-listings', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: borrowerUser }));
      }
      if (url === '/api/requests/req-9') {
        return Promise.resolve(makeJsonResponse({ request: incomingRequestsFixture[2] }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/returns/req-9');

    expect(
      await screen.findByText('You are not authorized to confirm return for this item.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm Return' })).not.toBeInTheDocument();

    renderAppAt('/return.html');
    await waitFor(() => {
      const probes = screen.getAllByTestId('location-probe');
      expect(probes[probes.length - 1]).toHaveTextContent('/my-listings');
    });
  });

  it('legacy /my-requests.html and /my-borrows.html redirect unauthenticated visitors to /signin with /my-borrows preserved', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/config') {
        return Promise.resolve(
          makeJsonResponse({ googleAuthEnabled: false, allowedEmailDomain: 'g.batstate-u.edu.ph' })
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/my-requests.html');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        '/signin?redirect=%2Fmy-borrows'
      );
    });
  });

  it('ReturnConfirmPage rejects non-returnable request statuses on load and hides the confirmation form', async () => {
    const returnedRequest: BorrowRequest = {
      ...incomingRequestsFixture[2],
      id: 'req-returned',
      status: 'returned',
    };

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: ownerUser }));
      }
      if (url === '/api/requests/req-returned') {
        return Promise.resolve(makeJsonResponse({ request: returnedRequest }));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/returns/req-returned');

    expect(
      await screen.findByText("Cannot confirm return for a request with status 'returned'.")
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm Return' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Returned Condition/i)).not.toBeInTheDocument();
  });

  it('unmounting while async loaders or confirmReturn submit are in flight does not fire stale navigation or toast errors', async () => {
    let rejectIncoming!: (err: Error) => void;
    let rejectBorrows!: (err: Error) => void;
    let resolveConfirmReturn!: (res: Response) => void;

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: ownerUser }));
      }
      if (url === '/api/requests/incoming') {
        return new Promise<Response>((_, reject) => {
          rejectIncoming = reject;
        });
      }
      if (url === '/api/items/mine') {
        return Promise.resolve(makeJsonResponse({ items: [] }));
      }
      if (url === '/api/requests/mine') {
        return new Promise<Response>((_, reject) => {
          rejectBorrows = reject;
        });
      }
      if (url === '/api/requests/req-9' && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(makeJsonResponse({ request: incomingRequestsFixture[2] }));
      }
      if (url === '/api/requests/req-9/confirm-return' && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveConfirmReturn = resolve;
        });
      }
      if (url.startsWith('/api/items')) {
        return Promise.resolve(
          makeJsonResponse({
            items: [],
            pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
          })
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const user = userEvent.setup();

    // 1. MyListingsPage: navigate away while incoming requests fetch is pending, then reject it
    const listingsRender = renderAppAt('/my-listings');
    expect(await screen.findByText('Loading incoming requests...')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Browse Catalog' }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/browse');
    });
    rejectIncoming(new Error('Network error'));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText('Failed to load incoming requests.')).not.toBeInTheDocument();
    listingsRender.unmount();

    // 2. MyBorrowsPage: navigate away while borrow requests fetch is pending, then reject it
    const borrowsRender = renderAppAt('/my-borrows');
    expect(await screen.findByText('Loading your borrowing records...')).toBeInTheDocument();
    await user.click(screen.getAllByRole('link', { name: 'Browse Catalog' })[0]);
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/browse');
    });
    rejectBorrows(new Error('Network error'));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText('Failed to load your borrow requests.')).not.toBeInTheDocument();
    borrowsRender.unmount();

    // 3. ReturnConfirmPage: navigate away while confirmReturn submit is in flight, then resolve it
    renderAppAt('/returns/req-9');
    await screen.findByRole('heading', { name: 'Staedtler T-Square' });
    await user.click(screen.getByRole('button', { name: 'Confirm Return' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Confirming...' })).toBeDisabled();
    });
    await user.click(screen.getAllByRole('link', { name: 'Browse Catalog' })[0]);
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/browse');
    });
    resolveConfirmReturn(makeJsonResponse({ message: 'Return confirmed!' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/browse');
    expect(
      screen.queryByText('Return confirmed. Item is now available.')
    ).not.toBeInTheDocument();
  });
});
