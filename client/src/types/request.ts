import type { Item } from './item';

export type BorrowRequestStatus =
  | 'pending'
  | 'approved'
  | 'borrowing'
  | 'return_submitted'
  | 'returned'
  | 'rejected'
  | 'cancelled';

export interface RequestPartySummary {
  id?: string;
  full_name: string;
  college?: string;
  campus?: string;
  student_number?: string;
  contact?: string;
}

export interface BorrowRequest {
  id: string;
  item_id: string;
  borrower_id: string;
  owner_id: string;
  status: BorrowRequestStatus;
  start_date: string;
  due_date: string;
  picked_up_at: string | null;
  return_submitted_at: string | null;
  returned_at: string | null;
  return_condition: string | null;
  message: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  item?: Item;
  borrower?: RequestPartySummary;
  owner?: RequestPartySummary;
}

export interface CreateRequestPayload {
  item_id: string;
  start_date: string;
  due_date: string;
  message?: string;
}

export interface RequestsListResponse {
  requests: BorrowRequest[];
}

export interface RequestDetailResponse {
  request: BorrowRequest;
}

export interface RequestActionResponse {
  message: string;
  request?: BorrowRequest;
}
