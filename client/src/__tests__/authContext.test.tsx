import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthProvider, useAuth } from '../context/AuthContext';
import type { StudentProfile } from '../types/auth';

const mockUser: StudentProfile = {
  id: 'student-1',
  email: '21-12345@g.batstate-u.edu.ph',
  full_name: 'Juan Dela Cruz',
  student_number: '21-12345',
  college: 'CICS',
  campus: 'Alangilan',
  contact: '09171234567',
  verification_status: 'active',
};

function makeJsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function AuthConsumer() {
  const { user, loading, login, logout, refreshUser } = useAuth();
  return (
    <div>
      <span data-testid="loading">{loading ? 'loading' : 'ready'}</span>
      <span data-testid="user-email">{user?.email ?? 'none'}</span>
      <button
        type="button"
        onClick={() => void login({ email: mockUser.email, password: 'pw' })}
      >
        Login
      </button>
      <button type="button" onClick={() => void logout()}>
        Logout
      </button>
      <button type="button" onClick={() => void refreshUser()}>
        Refresh
      </button>
    </div>
  );
}

describe('AuthContext', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads current user via /api/auth/me on mount and handles unauthenticated 401 cleanly', async () => {
    fetchMock.mockResolvedValueOnce(makeJsonResponse({ error: 'Unauthorized' }, 401));

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('ready');
    });
    expect(screen.getByTestId('user-email')).toHaveTextContent('none');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' })
    );
  });

  it('updates user on login, refreshUser, and clears user on logout', async () => {
    fetchMock
      .mockResolvedValueOnce(makeJsonResponse({ error: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(makeJsonResponse({ message: 'Signed in', user: mockUser }, 200))
      .mockResolvedValueOnce(makeJsonResponse({ user: mockUser }, 200))
      .mockResolvedValueOnce(makeJsonResponse({ message: 'Signed out' }, 200));

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('ready');
    });

    await act(async () => {
      screen.getByText('Login').click();
    });
    await waitFor(() => {
      expect(screen.getByTestId('user-email')).toHaveTextContent(mockUser.email);
    });

    await act(async () => {
      screen.getByText('Refresh').click();
    });
    expect(screen.getByTestId('user-email')).toHaveTextContent(mockUser.email);

    await act(async () => {
      screen.getByText('Logout').click();
    });
    await waitFor(() => {
      expect(screen.getByTestId('user-email')).toHaveTextContent('none');
    });
  });
});
