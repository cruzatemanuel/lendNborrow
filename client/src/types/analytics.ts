import type { BorrowRequest } from './request';

export interface PersonalAnalyticsStats {
  activeListings: number;
  itemsBorrowing: number;
  pendingRequests: number;
  completedReturns: number;
}

export interface PersonalAnalyticsResponse {
  stats: PersonalAnalyticsStats;
  recentActivity: BorrowRequest[];
  borrowingHistory: BorrowRequest[];
}

export interface CategoryCount {
  name: string;
  count: number;
}

export interface CollegeCount {
  college: string;
  count: number;
}

/**
 * Phase 7 Data Engineering Extension Seam:
 * Pre-computed campus-level KPIs from MotherDuck Gold mart (`gold.mart_campus_turnaround_and_reliability`).
 */
export interface CampusKpis {
  median_approval_hours?: number | null;
  on_time_return_rate_pct?: number | null;
  active_loans_count?: number;
}

/**
 * Phase 7 Data Engineering Extension Seam:
 * Snapshot metadata emitted by `/api/analytics/community` once snapshot cutover is active.
 */
export interface AnalyticsMeta {
  source: 'motherduck_gold_snapshot' | 'live_sql_fallback' | string;
  watermarkEventSeq?: number;
  computedAt: string;
}

export interface CommunityAnalyticsResponse {
  topCategories: CategoryCount[];
  collegeActivity: CollegeCount[];
  campusKpis?: CampusKpis | null;
  meta?: AnalyticsMeta;
}
