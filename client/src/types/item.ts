export type ItemStatus = 'available' | 'borrowed' | 'unavailable' | 'lost';

export interface ItemOwnerSummary {
  id: string;
  full_name: string;
  college: string;
  campus: string;
  contact?: string;
}

export interface Item {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  category: string;
  condition: string;
  pickup_location: string;
  max_borrow_days: number;
  has_liability: boolean;
  liability_amount: number | null;
  liability_terms: string | null;
  facebook_url: string | null;
  image_url: string | null;
  status: ItemStatus;
  created_at: string;
  updated_at: string;
  owner?: ItemOwnerSummary;
}

export interface ItemsQueryParams {
  q?: string;
  category?: string;
  college?: string;
  status?: ItemStatus | 'all' | string;
  sort?: 'newest' | 'oldest' | 'title_asc' | string;
  page?: number;
  limit?: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ItemsListResponse {
  items: Item[];
  pagination: PaginationMeta;
}

export interface MyItemsResponse {
  items: Item[];
}

export interface ItemDetailResponse {
  item: Item;
}

export interface ItemMutationResponse {
  message: string;
  item: Item;
}

export interface DeleteItemResponse {
  message: string;
}
