import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemCard } from '../components/ItemCard';
import { Layout } from '../components/Layout';
import { Sidebar } from '../components/Sidebar';
import { StatusBadge } from '../components/StatusBadge';
import { AuthProvider } from '../context/AuthContext';
import { ModalProvider, useModal } from '../context/ModalContext';
import { ToastProvider, useToast } from '../context/ToastContext';
import { useCardGlow } from '../hooks/useCardGlow';
import type { StudentProfile } from '../types/auth';
import type { Item } from '../types/item';
import type { BorrowRequestStatus } from '../types/request';

const mockUser: StudentProfile = {
  id: 'student-1',
  email: '21-12345@g.batstate-u.edu.ph',
  full_name: 'Juan Dela Cruz',
  student_number: '21-12345',
  college: 'CICS',
  campus: 'Alangilan',
  contact: '09171234567',
  verification_status: 'active',
};

const baseItem: Item = {
  id: 'item-123',
  owner_id: 'student-1',
  title: 'Casio fx-991EX Scientific Calculator',
  description: 'Clean and working scientific calculator for engineering exams.',
  category: 'Academic & Engineering',
  condition: 'Good',
  pickup_location: 'CICS Building Lobby',
  max_borrow_days: 3,
  has_liability: false,
  liability_amount: null,
  liability_terms: null,
  facebook_url: null,
  image_url: null,
  status: 'available',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  owner: {
    id: 'student-1',
    full_name: 'Juan Dela Cruz',
    college: 'CICS',
    campus: 'Alangilan',
  },
};

function makeJsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('ItemCard', () => {
  it('renders item title, category/status badges, metadata, and link to /items/:id', () => {
    render(
      <MemoryRouter>
        <ItemCard item={baseItem} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: baseItem.title })).toBeInTheDocument();
    expect(screen.getByText('Academic & Engineering')).toHaveAttribute(
      'data-category',
      'Academic & Engineering'
    );
    expect(screen.getByText('Available')).toHaveClass('badge', 'badge-green');
    expect(screen.getByText('CICS · CICS Building Lobby')).toBeInTheDocument();
    expect(screen.getByText('Max 3 days · Condition: Good')).toBeInTheDocument();
    expect(screen.getByText('No Photo')).toBeInTheDocument();

    const link = screen.getByRole('link', { name: 'View Item' });
    expect(link).toHaveAttribute('href', '/items/item-123');
    expect(screen.queryByText(/Damage \/ Liability Fee/i)).not.toBeInTheDocument();
  });

  it('renders liability fee badge (₱500.00) and terms when has_liability is true', () => {
    const liableItem: Item = {
      ...baseItem,
      has_liability: true,
      liability_amount: 500,
      liability_terms: 'Borrower covers LCD replacement cost.',
      image_url: 'https://example.com/calc.jpg',
      status: 'borrowed',
    };

    render(
      <MemoryRouter>
        <ItemCard item={liableItem} />
      </MemoryRouter>
    );

    expect(screen.getByText('Damage / Liability Fee: ₱500.00')).toHaveClass(
      'badge',
      'badge-liability'
    );
    expect(screen.getByText('Borrower covers LCD replacement cost.')).toBeInTheDocument();
    expect(screen.getByText('Borrowed')).toHaveClass('badge', 'badge-muted');
    expect(screen.getByRole('img', { name: baseItem.title })).toHaveAttribute(
      'src',
      'https://example.com/calc.jpg'
    );
  });
});

describe('StatusBadge', () => {
  it.each<{ status: BorrowRequestStatus; label: string; badgeClass: string }>([
    { status: 'pending', label: 'Pending', badgeClass: 'badge-gold' },
    { status: 'approved', label: 'Approved', badgeClass: 'badge-green' },
    { status: 'borrowing', label: 'Borrowing', badgeClass: 'badge-green' },
    { status: 'return_submitted', label: 'Return Pending', badgeClass: 'badge-gold' },
    { status: 'returned', label: 'Returned', badgeClass: 'badge-muted' },
    { status: 'rejected', label: 'Rejected', badgeClass: 'badge-maroon' },
    { status: 'cancelled', label: 'Cancelled', badgeClass: 'badge-muted' },
  ])('maps $status to "$label" with class $badgeClass', ({ status, label, badgeClass }) => {
    render(<StatusBadge status={status} />);
    const badge = screen.getByText(label);
    expect(badge).toHaveClass('badge', badgeClass);
  });
});

