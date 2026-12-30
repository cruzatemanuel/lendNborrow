import { api } from './client';
import type {
  DeleteItemResponse,
  ItemDetailResponse,
  ItemMutationResponse,
  ItemsListResponse,
  ItemsQueryParams,
  MyItemsResponse,
} from '../types/item';

export async function getItems(params: ItemsQueryParams = {}): Promise<ItemsListResponse> {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.category && params.category !== 'All') query.set('category', params.category);
  if (params.college && params.college !== 'All' && params.college !== 'all') {
    query.set('college', params.college);
  }
  if (params.status) query.set('status', params.status);
  if (params.sort) query.set('sort', params.sort);
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.limit !== undefined) query.set('limit', String(params.limit));

  const qs = query.toString();
  return api.get<ItemsListResponse>(`/items${qs ? `?${qs}` : ''}`);
}

export async function getItem(id: string): Promise<ItemDetailResponse> {
  return api.get<ItemDetailResponse>(`/items/${id}`);
}

export async function getMyItems(): Promise<MyItemsResponse> {
  return api.get<MyItemsResponse>('/items/mine');
}

export async function createItem(formData: FormData): Promise<ItemMutationResponse> {
  return api.post<ItemMutationResponse>('/items', formData);
}

export async function updateItem(id: string, formData: FormData): Promise<ItemMutationResponse> {
  return api.patch<ItemMutationResponse>(`/items/${id}`, formData);
}

export async function deleteItem(id: string): Promise<DeleteItemResponse> {
  return api.delete<DeleteItemResponse>(`/items/${id}`);
}

export async function toggleAvailability(id: string): Promise<ItemMutationResponse> {
  return api.patch<ItemMutationResponse>(`/items/${id}/availability`, {});
}

export const itemsApi = {
  getItems,
  getItem,
  getMyItems,
  createItem,
  updateItem,
  deleteItem,
  toggleAvailability,
};
