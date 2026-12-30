import type { SupabaseClient } from '@supabase/supabase-js';
import type { Context } from 'hono';
import { Hono } from 'hono';
import { getWorkerConfig } from '../config/env';
import { requireActiveVerifiedStudent, requireAuth } from '../middleware/auth';
import { requireSupabase } from '../services/supabase';
import type { AppEnv } from '../types/env';
import {
  getImageExtension,
  normalizeItemRecord,
  parseAndValidateFacebookUrl,
  parseAndValidateLiability,
  sanitizeSearchTerm,
  validateImageFile,
  validateImageMagicBytes,
} from '../utils/itemHelpers';
import { logError } from '../utils/logger';

const MAX_MULTIPART_CONTENT_LENGTH = 6 * 1024 * 1024;

const OPTIONAL_SCHEMA_COLUMN_REGEX =
  /has_liability|liability_amount|liability_terms|facebook_url/i;

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

interface ParsedItemPayload {
  body: Record<string, unknown>;
  imageFile: File | null;
  parseError?: string;
}

/**
 * Parses either `multipart/form-data` / `application/x-www-form-urlencoded`
 * (via Web `FormData` / Hono `parseBody`) or JSON payloads cleanly.
 */
async function parseItemRequestPayload(c: Context<AppEnv>): Promise<ParsedItemPayload> {
  const contentType = (c.req.header('content-type') || '').toLowerCase();
  const isFormPayload =
    contentType.includes('multipart/form-data') ||
    contentType.includes('application/x-www-form-urlencoded');

  if (isFormPayload) {
    if (contentType.includes('multipart/form-data')) {
      const contentLengthHeader = c.req.header('content-length');
      if (contentLengthHeader) {
        const parsedLength = Number(contentLengthHeader.trim());
        if (
          Number.isInteger(parsedLength) &&
          Number.isFinite(parsedLength) &&
          parsedLength > MAX_MULTIPART_CONTENT_LENGTH
        ) {
          return {
            body: {},
            imageFile: null,
            parseError: 'Image file size must be 5 MB or less.',
          };
        }
      }
    }

    try {
      const parsed = await c.req.parseBody();
      const body: Record<string, unknown> = {};
      let imageFile: File | null = null;

      for (const [key, rawValue] of Object.entries(parsed)) {
        const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
        if (key === 'image') {
          if (value instanceof File && value.size > 0) {
            imageFile = value;
          }
          continue;
        }
        if (typeof value === 'string') {
          body[key] = value;
        }
      }

      return { body, imageFile };
    } catch {
      return { body: {}, imageFile: null, parseError: 'Invalid form data payload.' };
    }
  }

  const parsed = await c.req.json<unknown>().catch(() => ({}));
  const body =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};

  return { body, imageFile: null };
}

async function validateAndReadImage(
  file: File
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; error: string }> {
  const imgCheck = validateImageFile(file);
  if (!imgCheck.ok) {
    return imgCheck;
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!validateImageMagicBytes(bytes, file.type)) {
    return {
      ok: false,
      error: 'Invalid image format. Only JPEG, PNG, and WebP are supported.',
    };
  }

  return { ok: true, bytes };
}

/**
 * Uploads a validated image `File` to Supabase Storage using a UUID-based key.
 */
