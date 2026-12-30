import { api } from './client';
import type {
  CreateRequestPayload,
  RequestActionResponse,
  RequestDetailResponse,
  RequestsListResponse,
} from '../types/request';

export async function createRequest(requestData: CreateRequestPayload): Promise<RequestActionResponse> {
  return api.post<RequestActionResponse>('/requests', requestData);
}

export async function getIncomingRequests(): Promise<RequestsListResponse> {
  return api.get<RequestsListResponse>('/requests/incoming');
}

export async function getMyRequests(): Promise<RequestsListResponse> {
  return api.get<RequestsListResponse>('/requests/mine');
}

export async function getRequest(id: string): Promise<RequestDetailResponse> {
  return api.get<RequestDetailResponse>(`/requests/${id}`);
}

export async function approveRequest(id: string): Promise<RequestActionResponse> {
  return api.post<RequestActionResponse>(`/requests/${id}/approve`, {});
}

export async function rejectRequest(id: string, reason: string): Promise<RequestActionResponse> {
  return api.post<RequestActionResponse>(`/requests/${id}/reject`, { reason });
}

export async function cancelRequest(id: string): Promise<RequestActionResponse> {
  return api.post<RequestActionResponse>(`/requests/${id}/cancel`, {});
}

export async function confirmPickup(id: string): Promise<RequestActionResponse> {
  return api.post<RequestActionResponse>(`/requests/${id}/pickup`, {});
}

export async function submitReturn(id: string, conditionNote = ''): Promise<RequestActionResponse> {
  return api.post<RequestActionResponse>(`/requests/${id}/return`, { condition_note: conditionNote });
}

export async function confirmReturn(id: string, condition = 'Good'): Promise<RequestActionResponse> {
  return api.post<RequestActionResponse>(`/requests/${id}/confirm-return`, { condition });
}

export const requestsApi = {
  createRequest,
  getIncomingRequests,
  getMyRequests,
  getRequest,
  approveRequest,
  rejectRequest,
  cancelRequest,
  confirmPickup,
  submitReturn,
  confirmReturn,
};
