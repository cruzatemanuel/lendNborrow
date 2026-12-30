import type { SupabaseClient } from '@supabase/supabase-js';
import type { Context } from 'hono';
import { Hono } from 'hono';
import { requireActiveVerifiedStudent, requireAuth } from '../middleware/auth';
import { requireSupabase } from '../services/supabase';
import type { AppEnv } from '../types/env';
import { normalizeItemRecord } from '../utils/itemHelpers';
import { logError } from '../utils/logger';

function normalizeRequestRecord<T>(reqRecord: T): T {
  if (!reqRecord || typeof reqRecord !== 'object') return reqRecord;
  const record = reqRecord as Record<string, unknown>;
  return {
    ...record,
    item: record.item ? normalizeItemRecord(record.item) : record.item,
  } as T;
}

/**
 * Returns today's calendar date (`YYYY-MM-DD`) in `Asia/Manila` so pickup date
 * validation on UTC Cloudflare Workers matches BatStateU local dates (00:00–07:59 PHT).
 */
export function getTodayManilaDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

async function parseJsonBody(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  const parsed = await c.req.json<unknown>().catch(() => ({}));
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

async function fetchBorrowRequestById(
  supabaseAdmin: SupabaseClient,
  id: string
): Promise<{
  data: Record<string, unknown> | null;
  error: { message?: string } | null;
}> {
  return supabaseAdmin.from('borrow_requests').select('*').eq('id', id).single();
}

function isMissingRpcFunctionError(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST202' ||
    error.code === '42883' ||
    /could not find the function|does not exist/i.test(error.message || '')
  );
}

/**
 * Creates the `/api/requests` router mirroring all 10 Express borrow-request endpoints.
 */