async function uploadItemImage(
  supabaseAdmin: SupabaseClient,
  bucket: string,
  userId: string,
  file: File,
  bytes: Uint8Array
): Promise<{ imageUrl: string } | { error: string }> {
  const ext = getImageExtension(file);
  const fileName = `${userId}/${Date.now()}_${crypto.randomUUID()}${ext}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(bucket)
    .upload(fileName, bytes, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) {
    logError({
      event: 'item_image_upload_failed',
      message: uploadError.message,
    });
    return { error: 'Failed to upload item image.' };
  }

  const { data: publicUrlData } = supabaseAdmin.storage
    .from(bucket)
    .getPublicUrl(fileName);

  return { imageUrl: publicUrlData.publicUrl };
}

/**
 * Retries an items insert/update without optional 003/004 columns when the
 * target Supabase database has not run those migrations yet.
 */
async function runWithOptionalSchemaFallback<T>(
  payload: Record<string, unknown>,
  execute: (
    candidate: Record<string, unknown>
  ) => Promise<{ data: T | null; error: { message?: string } | null }>
): Promise<{ data: T | null; error: { message?: string } | null; schemaError?: string }> {
  const first = await execute(payload);
  const errorMessage = first.error?.message || '';

  if (!first.error || !OPTIONAL_SCHEMA_COLUMN_REGEX.test(errorMessage)) {
    return first;
  }

  if (/facebook_url/i.test(errorMessage) && payload.facebook_url) {
    return {
      data: null,
      error: first.error,
      schemaError:
        'Database schema update required: please run supabase/migrations/004_add_item_facebook_url.sql in Supabase SQL Editor.',
    };
  }

  const retryPayload: Record<string, unknown> = { ...payload };
  if (/facebook_url/i.test(errorMessage) && !payload.facebook_url) {
    delete retryPayload.facebook_url;
  }
  if (
    /has_liability|liability_amount|liability_terms/i.test(errorMessage) &&
    !payload.has_liability
  ) {
    delete retryPayload.has_liability;
    delete retryPayload.liability_amount;
    delete retryPayload.liability_terms;
  }

  return execute(retryPayload);
}

/**
 * Shared handler for `PATCH /api/items/:id` and `PUT /api/items/:id`.
 */
async function handleUpdateItem(c: Context<AppEnv>) {
  const id = c.req.param('id');
  const supabaseAdmin = c.var.supabaseAdmin!;
  const user = c.var.user!;
  const { storageBucket } = getWorkerConfig(c.env, c.req.url);

  const { body, imageFile, parseError } = await parseItemRequestPayload(c);
  if (parseError) {
    return c.json({ error: parseError }, 400);
  }

  let imageBytes: Uint8Array | null = null;
  if (imageFile) {
    const imgCheck = await validateAndReadImage(imageFile);
    if (!imgCheck.ok) {
      return c.json({ error: imgCheck.error }, 400);
    }
    imageBytes = imgCheck.bytes;
  }

  const {
    title,
    description,
    category,
    condition,
    pickup_location,
    max_borrow_days,
    status,
    has_liability,
    liability_amount,
    liability_terms,
    facebook_url,
  } = body;

  try {
    const { data: item, error: findError } = await supabaseAdmin
      .from('items')
      .select('*')
      .eq('id', id)
      .single();

    if (findError || !item) {
      return c.json({ error: 'Item not found.' }, 404);
    }

    if (item.owner_id !== user.id) {
      return c.json({ error: 'Unauthorized. You do not own this listing.' }, 403);
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (title !== undefined) {
      const trimmedTitle = asString(title).trim();
      if (!trimmedTitle) {
        return c.json({ error: 'Item title cannot be empty.' }, 400);
      }
      updates.title = trimmedTitle;
    }
    if (description !== undefined) {
      updates.description = asString(description).trim();
    }
    if (category !== undefined) {
      const trimmedCategory = asString(category).trim();
      if (!trimmedCategory) {
        return c.json({ error: 'Category cannot be empty.' }, 400);
      }
      updates.category = trimmedCategory;
    }
    if (condition !== undefined) {
      updates.condition = asString(condition).trim();
    }
    if (pickup_location !== undefined) {
      updates.pickup_location = asString(pickup_location).trim();
    }
    if (max_borrow_days !== undefined) {
      const parsedDays = parseInt(String(max_borrow_days), 10);
      if (!Number.isFinite(parsedDays) || parsedDays < 1) {
        return c.json({ error: 'Maximum borrow days must be at least 1 day.' }, 400);
      }
      updates.max_borrow_days = parsedDays;
    }
    if (status !== undefined && (status === 'available' || status === 'unavailable')) {
      if (item.status === 'borrowed') {
        return c.json({ error: 'Cannot change status while item is borrowed.' }, 400);
      }
      updates.status = status;
    }

    if (
      has_liability !== undefined ||
      liability_amount !== undefined ||
      liability_terms !== undefined
    ) {
      const liability = parseAndValidateLiability(
        body,
        item as Record<string, unknown>
      );
      if ('error' in liability) {
        return c.json({ error: liability.error }, 400);
      }
      updates.has_liability = liability.has_liability;
      updates.liability_amount = liability.liability_amount;
      updates.liability_terms = liability.liability_terms;
    }

    if (facebook_url !== undefined) {
      const facebookResult = parseAndValidateFacebookUrl(facebook_url);
      if ('error' in facebookResult) {
        return c.json({ error: facebookResult.error }, 400);
      }
      updates.facebook_url = facebookResult.facebook_url;
    }

    if (imageFile && imageBytes) {
      const uploadResult = await uploadItemImage(
        supabaseAdmin,
        storageBucket,
        user.id,
        imageFile,
        imageBytes
      );
      if ('error' in uploadResult) {
        return c.json({ error: uploadResult.error }, 500);
      }
      updates.image_url = uploadResult.imageUrl;
    }

    const result = await runWithOptionalSchemaFallback<Record<string, unknown>>(
      updates,
      async (candidate) =>
        supabaseAdmin
          .from('items')
          .update(candidate)
          .eq('id', id)
          .select()
          .single()
    );

    if (result.schemaError) {
      return c.json({ error: result.schemaError }, 400);
    }

    if (result.error) {
      return c.json({ error: result.error.message || 'Failed to update item.' }, 400);
    }

    return c.json({
      message: 'Item updated successfully.',
      item: normalizeItemRecord(result.data),
    });
  } catch (err) {
    logError({
      event: 'update_item_exception',
      message: err instanceof Error ? err.message : String(err),
    });
    return c.json({ error: 'Failed to update item.' }, 500);
  }
}

/**
 * Creates the `/api/items` router mirroring all 8 Express item endpoints.
 */
export function createItemsRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  /**
   * GET /api/items
   * Browse, search, filter, and paginate items.
   */
  router.get('/', requireSupabase, async (c) => {
    const q = c.req.query('q');
    const category = c.req.query('category');
    const college = c.req.query('college');
    const status = c.req.query('status') ?? 'available';
    const sort = c.req.query('sort') ?? 'newest';
    const page = c.req.query('page') ?? '1';
    const limit = c.req.query('limit') ?? '12';

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
    const offset = (pageNum - 1) * pageSize;

    const supabaseAdmin = c.var.supabaseAdmin!;

    try {
      const hasCollegeFilter = Boolean(college && college !== 'All' && college !== 'all');
      const ownerJoin = hasCollegeFilter
        ? 'owner:profiles!inner(id, full_name, college, campus)'
        : 'owner:profiles(id, full_name, college, campus)';

      let query = supabaseAdmin
        .from('items')
        .select(`*, ${ownerJoin}`, { count: 'exact' });

      if (status && status !== 'all') {
        query = query.eq('status', status);
      }

      if (category && category !== 'All' && category !== 'all') {
        query = query.eq('category', category);
      }

      if (hasCollegeFilter && college) {
        query = query.eq('owner.college', college);
      }

      if (q && q.trim()) {
        const searchTerm = sanitizeSearchTerm(q);
        if (searchTerm) {
          query = query.or(
            `title.ilike.%${searchTerm}%,description.ilike.%${searchTerm}%`
          );
        }
      }

      if (sort === 'oldest') {
        query = query.order('created_at', { ascending: true });
      } else if (sort === 'title_asc') {
        query = query.order('title', { ascending: true });
      } else {
        query = query.order('created_at', { ascending: false });
      }

      query = query.range(offset, offset + pageSize - 1);

      const { data: items, count, error } = await query;

      if (error) {
        logError({ event: 'browse_items_error', message: error.message });
        return c.json({ error: error.message }, 400);
      }

      const total = count || 0;
      return c.json({
        items: (items || []).map(normalizeItemRecord),
        pagination: {
          page: pageNum,
          limit: pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
      });
    } catch (err) {
      logError({
        event: 'browse_items_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to retrieve listings.' }, 500);
    }
  });

  /**
   * GET /api/items/mine
   * Retrieves items listed by the currently authenticated student.
   */
  router.get('/mine', requireSupabase, requireAuth, async (c) => {
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;

    try {
      const { data: items, error } = await supabaseAdmin
        .from('items')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        return c.json({ error: error.message }, 400);
      }

      return c.json({ items: (items || []).map(normalizeItemRecord) });
    } catch (err) {
      logError({
        event: 'mine_items_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to retrieve your listings.' }, 500);
    }
  });

  /**
   * GET /api/items/:id
   * Retrieve details for a single item.
   */
  router.get('/:id', requireSupabase, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;

    try {
      const { data: item, error } = await supabaseAdmin
        .from('items')
        .select('*, owner:profiles(id, full_name, college, campus, contact)')
        .eq('id', id)
        .single();

      if (error || !item) {
        return c.json({ error: 'Item not found.' }, 404);
      }

      return c.json({ item: normalizeItemRecord(item) });
    } catch (err) {
      logError({
        event: 'item_detail_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to retrieve item details.' }, 500);
    }
  });

  /**
   * POST /api/items
   * Create a new item listing.
   */
  router.post(
    '/',
    requireSupabase,
    requireAuth,
    requireActiveVerifiedStudent,
    async (c) => {
      const supabaseAdmin = c.var.supabaseAdmin!;
      const user = c.var.user!;
      const { storageBucket } = getWorkerConfig(c.env, c.req.url);

      const { body, imageFile, parseError } = await parseItemRequestPayload(c);
      if (parseError) {
        return c.json({ error: parseError }, 400);
      }

      let imageBytes: Uint8Array | null = null;
      if (imageFile) {
        const imgCheck = await validateAndReadImage(imageFile);
        if (!imgCheck.ok) {
          return c.json({ error: imgCheck.error }, 400);
        }
        imageBytes = imgCheck.bytes;
      }

      const title = asString(body.title).trim();
      const category = asString(body.category).trim();

      if (!title) {
        return c.json({ error: 'Item title is required.' }, 400);
      }

      if (!category) {
        return c.json({ error: 'Category is required.' }, 400);
      }

      const borrowDays = parseInt(String(body.max_borrow_days ?? ''), 10) || 7;
      if (borrowDays < 1) {
        return c.json({ error: 'Maximum borrow days must be at least 1 day.' }, 400);
      }

      const liability = parseAndValidateLiability(body);
      if ('error' in liability) {
        return c.json({ error: liability.error }, 400);
      }

      const facebookResult = parseAndValidateFacebookUrl(body.facebook_url);
      if ('error' in facebookResult) {
        return c.json({ error: facebookResult.error }, 400);
      }

      try {
        let imageUrl: string | null = null;
        if (imageFile && imageBytes) {
          const uploadResult = await uploadItemImage(
            supabaseAdmin,
            storageBucket,
            user.id,
            imageFile,
            imageBytes
          );
          if ('error' in uploadResult) {
            return c.json({ error: uploadResult.error }, 500);
          }
          imageUrl = uploadResult.imageUrl;
        }

        const insertPayload: Record<string, unknown> = {
          owner_id: user.id,
          title,
          description: asString(body.description).trim(),
          category,
          condition: (asString(body.condition) || 'Good').trim(),
          pickup_location: (asString(body.pickup_location) || 'Alangilan Campus').trim(),
          max_borrow_days: borrowDays,
          has_liability: liability.has_liability,
          liability_amount: liability.liability_amount,
          liability_terms: liability.liability_terms,
          facebook_url: facebookResult.facebook_url,
          image_url: imageUrl,
          status: 'available',
        };

        const result = await runWithOptionalSchemaFallback<Record<string, unknown>>(
          insertPayload,
          async (candidate) =>
            supabaseAdmin.from('items').insert(candidate).select().single()
        );

        if (result.schemaError) {
          return c.json({ error: result.schemaError }, 400);
        }

        if (result.error) {
          return c.json({ error: result.error.message || 'Failed to create listing.' }, 400);
        }

        return c.json(
          {
            message: 'Item listed successfully.',
            item: normalizeItemRecord(result.data),
          },
          201
        );
      } catch (err) {
        logError({
          event: 'create_item_exception',
          message: err instanceof Error ? err.message : String(err),
        });
        return c.json({ error: 'Failed to create listing.' }, 500);
      }
    }
  );

  router.patch('/:id', requireSupabase, requireAuth, handleUpdateItem);
  router.put('/:id', requireSupabase, requireAuth, handleUpdateItem);

  /**
   * PATCH /api/items/:id/availability
   * Toggles an item between available and unavailable.
   */
  router.patch('/:id/availability', requireSupabase, requireAuth, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;

    try {
      const { data: item, error: findError } = await supabaseAdmin
        .from('items')
        .select('*')
        .eq('id', id)
        .single();

      if (findError || !item) {
        return c.json({ error: 'Item not found.' }, 404);
      }

      if (item.owner_id !== user.id) {
        return c.json({ error: 'Unauthorized.' }, 403);
      }

      if (item.status === 'borrowed') {
        return c.json(
          { error: 'Cannot toggle availability while item is currently borrowed.' },
          400
        );
      }

      const nextStatus = item.status === 'available' ? 'unavailable' : 'available';

      const { data: updated, error: updateError } = await supabaseAdmin
        .from('items')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (updateError) {
        return c.json({ error: updateError.message }, 400);
      }

      return c.json({
        message: `Item marked as ${nextStatus}.`,
        item: normalizeItemRecord(updated),
      });
    } catch (err) {
      logError({
        event: 'toggle_availability_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to update item availability.' }, 500);
    }
  });

  /**
   * DELETE /api/items/:id
   * Delete listing (blocked while an approved or borrowing request exists).
   */
  router.delete('/:id', requireSupabase, requireAuth, async (c) => {
    const id = c.req.param('id');
    const supabaseAdmin = c.var.supabaseAdmin!;
    const user = c.var.user!;

    try {
      const { data: item, error: findError } = await supabaseAdmin
        .from('items')
        .select('*')
        .eq('id', id)
        .single();

      if (findError || !item) {
        return c.json({ error: 'Item not found.' }, 404);
      }

      if (item.owner_id !== user.id) {
        return c.json({ error: 'Unauthorized. You do not own this listing.' }, 403);
      }

      const { data: activeRequests } = await supabaseAdmin
        .from('borrow_requests')
        .select('id, status')
        .eq('item_id', id)
        .in('status', ['approved', 'borrowing']);

      if (activeRequests && activeRequests.length > 0) {
        return c.json(
          {
            error:
              'Cannot delete item while an active or approved borrowing request exists.',
          },
          400
        );
      }

      const { error: deleteError } = await supabaseAdmin
        .from('items')
        .delete()
        .eq('id', id);

      if (deleteError) {
        return c.json({ error: deleteError.message }, 400);
      }

      return c.json({ message: 'Listing deleted successfully.' });
    } catch (err) {
      logError({
        event: 'delete_item_exception',
        message: err instanceof Error ? err.message : String(err),
      });
      return c.json({ error: 'Failed to delete listing.' }, 500);
    }
  });

  return router;
}
