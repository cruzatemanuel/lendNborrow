import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudentProfile } from '../types/auth';
import type { CommunityAnalyticsResponse, PersonalAnalyticsResponse } from '../types/analytics';
import type { BorrowRequest } from '../types/request';

vi.mock('react-chartjs-2', () => ({
  Doughnut: ({ data, options }: { data: unknown; options?: unknown }) => (
    <div
      data-testid="mock-doughnut-chart"
      data-chart={JSON.stringify(data)}
      data-options={JSON.stringify(options ?? {})}
    />
  ),
  Bar: ({ data, options }: { data: unknown; options?: unknown }) => (
    <div
      data-testid="mock-bar-chart"
      data-chart={JSON.stringify(data)}
      data-options={JSON.stringify(options ?? {})}
    />
  ),
}));

import { App } from '../App';
import { CategoryChart } from '../components/CategoryChart';
import { CollegeActivityChart } from '../components/CollegeActivityChart';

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

function makeJsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeRequest(
  id: string,
  title: string,
  status: BorrowRequest['status'],
  ownerName = 'Maria Santos',
  dueDate = '2026-12-31'
): BorrowRequest {
  return {
    id,
    item_id: `item-${id}`,
    borrower_id: 'student-1',
    owner_id: 'student-2',
    status,
    start_date: '2026-12-20',
    due_date: dueDate,
    picked_up_at: null,
    return_submitted_at: null,
    returned_at: null,
    return_condition: null,
    message: null,
    rejection_reason: null,
    created_at: '2026-12-20T08:00:00Z',
    updated_at: '2026-12-21T10:30:00Z',
    item: {
      id: `item-${id}`,
      owner_id: 'student-2',
      title,
      description: 'Test item description',
      category: 'Electronics & Gadgets',
      condition: 'Good',
      pickup_location: 'CICS Lobby',
      max_borrow_days: 3,
      has_liability: false,
      liability_amount: null,
      liability_terms: null,
      facebook_url: null,
      image_url: null,
      status: 'available',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
    owner: {
      full_name: ownerName,
      college: 'COE',
    },
  };
}

const samplePersonalAnalytics: PersonalAnalyticsResponse = {
  stats: {
    activeListings: 4,
    itemsBorrowing: 2,
    pendingRequests: 3,
    completedReturns: 7,
  },
  recentActivity: [
    makeRequest('act-1', 'Digital Multimeter', 'pending'),
    makeRequest('act-2', 'Arduino Kit', 'approved'),
    makeRequest('act-3', 'T-Square', 'borrowing'),
    makeRequest('act-4', 'Lab Coat', 'return_submitted'),
    makeRequest('act-5', 'Calculus Book', 'returned'),
    makeRequest('act-6', 'Badminton Racket', 'rejected'),
    makeRequest('act-7', 'Tripod', 'cancelled'),
  ],
  borrowingHistory: [
    makeRequest('hist-1', 'Oscilloscope Probe', 'borrowing', 'Engr. Reyes', '2026-12-28'),
    makeRequest('hist-2', 'Casio fx-991EX', 'returned', 'Ana Cruz', '2026-12-15'),
    makeRequest('hist-3', 'Drafting Tube', 'pending', 'Mark Lim', '2026-12-29'),
    makeRequest('hist-4', 'Breadboard Kit', 'approved', 'Liza Tan', '2026-12-30'),
    makeRequest('hist-5', 'Safety Goggles', 'return_submitted', 'Carlo Go', '2026-12-27'),
    makeRequest('hist-6', 'Hidden Sixth Item', 'returned', 'Extra Owner', '2026-12-10'),
  ],
};

const sampleCommunityAnalytics: CommunityAnalyticsResponse = {
  topCategories: [
    { name: 'Electronics & Gadgets', count: 8 },
    { name: 'Academic & Engineering', count: 5 },
    { name: 'Books & Reviewers', count: 3 },
    { name: 'Unknown Category', count: 1 },
  ],
  collegeActivity: [
    { college: 'CICS', count: 12 },
    { college: 'COE', count: 9 },
    { college: 'CET', count: 6 },
    { college: 'CAFAD', count: 4 },
  ],
};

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

describe('DashboardPage, CategoryChart, and CollegeActivityChart', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders 4 personal stat cards with tilt glow, borrowing history (top 5), recent activity, and charts', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: mockUser }, 200));
      }
      if (url === '/api/analytics/me') {
        return Promise.resolve(makeJsonResponse(samplePersonalAnalytics, 200));
      }
      if (url === '/api/analytics/community') {
        return Promise.resolve(makeJsonResponse(sampleCommunityAnalytics, 200));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/dashboard');

    expect(await screen.findByRole('heading', { name: 'Student Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Juan Dela Cruz · CICS')).toBeInTheDocument();

    // 4 personal stat cards with exact values and tilt-glow wrappers
    const activeEl = document.getElementById('stat-active-listings');
    const borrowingEl = document.getElementById('stat-items-borrowing');
    const pendingEl = document.getElementById('stat-pending-requests');
    const returnedEl = document.getElementById('stat-completed-returns');

    await waitFor(() => {
      expect(activeEl).toHaveTextContent('4');
      expect(borrowingEl).toHaveTextContent('2');
      expect(pendingEl).toHaveTextContent('3');
      expect(returnedEl).toHaveTextContent('7');
    });

    const statCards = document.querySelectorAll('.stat-card');
    expect(statCards).toHaveLength(4);
    statCards.forEach((card) => {
      expect(card).toHaveAttribute('data-glow-card');
      expect(card).toHaveAttribute('data-tilt-card');
      expect(card.closest('.card-tilt-wrap')).not.toBeNull();
    });

    // Borrowing history table renders first 5 items
    const historyTable = screen.getByRole('table');
    expect(within(historyTable).getByText('Oscilloscope Probe')).toBeInTheDocument();
    expect(within(historyTable).getByText('Engr. Reyes')).toBeInTheDocument();
    expect(within(historyTable).getByText('2026-12-28')).toBeInTheDocument();
    expect(within(historyTable).getByText('Safety Goggles')).toBeInTheDocument();
    expect(within(historyTable).queryByText('Hidden Sixth Item')).not.toBeInTheDocument();

    // Recent activity feed formats all status descriptions
    expect(screen.getByText('Request submitted for "Digital Multimeter"')).toBeInTheDocument();
    expect(screen.getByText('Request approved for "Arduino Kit"')).toBeInTheDocument();
    expect(screen.getByText('Handover confirmed: "T-Square" is out on loan')).toBeInTheDocument();
    expect(screen.getByText('Return initiated for "Lab Coat"')).toBeInTheDocument();
    expect(screen.getByText('Return confirmed for "Calculus Book"')).toBeInTheDocument();
    expect(screen.getByText('Request declined for "Badminton Racket"')).toBeInTheDocument();
    expect(screen.getByText('Request cancelled for "Tripod"')).toBeInTheDocument();

    // Charts rendered with exact Chart.js datasets and color maps
    const doughnut = screen.getByTestId('mock-doughnut-chart');
    const doughnutData = JSON.parse(doughnut.getAttribute('data-chart') || '{}');
    expect(doughnutData.labels).toEqual([
      'Electronics & Gadgets',
      'Academic & Engineering',
      'Books & Reviewers',
      'Unknown Category',
    ]);
    expect(doughnutData.datasets[0].data).toEqual([8, 5, 3, 1]);
    expect(doughnutData.datasets[0].backgroundColor).toEqual([
      '#1D4ED8',
      '#8B1E24',
      '#9A5B13',
      '#475569',
    ]);

    const bar = screen.getByTestId('mock-bar-chart');
    const barData = JSON.parse(bar.getAttribute('data-chart') || '{}');
    expect(barData.labels).toEqual(['CICS', 'COE', 'CET', 'CAFAD']);
    expect(barData.datasets[0].data).toEqual([12, 9, 6, 4]);
    expect(barData.datasets[0].backgroundColor).toEqual([
      '#60A5FA',
      '#F87171',
      '#FDE047',
      '#4ADE80',
    ]);
    expect(barData.datasets[0].borderColor).toEqual([
      '#3B82F6',
      '#EF4444',
      '#EAB308',
      '#22C55E',
    ]);
  });

  it('shows graceful empty states in DashboardPage, CategoryChart, and CollegeActivityChart', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: mockUser }, 200));
      }
      if (url === '/api/analytics/me') {
        return Promise.resolve(
          makeJsonResponse(
            {
              stats: {
                activeListings: 0,
                itemsBorrowing: 0,
                pendingRequests: 0,
                completedReturns: 0,
              },
              recentActivity: [],
              borrowingHistory: [],
            } satisfies PersonalAnalyticsResponse,
            200
          )
        );
      }
      if (url === '/api/analytics/community') {
        return Promise.resolve(
          makeJsonResponse(
            {
              topCategories: [],
              collegeActivity: [],
            } satisfies CommunityAnalyticsResponse,
            200
          )
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/dashboard');

    expect(
      await screen.findByText('No borrowing records yet. Browse the catalog to request an item.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('No lending or borrowing activity recorded yet')
    ).toBeInTheDocument();
    expect(
      screen.getByText('No items listed yet. Category counts will appear once listings are posted.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('No borrowing transactions recorded across colleges yet.')
    ).toBeInTheDocument();

    // Direct chart component empty states
    const { unmount } = render(<CategoryChart data={[]} />);
    expect(screen.getAllByText(/No items listed yet/i).length).toBeGreaterThanOrEqual(1);
    unmount();

    render(<CollegeActivityChart data={[]} />);
    expect(screen.getAllByText(/No borrowing transactions recorded/i).length).toBeGreaterThanOrEqual(
      1
    );
  });

  it('renders cleanly with future Phase 7 community payload (campusKpis null, undefined, or populated + meta)', async () => {
    const phase7Populated: CommunityAnalyticsResponse = {
      ...sampleCommunityAnalytics,
      campusKpis: {
        median_approval_hours: 3.5,
        on_time_return_rate_pct: 96.2,
        active_loans_count: 14,
      },
      meta: {
        source: 'motherduck_gold_snapshot',
        watermarkEventSeq: 128,
        computedAt: '2026-12-30T11:00:00Z',
      },
    };

    const phase7NullKpis: CommunityAnalyticsResponse = {
      ...sampleCommunityAnalytics,
      campusKpis: null,
      meta: {
        source: 'live_sql_fallback',
        computedAt: '2026-12-30T11:05:00Z',
      },
    };

    let communityPayload: CommunityAnalyticsResponse = phase7Populated;

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: mockUser }, 200));
      }
      if (url === '/api/analytics/me') {
        return Promise.resolve(makeJsonResponse(samplePersonalAnalytics, 200));
      }
      if (url === '/api/analytics/community') {
        return Promise.resolve(makeJsonResponse(communityPayload, 200));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const { unmount } = renderAppAt('/dashboard');
    expect(await screen.findByTestId('mock-doughnut-chart')).toBeInTheDocument();
    expect(screen.getByTestId('mock-bar-chart')).toBeInTheDocument();
    unmount();

    communityPayload = phase7NullKpis;
    renderAppAt('/dashboard');
    expect(await screen.findByTestId('mock-doughnut-chart')).toBeInTheDocument();
    expect(screen.getByTestId('mock-bar-chart')).toBeInTheDocument();
  });

  it('redirects /dashboard.html to /dashboard for authenticated users and protects /dashboard from guests', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/config') {
        return Promise.resolve(
          makeJsonResponse({
            googleAuthEnabled: false,
            allowedEmailDomain: 'g.batstate-u.edu.ph',
          })
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const { unmount } = renderAppAt('/dashboard.html');
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        '/signin?redirect=%2Fdashboard'
      );
    });
    unmount();

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: mockUser }, 200));
      }
      if (url === '/api/analytics/me') {
        return Promise.resolve(makeJsonResponse(samplePersonalAnalytics, 200));
      }
      if (url === '/api/analytics/community') {
        return Promise.resolve(makeJsonResponse(sampleCommunityAnalytics, 200));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/dashboard.html');
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/dashboard');
    });
    expect(await screen.findByRole('heading', { name: 'Student Dashboard' })).toBeInTheDocument();
  });

  it('handles analytics API failures gracefully and cleans up mid-fetch on unmount', async () => {
    let resolveCommunity!: (res: Response) => void;
    const communityPromise = new Promise<Response>((resolve) => {
      resolveCommunity = resolve;
    });

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: mockUser }, 200));
      }
      if (url === '/api/analytics/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Server error' }, 500));
      }
      if (url === '/api/analytics/community') {
        return communityPromise;
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { unmount } = renderAppAt('/dashboard');

    await waitFor(() => {
      expect(
        screen.getByText('No lending or borrowing activity recorded yet')
      ).toBeInTheDocument();
    });

    expect(document.getElementById('stat-active-listings')).toHaveTextContent('0');

    unmount();
    resolveCommunity(makeJsonResponse(sampleCommunityAnalytics, 200));
    await Promise.resolve();

    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