describe('Sidebar & Layout', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows guest links (Browse, Sign In, Create Account) when logged out', async () => {
    fetchMock.mockResolvedValueOnce(makeJsonResponse({ error: 'Unauthorized' }, 401));

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <Sidebar />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Browse' })).toHaveAttribute('href', '/browse');
    });

    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/signin');
    expect(screen.getByRole('link', { name: 'Create Account' })).toHaveAttribute(
      'href',
      '/signup'
    );
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'My Listings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'My Borrows' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign Out' })).not.toBeInTheDocument();
  });

  it('shows student links and signs out cleanly when authenticated', async () => {
    fetchMock
      .mockResolvedValueOnce(makeJsonResponse({ user: mockUser }, 200))
      .mockResolvedValueOnce(makeJsonResponse({ message: 'Signed out' }, 200));

    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/dashboard" element={<div>Dashboard Content</div>} />
              <Route path="/signin" element={<div>Sign In Page</div>} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    });

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByText('Dashboard Content')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByRole('link', { name: 'Browse Catalog' })).toHaveAttribute('href', '/browse');
    expect(screen.getByRole('link', { name: 'List an Item' })).toHaveAttribute(
      'href',
      '/listings/new'
    );
    expect(screen.getByRole('link', { name: 'My Listings' })).toHaveAttribute(
      'href',
      '/my-listings'
    );
    expect(screen.getByRole('link', { name: 'My Borrows' })).toHaveAttribute(
      'href',
      '/my-borrows'
    );
    expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/profile');
    expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(screen.getByText('Sign In Page')).toBeInTheDocument();
    });
  });

  it('marks "List an Item" link as active with aria-current="page" when on /listings/new', async () => {
    fetchMock.mockResolvedValueOnce(makeJsonResponse({ user: mockUser }, 200));

    render(
      <MemoryRouter initialEntries={['/listings/new']}>
        <AuthProvider>
          <Sidebar />
        </AuthProvider>
      </MemoryRouter>
    );

    const listLink = await screen.findByRole('link', { name: 'List an Item' });
    expect(listLink).toHaveAttribute('href', '/listings/new');
    expect(listLink).toHaveClass('sidebar-cta-btn', 'active');
    expect(listLink).toHaveAttribute('aria-current', 'page');
  });
});

function ToastHarness() {
  const { showToast } = useToast();
  return (
    <div>
      <button type="button" onClick={() => showToast('Saved changes', 'success')}>
        Trigger Success
      </button>
      <button type="button" onClick={() => showToast('Something failed', 'error')}>
        Trigger Error
      </button>
    </div>
  );
}

describe('ToastContext', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('displays toast messages with severity classes and auto-dismisses', () => {
    vi.useFakeTimers();

    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>
    );

    fireEvent.click(screen.getByText('Trigger Success'));
    const successToast = screen.getByText('Saved changes');
    expect(successToast).toHaveClass('toast', 'toast-success');

    fireEvent.click(screen.getByText('Trigger Error'));
    const errorToast = screen.getByText('Something failed');
    expect(errorToast).toHaveClass('toast', 'toast-error');

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.queryByText('Something failed')).not.toBeInTheDocument();
  });
});

function ModalHarness({ onResult }: { onResult: (val: unknown) => void }) {
  const { confirm, prompt } = useModal();
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          void confirm({
            title: 'Delete Listing',
            message: 'Are you sure you want to delete this item?',
            confirmText: 'Delete',
            cancelText: 'Keep',
          }).then(onResult)
        }
      >
        Open Confirm
      </button>
      <button
        type="button"
        onClick={() =>
          void prompt({
            title: 'Reject Request',
            message: 'Provide a reason for rejection.',
            confirmText: 'Reject',
            promptPlaceholder: 'Reason...',
          }).then(onResult)
        }
      >
        Open Prompt
      </button>
    </div>
  );
}

describe('ModalContext', () => {
  it('resolves confirm(opts) true on confirm and false on cancel', async () => {
    const onResult = vi.fn();
    const user = userEvent.setup();

    render(
      <ModalProvider>
        <ModalHarness onResult={onResult} />
      </ModalProvider>
    );

    await user.click(screen.getByText('Open Confirm'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Delete Listing')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith(true);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByText('Open Confirm'));
    await user.click(screen.getByRole('button', { name: 'Keep' }));

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith(false);
    });
  });

  it('supports prompt(opts) returning entered text or null on cancel', async () => {
    const onResult = vi.fn();
    const user = userEvent.setup();

    render(
      <ModalProvider>
        <ModalHarness onResult={onResult} />
      </ModalProvider>
    );

    await user.click(screen.getByText('Open Prompt'));
    const textarea = screen.getByPlaceholderText('Reason...');
    await user.type(textarea, 'Item under maintenance');
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith('Item under maintenance');
    });

    await user.click(screen.getByText('Open Prompt'));
    await user.click(screen.getByRole('button', { name: 'Close dialog' }));

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith(null);
    });
  });
});

function CardGlowHarness({ tilt = false }: { tilt?: boolean }) {
  const ref = useCardGlow<HTMLDivElement>({ tilt });
  return (
    <div ref={ref} data-testid="glow-card">
      Card Content
    </div>
  );
}

describe('useCardGlow', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
  });

  it('handles missing window.matchMedia safely and applies glow/tilt attributes', () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: undefined,
    });

    render(<CardGlowHarness tilt />);
    const card = screen.getByTestId('glow-card');
    expect(card).toHaveAttribute('data-glow-card');
    expect(card).toHaveAttribute('data-tilt-card');

    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent.mouseEnter(card, { clientX: 150, clientY: 25 });
    expect(card).toHaveClass('is-tilting');
    expect(card.style.getPropertyValue('--mouse-x')).toBe('150.0px');
    expect(card.style.getPropertyValue('--mouse-y')).toBe('25.0px');

    fireEvent.mouseLeave(card);
    expect(card).not.toHaveClass('is-tilting');
    expect(card.style.getPropertyValue('--rotate-x')).toBe('0deg');
    expect(card.style.getPropertyValue('--rotate-y')).toBe('0deg');
  });
});