export function createRequestsRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  /**
   * GET /api/requests/incoming
   * Returns borrow requests received by the current student as the item owner.
   */
  router.get('/incoming', requireSupabase, requireAuth, async (c) => {
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;

    try {
      const { data: requests, error } = await supabaseAdmin
        .from('borrow_requests')
        .select(
          '*, item:items(*), borrower:profiles!borrow_requests_borrower_id_fkey(id, full_name, college, campus, student_number, contact)'
        )
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        return c.json({ error: error.message }, 400);
      }

      return c.json({ requests: (requests || []).map(normalizeRequestRecord) });
    } catch (err) {
      logError({
        event: 'incoming_requests_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to retrieve incoming requests.' }, 500);
    }
  });

  /**
   * GET /api/requests/mine
   * Returns borrow requests created by the current student as borrower.
   */
  router.get('/mine', requireSupabase, requireAuth, async (c) => {
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;

    try {
      const { data: requests, error } = await supabaseAdmin
        .from('borrow_requests')
        .select(
          '*, item:items(*), owner:profiles!borrow_requests_owner_id_fkey(id, full_name, college, campus, contact)'
        )
        .eq('borrower_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        return c.json({ error: error.message }, 400);
      }

      return c.json({ requests: (requests || []).map(normalizeRequestRecord) });
    } catch (err) {
      logError({
        event: 'outgoing_requests_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to retrieve your borrow requests.' }, 500);
    }
  });

  /**
   * GET /api/requests/:id
   * Retrieve single request with full item and party details.
   */
  router.get('/:id', requireSupabase, requireAuth, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;

    try {
      const { data: request, error } = await supabaseAdmin
        .from('borrow_requests')
        .select(
          '*, item:items(*), borrower:profiles!borrow_requests_borrower_id_fkey(*), owner:profiles!borrow_requests_owner_id_fkey(*)'
        )
        .eq('id', id)
        .single();

      if (error || !request) {
        return c.json({ error: 'Borrow request not found.' }, 404);
      }

      if (request.borrower_id !== user.id && request.owner_id !== user.id) {
        return c.json({ error: 'Unauthorized to view this request.' }, 403);
      }

      return c.json({ request: normalizeRequestRecord(request) });
    } catch (err) {
      logError({
        event: 'request_detail_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to retrieve request details.' }, 500);
    }
  });

  /**
   * POST /api/requests
   * Submit a borrow request. Enforces all business rules including `Asia/Manila` pickup date.
   */
  router.post(
    '/',
    requireSupabase,
    requireAuth,
    requireActiveVerifiedStudent,
    async (c) => {
      const supabaseAdmin = c.var.supabaseAdmin!;
      const user = c.var.user!;
      const body = await parseJsonBody(c);

      const itemId = typeof body.item_id === 'string' ? body.item_id : '';
      const startDate = typeof body.start_date === 'string' ? body.start_date : '';
      const dueDate = typeof body.due_date === 'string' ? body.due_date : '';
      const message = typeof body.message === 'string' ? body.message : '';

      if (!itemId || !startDate || !dueDate) {
        return c.json(
          { error: 'Item, pickup date, and return date are required.' },
          400
        );
      }

      try {
        const { data: item, error: itemError } = await supabaseAdmin
          .from('items')
          .select('*')
          .eq('id', itemId)
          .single();

        if (itemError || !item) {
          return c.json({ error: 'Item not found.' }, 404);
        }

        if (item.owner_id === user.id) {
          return c.json({ error: 'You cannot borrow your own listed item.' }, 400);
        }

        if (item.status !== 'available') {
          return c.json(
            {
              error: `This item is currently ${item.status} and cannot be requested.`,
            },
            400
          );
        }

        const todayStr = getTodayManilaDateString();
        if (startDate < todayStr) {
          return c.json({ error: 'Pickup date cannot be in the past.' }, 400);
        }

        if (dueDate < startDate) {
          return c.json(
            { error: 'Return date must be on or after the pickup date.' },
            400
          );
        }

        const startMs = new Date(startDate).getTime();
        const dueMs = new Date(dueDate).getTime();
        const dayDiff = Math.round((dueMs - startMs) / (1000 * 60 * 60 * 24)) + 1;

        if (dayDiff > Number(item.max_borrow_days)) {
          return c.json(
            {
              error: `Requested duration (${dayDiff} days) exceeds maximum allowed for this item (${item.max_borrow_days} days).`,
            },
            400
          );
        }

        const { data: existingPending } = await supabaseAdmin
          .from('borrow_requests')
          .select('id')
          .eq('item_id', itemId)
          .eq('borrower_id', user.id)
          .eq('status', 'pending');

        if (existingPending && existingPending.length > 0) {
          return c.json(
            {
              error: 'You already have an active pending request for this item.',
            },
            400
          );
        }

        const { data: newRequest, error: createError } = await supabaseAdmin
          .from('borrow_requests')
          .insert({
            item_id: itemId,
            borrower_id: user.id,
            owner_id: item.owner_id,
            status: 'pending',
            start_date: startDate,
            due_date: dueDate,
            message: message.trim(),
          })
          .select()
          .single();

        if (createError) {
          return c.json({ error: createError.message }, 400);
        }

        return c.json(
          {
            message: 'Borrow request submitted successfully.',
            request: newRequest,
          },
          201
        );
      } catch (err) {
        logError({
          event: 'create_request_error',
          message: err instanceof Error ? err.message : String(err),
        });
        return c.json({ error: 'Failed to submit borrow request.' }, 500);
      }
    }
  );

  /**
   * POST /api/requests/:id/approve
   * Owner approves request (calls `approve_request` SQL RPC or falls back cleanly).
   */
  router.post('/:id/approve', requireSupabase, requireAuth, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;

    try {
      const { data: reqData, error: findError } = await supabaseAdmin
        .from('borrow_requests')
        .select('*, item:items(status)')
        .eq('id', id)
        .single();

      if (findError || !reqData) {
        return c.json({ error: 'Borrow request not found.' }, 404);
      }

      if (reqData.owner_id !== user.id) {
        return c.json(
          { error: 'Unauthorized. Only the item owner can approve requests.' },
          403
        );
      }

      if (reqData.status !== 'pending') {
        return c.json(
          { error: `Cannot approve request with status '${reqData.status}'.` },
          400
        );
      }

      const itemRelation = reqData.item as { status?: string } | null | undefined;
      if (itemRelation?.status !== 'available') {
        return c.json(
          { error: 'Item is currently borrowed or unavailable.' },
          400
        );
      }

      const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc(
        'approve_request',
        {
          p_request_id: id,
          p_owner_id: user.id,
        }
      );

      if (!rpcError) {
        return c.json({
          message:
            'Request approved successfully. Other pending requests have been declined.',
          request: rpcResult,
        });
      }

      if (!isMissingRpcFunctionError(rpcError)) {
        logError({
          event: 'approve_request_rpc_conflict',
          code: rpcError.code,
          message: rpcError.message,
        });
        return c.json(
          { error: rpcError.message || 'Request state conflict.' },
          409
        );
      }

      const now = new Date().toISOString();
      const { error: approveUpdateError } = await supabaseAdmin
        .from('borrow_requests')
        .update({ status: 'approved', updated_at: now })
        .eq('id', id);

      if (approveUpdateError) {
        logError({
          event: 'approve_request_fallback_update_error',
          message: approveUpdateError.message,
        });
        return c.json({ error: 'Failed to approve request.' }, 500);
      }

      const { error: rejectOthersError } = await supabaseAdmin
        .from('borrow_requests')
        .update({
          status: 'rejected',
          rejection_reason: 'Another request was approved for this item',
          updated_at: now,
        })
        .eq('item_id', reqData.item_id)
        .eq('status', 'pending')
        .neq('id', id);

      if (rejectOthersError) {
        logError({
          event: 'approve_request_fallback_reject_others_error',
          message: rejectOthersError.message,
        });
        return c.json({ error: 'Failed to approve request.' }, 500);
      }

      return c.json({
        message: 'Request approved successfully.',
      });
    } catch (err) {
      logError({
        event: 'approve_request_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to approve request.' }, 500);
    }
  });

  /**
   * POST /api/requests/:id/reject
   * Owner rejects request (requires non-empty reason).
   */
  router.post('/:id/reject', requireSupabase, requireAuth, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;
    const body = await parseJsonBody(c);
    const reason = typeof body.reason === 'string' ? body.reason : '';

    if (!reason.trim()) {
      return c.json({ error: 'A rejection reason is required.' }, 400);
    }

    try {
      const { data: reqData, error: findError } = await fetchBorrowRequestById(
        supabaseAdmin,
        id
      );

      if (findError || !reqData) {
        return c.json({ error: 'Borrow request not found.' }, 404);
      }

      if (reqData.owner_id !== user.id) {
        return c.json({ error: 'Unauthorized.' }, 403);
      }

      if (reqData.status !== 'pending') {
        return c.json(
          { error: `Cannot reject request with status '${reqData.status}'.` },
          400
        );
      }

      const { data: updated, error: updateError } = await supabaseAdmin
        .from('borrow_requests')
        .update({
          status: 'rejected',
          rejection_reason: reason.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (updateError) {
        return c.json({ error: updateError.message }, 400);
      }

      return c.json({
        message: 'Request has been rejected.',
        request: updated,
      });
    } catch (err) {
      logError({
        event: 'reject_request_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to reject request.' }, 500);
    }
  });

  /**
   * POST /api/requests/:id/cancel
   * Borrower cancels their pending request.
   */
  router.post('/:id/cancel', requireSupabase, requireAuth, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;

    try {
      const { data: reqData, error: findError } = await fetchBorrowRequestById(
        supabaseAdmin,
        id
      );

      if (findError || !reqData) {
        return c.json({ error: 'Borrow request not found.' }, 404);
      }

      if (reqData.borrower_id !== user.id) {
        return c.json(
          { error: 'Unauthorized. You can only cancel your own requests.' },
          403
        );
      }

      if (reqData.status !== 'pending') {
        return c.json(
          {
            error: `Only pending requests can be cancelled (current: ${reqData.status}).`,
          },
          400
        );
      }

      const { data: updated, error: updateError } = await supabaseAdmin
        .from('borrow_requests')
        .update({
          status: 'cancelled',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (updateError) {
        return c.json({ error: updateError.message }, 400);
      }

      return c.json({
        message: 'Request cancelled successfully.',
        request: updated,
      });
    } catch (err) {
      logError({
        event: 'cancel_request_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to cancel request.' }, 500);
    }
  });

  /**
   * POST /api/requests/:id/pickup
   * Owner confirms physical handover. Request -> 'borrowing', Item -> 'borrowed'.
   */
  router.post('/:id/pickup', requireSupabase, requireAuth, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;

    try {
      const { data: reqData, error: findError } = await fetchBorrowRequestById(
        supabaseAdmin,
        id
      );

      if (findError || !reqData) {
        return c.json({ error: 'Borrow request not found.' }, 404);
      }

      if (reqData.owner_id !== user.id) {
        return c.json(
          { error: 'Unauthorized. Only the owner confirms handover.' },
          403
        );
      }

      if (reqData.status !== 'approved') {
        return c.json(
          {
            error: `Pickup can only be confirmed for approved requests (current: ${reqData.status}).`,
          },
          400
        );
      }

      const now = new Date().toISOString();

      const { data: updatedReq, error: reqUpdateError } = await supabaseAdmin
        .from('borrow_requests')
        .update({
          status: 'borrowing',
          picked_up_at: now,
          updated_at: now,
        })
        .eq('id', id)
        .select()
        .single();

      if (reqUpdateError) {
        return c.json({ error: reqUpdateError.message }, 400);
      }

      const { error: itemUpdateError } = await supabaseAdmin
        .from('items')
        .update({
          status: 'borrowed',
          updated_at: now,
        })
        .eq('id', reqData.item_id);

      if (itemUpdateError) {
        logError({
          event: 'pickup_item_update_error',
          message: itemUpdateError.message,
        });
        return c.json({ error: 'Failed to record item pickup.' }, 500);
      }

      return c.json({
        message: 'Item pickup confirmed. Borrowing is now active.',
        request: updatedReq,
      });
    } catch (err) {
      logError({
        event: 'pickup_request_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to record item pickup.' }, 500);
    }
  });

  /**
   * POST /api/requests/:id/return
   * Borrower initiates item return -> status transitions to 'return_submitted'.
   */
  router.post('/:id/return', requireSupabase, requireAuth, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;
    const body = await parseJsonBody(c);
    const conditionNote =
      typeof body.condition_note === 'string' ? body.condition_note.trim() : '';

    try {
      const { data: reqData, error: findError } = await fetchBorrowRequestById(
        supabaseAdmin,
        id
      );

      if (findError || !reqData) {
        return c.json({ error: 'Borrow request not found.' }, 404);
      }

      if (reqData.borrower_id !== user.id) {
        return c.json(
          { error: 'Unauthorized. Only the borrower can submit a return.' },
          403
        );
      }

      if (reqData.status !== 'borrowing') {
        return c.json(
          {
            error: `Cannot submit return for request with status '${reqData.status}'.`,
          },
          400
        );
      }

      const now = new Date().toISOString();

      const { data: updatedReq, error: reqUpdateError } = await supabaseAdmin
        .from('borrow_requests')
        .update({
          status: 'return_submitted',
          return_submitted_at: now,
          return_condition: conditionNote || null,
          updated_at: now,
        })
        .eq('id', id)
        .select()
        .single();

      if (reqUpdateError) {
        return c.json({ error: reqUpdateError.message }, 400);
      }

      return c.json({
        message: 'Item return submitted. Awaiting owner confirmation.',
        request: updatedReq,
      });
    } catch (err) {
      logError({
        event: 'submit_return_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to submit return.' }, 500);
    }
  });

  /**
   * POST /api/requests/:id/confirm-return
   * Owner inspects and confirms receipt of returned item.
   * Request -> 'returned', Item -> 'available'.
   */
  router.post('/:id/confirm-return', requireSupabase, requireAuth, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;
    const body = await parseJsonBody(c);
    const condition =
      typeof body.condition === 'string' ? body.condition : 'Good';

    try {
      const { data: reqData, error: findError } = await fetchBorrowRequestById(
        supabaseAdmin,
        id
      );

      if (findError || !reqData) {
        return c.json({ error: 'Borrow request not found.' }, 404);
      }

      if (reqData.owner_id !== user.id) {
        return c.json(
          { error: 'Unauthorized. Only the owner can confirm return.' },
          403
        );
      }

      if (
        reqData.status !== 'return_submitted' &&
        reqData.status !== 'borrowing'
      ) {
        return c.json(
          {
            error: `Cannot confirm return for request in status '${reqData.status}'.`,
          },
          400
        );
      }

      const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc(
        'confirm_return',
        {
          p_request_id: id,
          p_owner_id: user.id,
          p_condition: condition,
        }
      );

      if (!rpcError) {
        return c.json({
          message: 'Return confirmed! Item has been marked available.',
          request: rpcResult,
        });
      }

      if (!isMissingRpcFunctionError(rpcError)) {
        logError({
          event: 'confirm_return_rpc_conflict',
          code: rpcError.code,
          message: rpcError.message,
        });
        return c.json(
          { error: rpcError.message || 'Request state conflict.' },
          409
        );
      }

      const now = new Date().toISOString();
      const cleanCondition = (condition || 'Good').trim();

      const { data: updatedReq, error: reqUpdateError } = await supabaseAdmin
        .from('borrow_requests')
        .update({
          status: 'returned',
          returned_at: now,
          return_condition: cleanCondition,
          updated_at: now,
        })
        .eq('id', id)
        .select()
        .single();

      if (reqUpdateError) {
        logError({
          event: 'confirm_return_fallback_req_error',
          message: reqUpdateError.message,
        });
        return c.json({ error: 'Failed to confirm return.' }, 500);
      }

      const { error: itemUpdateError } = await supabaseAdmin
        .from('items')
        .update({
          status: 'available',
          condition: cleanCondition,
          updated_at: now,
        })
        .eq('id', reqData.item_id);

      if (itemUpdateError) {
        logError({
          event: 'confirm_return_fallback_item_error',
          message: itemUpdateError.message,
        });
        return c.json({ error: 'Failed to confirm return.' }, 500);
      }

      return c.json({
        message: 'Return confirmed! Item is now available.',
        request: updatedReq,
      });
    } catch (err) {
      logError({
        event: 'confirm_return_error',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to confirm return.' }, 500);
    }
  });

  return router;
}
