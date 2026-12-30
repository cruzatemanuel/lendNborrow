import { useEffect, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { analyticsApi } from '../api/analytics';
import { CategoryChart } from '../components/CategoryChart';
import { CollegeActivityChart } from '../components/CollegeActivityChart';
import { StationaryGlowCard } from '../components/StationaryGlowCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useCardGlow } from '../hooks/useCardGlow';
import type {
  CommunityAnalyticsResponse,
  PersonalAnalyticsStats,
} from '../types/analytics';
import type { BorrowRequest } from '../types/request';

const EMPTY_STATS: PersonalAnalyticsStats = {
  activeListings: 0,
  itemsBorrowing: 0,
  pendingRequests: 0,
  completedReturns: 0,
};

const EMPTY_COMMUNITY: CommunityAnalyticsResponse = {
  topCategories: [],
  collegeActivity: [],
  campusKpis: null,
};

function formatActivityText(act: BorrowRequest): string {
  const itemTitle = act.item?.title || 'an item';
  switch (act.status) {
    case 'pending':
      return `Request submitted for "${itemTitle}"`;
    case 'approved':
      return `Request approved for "${itemTitle}"`;
    case 'borrowing':
      return `Handover confirmed: "${itemTitle}" is out on loan`;
    case 'return_submitted':
      return `Return initiated for "${itemTitle}"`;
    case 'returned':
      return `Return confirmed for "${itemTitle}"`;
    case 'rejected':
      return `Request declined for "${itemTitle}"`;
    case 'cancelled':
      return `Request cancelled for "${itemTitle}"`;
    default:
      return `Status updated on "${itemTitle}": ${act.status}`;
  }
}

function formatActivityTime(act: BorrowRequest): string {
  const raw = act.updated_at || act.created_at;
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface StatCardProps {
  label: string;
  value: number;
  description: string;
  valueId: string;
  icon: ReactNode;
}

function StatCard({
  label,
  value,
  description,
  valueId,
  icon,
}: StatCardProps): JSX.Element {
  const cardRef = useCardGlow<HTMLDivElement>({ tilt: true });

  return (
    <div className="card-tilt-wrap">
      <div ref={cardRef} className="stat-card">
        <div className="stat-card-hdr">
          <span>{label}</span>
          <span className="stat-card-icon-wrap" aria-hidden="true">
            {icon}
          </span>
        </div>
        <div className="stat-card-body">
          <div className="stat-value" id={valueId}>
            {value}
          </div>
          <div className="stat-desc">{description}</div>
        </div>
      </div>
    </div>
  );
}

function AnalyticsChartCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}): JSX.Element {
  const cardRef = useCardGlow<HTMLDivElement>({ tilt: true });

  return (
    <div className="card-tilt-wrap">
      <div ref={cardRef} className="analytics-card">
        <h3 className="analytics-card-title">{title}</h3>
        <div className="analytics-chart-box">{children}</div>
      </div>
    </div>
  );
}

/**
 * Protected student analytics dashboard showing personal metrics, borrowing history,
 * recent activity feed, and campus-wide lending charts (Phase 7 snapshot compatible).
 */
