import { Hono } from 'hono';
import { requireAuth } from '../middleware/auth';
import { requireSupabase } from '../services/supabase';
import type { AppEnv } from '../types/env';
import { normalizeItemRecord } from '../utils/itemHelpers';
import { logError } from '../utils/logger';

const ALLOWED_COLLEGES = new Set(['CICS', 'COE', 'CET', 'CAFAD']);

function normalizeItemRelation(
  rows: Array<Record<string, unknown>> | null | undefined
): Array<Record<string, unknown>> {
  return (rows || []).map((row) => ({
    ...row,
    item: row.item ? normalizeItemRecord(row.item) : row.item,
  }));
}

/**
 * Creates the `/api/analytics` router mirroring `/me` and `/community` endpoints.
 */
export function createAnalyticsRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  /**
   * GET /api/analytics/me
   * Personal dashboard metrics for the authenticated student.
   */
  router.get('/me', requireSupabase, requireAuth, async (c) => {
    const supabaseAdmin = c.var.supabaseAdmin!;
    const userId = c.var.user!.id;

    try {
      const [
        { count: activeListingsCount },
        { count: itemsBorrowingCount },
        { count: incomingPendingCount },
        { count: outgoingPendingCount },
        { count: completedReturnsCount },
        { data: recentActivity },
        { data: borrowingHistory },
      ] = await Promise.all([
        supabaseAdmin
          .from('items')
          .select('*', { count: 'exact', head: true })
          .eq('owner_id', userId)
          .eq('status', 'available'),
        supabaseAdmin
          .from('borrow_requests')
          .select('*', { count: 'exact', head: true })
          .eq('borrower_id', userId)
          .eq('status', 'borrowing'),
        supabaseAdmin
          .from('borrow_requests')
          .select('*', { count: 'exact', head: true })
          .eq('owner_id', userId)
          .eq('status', 'pending'),
        supabaseAdmin
          .from('borrow_requests')
          .select('*', { count: 'exact', head: true })
          .eq('borrower_id', userId)
          .eq('status', 'pending'),
        supabaseAdmin
          .from('borrow_requests')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'returned')
          .or(`owner_id.eq.${userId},borrower_id.eq.${userId}`),
        supabaseAdmin
          .from('borrow_requests')
          .select(
            '*, item:items(*), borrower:profiles!borrow_requests_borrower_id_fkey(full_name), owner:profiles!borrow_requests_owner_id_fkey(full_name)'
          )
          .or(`owner_id.eq.${userId},borrower_id.eq.${userId}`)
          .order('updated_at', { ascending: false })
          .limit(10),
        supabaseAdmin
          .from('borrow_requests')
          .select(
            '*, item:items(*), owner:profiles!borrow_requests_owner_id_fkey(full_name, college)'
          )
          .eq('borrower_id', userId)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

      const totalPendingCount =
        (incomingPendingCount || 0) + (outgoingPendingCount || 0);

      return c.json({
        stats: {
          activeListings: activeListingsCount || 0,
          itemsBorrowing: itemsBorrowingCount || 0,
          pendingRequests: totalPendingCount || 0,
          completedReturns: completedReturnsCount || 0,
        },
        recentActivity: normalizeItemRelation(
          recentActivity as Array<Record<string, unknown>> | null
        ),
        borrowingHistory: normalizeItemRelation(
          borrowingHistory as Array<Record<string, unknown>> | null
        ),
      });
    } catch (err) {
      logError({
        event: 'personal_analytics_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to retrieve personal analytics.' }, 500);
    }
  });

  /**
   * GET /api/analytics/community
   * Campus analytics: Top Items by Category and Borrowing Activity by College.
   */
  router.get('/community', requireSupabase, async (c) => {
    const supabaseAdmin = c.var.supabaseAdmin!;

    try {
      const { data: items, error: itemsError } = await supabaseAdmin
        .from('items')
        .select('id, category, status');

      if (itemsError) {
        return c.json({ error: itemsError.message }, 400);
      }

      const categoryMap: Record<string, number> = {};
      for (const item of items || []) {
        const cat =
          typeof item.category === 'string' && item.category
            ? item.category
            : 'Other';
        categoryMap[cat] = (categoryMap[cat] || 0) + 1;
      }

      const topCategories = Object.entries(categoryMap)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);

      const { data: requests, error: requestsError } = await supabaseAdmin
        .from('borrow_requests')
        .select(
          'id, borrower:profiles!borrow_requests_borrower_id_fkey(college)'
        );

      if (requestsError) {
        return c.json({ error: requestsError.message }, 400);
      }

      const collegeMap: Record<string, number> = {};
      for (const req of requests || []) {
        const borrower = req.borrower as { college?: string | null } | null;
        const col = borrower?.college;
        if (col && ALLOWED_COLLEGES.has(col)) {
          collegeMap[col] = (collegeMap[col] || 0) + 1;
        }
      }

      const collegeActivity = Object.entries(collegeMap)
        .map(([college, count]) => ({ college, count }))
        .sort((a, b) => b.count - a.count);

      return c.json({
        topCategories,
        collegeActivity,
      });
    } catch (err) {
      logError({
        event: 'community_analytics_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to retrieve community analytics.' }, 500);
    }
  });

  return router;
}
