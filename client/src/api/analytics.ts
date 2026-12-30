import { api } from './client';
import type { CommunityAnalyticsResponse, PersonalAnalyticsResponse } from '../types/analytics';

export async function getMyAnalytics(): Promise<PersonalAnalyticsResponse> {
  return api.get<PersonalAnalyticsResponse>('/analytics/me');
}

export async function getCommunityAnalytics(): Promise<CommunityAnalyticsResponse> {
  return api.get<CommunityAnalyticsResponse>('/analytics/community');
}

export const analyticsApi = {
  getMyAnalytics,
  getCommunityAnalytics,
};