export function DashboardPage(): JSX.Element {
  const { user } = useAuth();

  const [stats, setStats] = useState<PersonalAnalyticsStats>(EMPTY_STATS);
  const [recentActivity, setRecentActivity] = useState<BorrowRequest[]>([]);
  const [borrowingHistory, setBorrowingHistory] = useState<BorrowRequest[]>([]);
  const [personalLoading, setPersonalLoading] = useState(true);

  const [community, setCommunity] = useState<CommunityAnalyticsResponse>(EMPTY_COMMUNITY);
  const [communityLoading, setCommunityLoading] = useState(true);

  useEffect(() => {
    document.title = 'Dashboard — lendNborrow';
    let active = true;

    async function loadPersonal() {
      try {
        const myData = await analyticsApi.getMyAnalytics();
        if (!active) return;
        setStats(myData?.stats ?? EMPTY_STATS);
        setRecentActivity(Array.isArray(myData?.recentActivity) ? myData.recentActivity : []);
        setBorrowingHistory(
          Array.isArray(myData?.borrowingHistory) ? myData.borrowingHistory : []
        );
      } catch {
        if (!active) return;
        setStats(EMPTY_STATS);
        setRecentActivity([]);
        setBorrowingHistory([]);
      } finally {
        if (active) {
          setPersonalLoading(false);
        }
      }
    }

    async function loadCommunity() {
      try {
        const commData = await analyticsApi.getCommunityAnalytics();
        if (!active) return;
        setCommunity({
          topCategories: Array.isArray(commData?.topCategories) ? commData.topCategories : [],
          collegeActivity: Array.isArray(commData?.collegeActivity)
            ? commData.collegeActivity
            : [],
          campusKpis: commData?.campusKpis ?? null,
          meta: commData?.meta,
        });
      } catch {
        if (!active) return;
        setCommunity(EMPTY_COMMUNITY);
      } finally {
        if (active) {
          setCommunityLoading(false);
        }
      }
    }

    void Promise.all([loadPersonal(), loadCommunity()]);

    return () => {
      active = false;
    };
  }, []);

  const welcomeSubtitle = user?.full_name
    ? `${user.full_name} · ${user.college || 'Alangilan Campus'}`
    : 'Manage your listed items, active loans, and pending requests';

  const recentHistoryRows = borrowingHistory.slice(0, 5);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Student Dashboard</h1>
          <p className="page-subtitle" id="welcome-msg">
            {welcomeSubtitle}
          </p>
        </div>
        <div className="page-actions">
          <Link to="/listings/new" className="btn btn-maroon">
            List an Item
          </Link>
          <Link to="/browse" className="btn btn-black">
            Browse Catalog
          </Link>
        </div>
      </div>

      <div className="stat-panel-grid">
        <StatCard
          label="Active Listings"
          value={stats.activeListings ?? 0}
          description="available to lend"
          valueId="stat-active-listings"
          icon={
            <svg
              className="stat-card-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
              <path d="m3.3 7 8.7 5 8.7-5" />
              <path d="M12 22V12" />
            </svg>
          }
        />

        <StatCard
          label="My Borrowed Items"
          value={stats.itemsBorrowing ?? 0}
          description="currently on loan"
          valueId="stat-items-borrowing"
          icon={
            <svg
              className="stat-card-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" />
              <path d="M9 14l2 2 4-4" />
            </svg>
          }
        />

        <StatCard
          label="Pending Approvals"
          value={stats.pendingRequests ?? 0}
          description="awaiting response"
          valueId="stat-pending-requests"
          icon={
            <svg
              className="stat-card-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
              <polyline points="12 7 12 12 15.5 14" />
            </svg>
          }
        />

        <StatCard
          label="Completed Returns"
          value={stats.completedReturns ?? 0}
          description="returned on campus"
          valueId="stat-completed-returns"
          icon={
            <svg
              className="stat-card-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          }
        />
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-main-col">
          <StationaryGlowCard className="card">
            <div className="card-body">
              <div className="card-header-row">
                <h2 className="section-title">Recent Borrowing History</h2>
                <Link to="/my-borrows" className="link-action">
                  View All
                </Link>
              </div>

              <div className="table-responsive">
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Owner</th>
                      <th>Due Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody id="history-tbody">
                    {personalLoading ? (
                      <tr>
                        <td colSpan={4} className="table-empty-cell">
                          Loading borrowing history...
                        </td>
                      </tr>
                    ) : recentHistoryRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="table-empty-cell">
                          No borrowing records yet. Browse the catalog to request an item.
                        </td>
                      </tr>
                    ) : (
                      recentHistoryRows.map((req) => (
                        <tr key={req.id}>
                          <td className="td-title">{req.item?.title || 'Item'}</td>
                          <td>{req.owner?.full_name || 'Student'}</td>
                          <td>{req.due_date || '—'}</td>
                          <td>
                            <StatusBadge status={req.status} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </StationaryGlowCard>

          <section className="analytics-section" aria-labelledby="analytics-section-title">
            <div className="analytics-section-header">
              <h2 className="section-title" id="analytics-section-title">
                Campus Lending Analytics
              </h2>
              <p className="section-subtitle">
                Live category breakdown and borrowing activity across BatStateU Alangilan colleges
              </p>
            </div>

            <div className="analytics-grid">
              <AnalyticsChartCard title="Top Items by Category">
                {communityLoading ? (
                  <div className="loading-box" role="status">
                    <div className="spinner" aria-hidden="true" />
                    <p>Loading category analytics...</p>
                  </div>
                ) : (
                  <CategoryChart data={community.topCategories} />
                )}
              </AnalyticsChartCard>

              <AnalyticsChartCard title="Borrowing Activity by College">
                {communityLoading ? (
                  <div className="loading-box" role="status">
                    <div className="spinner" aria-hidden="true" />
                    <p>Loading college analytics...</p>
                  </div>
                ) : (
                  <CollegeActivityChart data={community.collegeActivity} />
                )}
              </AnalyticsChartCard>
            </div>
          </section>
        </div>

        <StationaryGlowCard className="sidebar-blush">
          <h3 className="sidebar-title">Recent Activity</h3>
          <div id="activity-container" className="activity-list">
            {personalLoading ? (
              <div className="loading-box" role="status">
                <div className="spinner" aria-hidden="true" />
                <p>Loading activity...</p>
              </div>
            ) : recentActivity.length === 0 ? (
              <p className="form-help">No lending or borrowing activity recorded yet</p>
            ) : (
              recentActivity.map((act) => (
                <div key={act.id} className="activity-item">
                  <span>{formatActivityText(act)}</span>
                  <span className="activity-time">{formatActivityTime(act)}</span>
                </div>
              ))
            )}
          </div>
        </StationaryGlowCard>
      </div>
    </>
  );
}
