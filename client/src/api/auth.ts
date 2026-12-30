import { api } from './client';
import type {
  AuthConfigResponse,
  AuthUserResponse,
  GoogleStartResponse,
  LoginPayload,
  MeResponse,
  ProfileUpdatePayload,
  RegisterPayload,
  RegisterResponse,
  StudentProfile,
} from '../types/auth';

export async function getAuthConfig(): Promise<AuthConfigResponse> {
  return api.get<AuthConfigResponse>('/auth/config', { skipAuthRedirect: true });
}

export async function register(studentData: RegisterPayload): Promise<RegisterResponse> {
  return api.post<RegisterResponse>('/auth/register', studentData, { skipAuthRedirect: true });
}

export async function login(credentials: LoginPayload): Promise<AuthUserResponse> {
  return api.post<AuthUserResponse>('/auth/login', credentials, { skipAuthRedirect: true });
}

export async function logout(): Promise<{ message: string }> {
  return api.post<{ message: string }>('/auth/logout', {});
}

export async function getMe(skipRedirect = false): Promise<StudentProfile | null> {
  try {
    const data = await api.get<MeResponse>('/auth/me', { skipAuthRedirect: skipRedirect });
    return data.user;
  } catch (err) {
    if (skipRedirect) return null;
    throw err;
  }
}

export async function updateProfile(profileData: ProfileUpdatePayload): Promise<AuthUserResponse> {
  return api.patch<AuthUserResponse>('/auth/profile', profileData);
}

export async function getGoogleAuthUrl(): Promise<string> {
  const data = await api.get<GoogleStartResponse>('/auth/google/start', { skipAuthRedirect: true });
  return data.url;
}

export async function sendGoogleSession(accessToken: string): Promise<AuthUserResponse> {
  return api.post<AuthUserResponse>(
    '/auth/google/session',
    { access_token: accessToken },
    { skipAuthRedirect: true }
  );
}

export const authApi = {
  getAuthConfig,
  register,
  login,
  logout,
  getMe,
  updateProfile,
  getGoogleAuthUrl,
  sendGoogleSession,
};
