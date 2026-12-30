import { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { StudentProfile } from '../types/auth';

const completeUser: StudentProfile = {
  id: 'student-1',
  email: '21-12345@g.batstate-u.edu.ph',
  full_name: 'Juan Dela Cruz',
  student_number: '21-12345',
  college: 'CICS',
  campus: 'Alangilan',
  contact: '09171234567',
  verification_status: 'active',
};

const incompleteGoogleUser: StudentProfile = {
  id: 'student-2',
  email: '22-99999@g.batstate-u.edu.ph',
  full_name: 'Maria Santos',
  student_number: '',
  college: '',
  campus: 'Alangilan',
  contact: '',
  verification_status: 'active',
};

function makeJsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location-probe">{`${loc.pathname}${loc.search}${loc.hash}`}</div>;
}

function renderAppAt(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <App />
      <LocationProbe />
    </MemoryRouter>
  );
}

describe('Auth flows, ProtectedRoute, and legacy .html compatibility', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('AuthCallbackPage on /auth-callback.html#access_token=test-tok sends Google session and redirects incomplete user to /profile?first_time=1', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/google/session' && init?.method === 'POST') {
        return Promise.resolve(makeJsonResponse({ user: incompleteGoogleUser }, 200));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/auth-callback.html#access_token=test-tok');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/profile?first_time=1');
    });

    const googleCall = fetchMock.mock.calls.find(([url]) => url === '/api/auth/google/session');
    expect(googleCall).toBeDefined();
    expect(JSON.parse(googleCall![1]!.body as string)).toEqual({ access_token: 'test-tok' });

    expect(
      await screen.findByText(
        /Please enter your student number and college to complete your profile/i
      )
    ).toBeInTheDocument();
  });

  it('AuthCallbackPage on /auth-callback.html#access_token=test-tok navigates complete user to /dashboard', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/google/session' && init?.method === 'POST') {
        return Promise.resolve(makeJsonResponse({ user: completeUser }, 200));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/auth-callback.html#access_token=test-tok');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/dashboard');
    });
  });

  it('AuthCallbackPage shows error alert when hash contains error_description or no token', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ error: 'Unauthorized' }, 401));

    const { unmount } = renderAppAt('/auth-callback.html#error_description=Access%20denied');
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
    expect(screen.getByRole('link', { name: /Back to Sign In/i })).toHaveAttribute('href', '/signin');
    unmount();

    renderAppAt('/auth-callback');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No authorization token found in callback.'
    );
  });

  it('navigating to /signin.html?confirmed=1 renders SignInPage with confirmation banner and optional Google OAuth button', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/config') {
        return Promise.resolve(
          makeJsonResponse({
            googleAuthEnabled: true,
            allowedEmailDomain: 'g.batstate-u.edu.ph',
          })
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/signin.html?confirmed=1');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/signin?confirmed=1');
    });

    expect(
      screen.getByText('Your BatStateU email has been confirmed. You can now sign in.')
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: /Sign in with Google/i })
    ).toBeInTheDocument();
  });

  it('SignInPage submits credentials and redirects to requested route', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/config') {
        return Promise.resolve(
          makeJsonResponse({
            googleAuthEnabled: false,
            allowedEmailDomain: 'g.batstate-u.edu.ph',
          })
        );
      }
      if (url === '/api/auth/login' && init?.method === 'POST') {
        return Promise.resolve(makeJsonResponse({ message: 'Signed in', user: completeUser }, 200));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/signin?redirect=%2Fprofile');

    await user.type(screen.getByLabelText(/BatStateU GSuite Email/i), completeUser.email);
    await user.type(screen.getByLabelText(/Password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/profile');
    });
    expect(screen.getByRole('heading', { name: 'Student Profile' })).toBeInTheDocument();
  });

  it('SignUpPage rejects non-@g.batstate-u.edu.ph emails client-side before calling /api/auth/register', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(makeJsonResponse({ error: 'Unauthorized' }, 401));

    renderAppAt('/signup.html');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/signup');
    });

    await user.type(screen.getByLabelText(/BatStateU GSuite Email/i), 'student@gmail.com');
    await user.type(screen.getByLabelText(/^Password \*/i), 'password123');
    await user.type(screen.getByLabelText(/Confirm Password/i), 'password123');
    await user.type(screen.getByLabelText(/Full Name/i), 'Juan Dela Cruz');
    await user.type(screen.getByLabelText(/Student Number/i), '21-12345');
    await user.selectOptions(screen.getByLabelText(/College/i), 'CICS');
    await user.click(screen.getByRole('button', { name: /Create Account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Registration requires an official BatStateU GSuite email (@g.batstate-u.edu.ph).'
    );
    expect(
      fetchMock.mock.calls.some(([url]) => url === '/api/auth/register')
    ).toBe(false);
  });

  it('SignUpPage registers valid BatStateU student and navigates to CheckEmailPage', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/register' && init?.method === 'POST') {
        return Promise.resolve(
          makeJsonResponse({ message: 'Check email', email: '22-11111@g.batstate-u.edu.ph' }, 201)
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/register');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/signup');
    });

    await user.type(screen.getByLabelText(/BatStateU GSuite Email/i), '22-11111@g.batstate-u.edu.ph');
    await user.type(screen.getByLabelText(/^Password \*/i), 'password123');
    await user.type(screen.getByLabelText(/Confirm Password/i), 'password123');
    await user.type(screen.getByLabelText(/Full Name/i), 'Ana Reyes');
    await user.type(screen.getByLabelText(/Student Number/i), '22-11111');
    await user.selectOptions(screen.getByLabelText(/College/i), 'COE');
    await user.click(screen.getByRole('button', { name: /Create Account/i }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        '/check-email?email=22-11111%40g.batstate-u.edu.ph'
      );
    });
    expect(screen.getByText('22-11111@g.batstate-u.edu.ph')).toBeInTheDocument();
  });

  it('ProtectedRoute redirects unauthenticated users from /profile to /signin?redirect=%2Fprofile', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/config') {
        return Promise.resolve(
          makeJsonResponse({
            googleAuthEnabled: false,
            allowedEmailDomain: 'g.batstate-u.edu.ph',
          })
        );
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/profile');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/signin?redirect=%2Fprofile');
    });
    expect(screen.getByRole('heading', { name: 'Student Sign In' })).toBeInTheDocument();
  });

  it('ProfilePage allows authenticated user to update college and contact and preserves /profile.html?first_time=1', async () => {
    const user = userEvent.setup();
    const updatedUser: StudentProfile = {
      ...completeUser,
      college: 'CET',
      contact: '09998887777',
    };

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ user: completeUser }, 200));
      }
      if (url === '/api/auth/profile' && init?.method === 'PATCH') {
        return Promise.resolve(makeJsonResponse({ user: updatedUser }, 200));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    renderAppAt('/profile.html?first_time=1');

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/profile?first_time=1');
    });

    expect(
      await screen.findByText(
        /Please enter your student number and college to complete your profile/i
      )
    ).toBeInTheDocument();

    const collegeSelect = screen.getByLabelText(/College/i);
    expect(screen.getByRole('option', { name: /CICS/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /COE/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /CET/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /CAFAD/i })).toBeInTheDocument();

    await user.selectOptions(collegeSelect, 'CET');
    const contactInput = screen.getByLabelText(/Contact Number/i);
    await user.clear(contactInput);
    await user.type(contactInput, '09998887777');
    await user.click(screen.getByRole('button', { name: /Save Profile/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) => url === '/api/auth/profile' && init?.method === 'PATCH'
        )
      ).toBe(true);
    });
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
  });

  it('renders NotFoundPage on unknown routes', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ error: 'Unauthorized' }, 401));

    renderAppAt('/does-not-exist');

    expect(
      await screen.findByRole('heading', { name: /404 — Page Not Found/i })
    ).toBeInTheDocument();
  });

  it('AuthCallbackPage under React StrictMode sends POST /api/auth/google/session strictly once and navigates', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return Promise.resolve(makeJsonResponse({ error: 'Unauthorized' }, 401));
      }
      if (url === '/api/auth/google/session' && init?.method === 'POST') {
        return Promise.resolve(makeJsonResponse({ user: completeUser }, 200));
      }
      return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
    });

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/auth-callback.html#access_token=strict-tok']}>
          <App />
          <LocationProbe />
        </MemoryRouter>
      </StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/dashboard');
    });

    const googleCalls = fetchMock.mock.calls.filter(
      ([url, init]) => url === '/api/auth/google/session' && init?.method === 'POST'
    );
    expect(googleCalls).toHaveLength(1);
    expect(JSON.parse(googleCalls[0][1]!.body as string)).toEqual({
      access_token: 'strict-tok',
    });
  });

  it('UnauthorizedBridge clears AuthContext user (switching Sidebar to guest state) and redirects to /signin on protected 401', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/profile');

    try {
      fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/auth/me') {
          return Promise.resolve(makeJsonResponse({ user: completeUser }, 200));
        }
        if (url === '/api/auth/profile' && init?.method === 'PATCH') {
          return Promise.resolve(makeJsonResponse({ error: 'Session expired' }, 401));
        }
        if (url === '/api/auth/config') {
          return Promise.resolve(
            makeJsonResponse({
              googleAuthEnabled: false,
              allowedEmailDomain: 'g.batstate-u.edu.ph',
            })
          );
        }
        return Promise.resolve(makeJsonResponse({ error: `Unexpected ${url}` }, 404));
      });

      renderAppAt('/profile');

      expect(await screen.findByRole('heading', { name: 'Student Profile' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sign Out' })).toBeInTheDocument();
      expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Save Profile/i }));

      await waitFor(() => {
        expect(screen.getByTestId('location-probe')).toHaveTextContent('/signin?redirect=%2Fprofile');
      });

      expect(screen.queryByRole('button', { name: 'Sign Out' })).not.toBeInTheDocument();
      expect(screen.queryByText('Juan Dela Cruz')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/signin');
    } finally {
      window.history.pushState({}, '', '/');
    }
  });
});
