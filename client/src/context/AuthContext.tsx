import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { authApi } from '../api/auth';
import type {
  AuthUserResponse,
  LoginPayload,
  ProfileUpdatePayload,
  StudentProfile,
} from '../types/auth';

export interface AuthContextValue {
  user: StudentProfile | null;
  loading: boolean;
  refreshUser: () => Promise<StudentProfile | null>;
  login: (credentials: LoginPayload) => Promise<AuthUserResponse>;
  logout: () => Promise<void>;
  updateProfile: (profileData: ProfileUpdatePayload) => Promise<AuthUserResponse>;
  completeGoogleSession: (accessToken: string) => Promise<AuthUserResponse>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    async function loadInitialUser() {
      try {
        const fetchedUser = await authApi.getMe(true);
        if (active) {
          setUser(fetchedUser);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadInitialUser();

    return () => {
      active = false;
    };
  }, []);

  const refreshUser = useCallback(async (): Promise<StudentProfile | null> => {
    const fetchedUser = await authApi.getMe(true);
    setUser(fetchedUser);
    return fetchedUser;
  }, []);

  const login = useCallback(async (credentials: LoginPayload): Promise<AuthUserResponse> => {
    const result = await authApi.login(credentials);
    setUser(result.user);
    return result;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const updateProfile = useCallback(
    async (profileData: ProfileUpdatePayload): Promise<AuthUserResponse> => {
      const result = await authApi.updateProfile(profileData);
      setUser(result.user);
      return result;
    },
    []
  );

  const completeGoogleSession = useCallback(
    async (accessToken: string): Promise<AuthUserResponse> => {
      const result = await authApi.sendGoogleSession(accessToken);
      setUser(result.user);
      return result;
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      refreshUser,
      login,
      logout,
      updateProfile,
      completeGoogleSession,
    }),
    [user, loading, refreshUser, login, logout, updateProfile, completeGoogleSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
