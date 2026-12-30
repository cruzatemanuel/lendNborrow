export type VerificationStatus = 'pending' | 'active' | 'suspended';

export type AlangilanCollege = 'CICS' | 'COE' | 'CET' | 'CAFAD';

export interface StudentProfile {
  id: string;
  email: string;
  full_name: string;
  student_number: string;
  college: string;
  campus: string;
  contact: string;
  verification_status: VerificationStatus;
  avatar_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AuthConfigResponse {
  googleAuthEnabled: boolean;
  allowedEmailDomain: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  full_name?: string;
  student_number?: string;
  college?: string;
  campus?: string;
  contact?: string;
}

export interface RegisterResponse {
  message: string;
  email: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthUserResponse {
  message?: string;
  user: StudentProfile;
}

export interface MeResponse {
  user: StudentProfile;
}

export interface ProfileUpdatePayload {
  full_name?: string;
  student_number?: string;
  college?: string;
  campus?: string;
  contact?: string;
  avatar_url?: string | null;
}

export interface GoogleStartResponse {
  url: string;
}

export interface GoogleSessionPayload {
  access_token: string;
}
