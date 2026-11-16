import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

const mocks = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  getSession: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: mocks },
}));

vi.mock('@/integrations/lovable/index', () => ({
  lovable: { auth: { signInWithOAuth: mocks.signInWithOAuth } },
}));

function Harness() {
  const { user, error, googleSigningIn, loginWithGoogle } = useAuth();
  return (
    <div>
      <button onClick={loginWithGoogle}>Google</button>
      <span>{googleSigningIn ? 'pending' : 'idle'}</span>
      <span>{user?.email ?? 'signed out'}</span>
      <span>{error ?? 'no error'}</span>
    </div>
  );
}

async function renderAuth() {
  render(<AuthProvider><Harness /></AuthProvider>);
  await waitFor(() => expect(mocks.getSession).toHaveBeenCalledTimes(1));
  mocks.getSession.mockClear();
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
  mocks.signOut.mockResolvedValue({ error: null });
});

describe('Google authentication session flow', () => {
  it('allows only one popup attempt and shows a callback-state failure', async () => {
    let resolveOAuth!: (value: { error: Error }) => void;
    mocks.signInWithOAuth.mockReturnValue(new Promise((resolve) => { resolveOAuth = resolve; }));
    await renderAuth();

    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    expect(mocks.signInWithOAuth).toHaveBeenCalledTimes(1);
    expect(screen.getByText('pending')).toBeTruthy();

    resolveOAuth({ error: new Error('State is invalid') });
    await waitFor(() => expect(screen.getByText(/Close any other Google sign-in windows/)).toBeTruthy());
    expect(screen.getByText('idle')).toBeTruthy();
    expect(mocks.getSession).not.toHaveBeenCalled();
  });

  it('uses the current public origin and confirms the saved authenticated session', async () => {
    const authUser = { id: 'existing-user-id', email: 'owner@example.com', user_metadata: { full_name: 'Owner' } };
    mocks.signInWithOAuth.mockResolvedValue({ tokens: { access_token: 'token', refresh_token: 'refresh' }, error: null });
    mocks.getSession.mockResolvedValue({ data: { session: { user: authUser } }, error: null });
    mocks.getUser.mockResolvedValue({ data: { user: authUser }, error: null });
    await renderAuth();

    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    await waitFor(() => expect(screen.getByText('owner@example.com')).toBeTruthy());
    expect(mocks.signInWithOAuth).toHaveBeenCalledWith('google', { redirect_uri: window.location.origin });
    expect(mocks.getUser).toHaveBeenCalledTimes(1);
    expect(screen.getByText('no error')).toBeTruthy();
  });

  it('catches a rejected popup promise and restores the idle state', async () => {
    mocks.signInWithOAuth.mockRejectedValue(new Error('Failed to fetch'));
    await renderAuth();

    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    await waitFor(() => expect(screen.getByText(/Check your internet connection/)).toBeTruthy());
    expect(screen.getByText('idle')).toBeTruthy();
    expect(screen.getByText('signed out')).toBeTruthy();
  });

  it('does not require a popup session after a full-page mobile redirect', async () => {
    mocks.signInWithOAuth.mockResolvedValue({ redirected: true, error: null });
    await renderAuth();

    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    await waitFor(() => expect(screen.getByText('idle')).toBeTruthy());
    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(screen.getByText('no error')).toBeTruthy();
  });

  it('shows an error when tokens did not produce a saved session', async () => {
    mocks.signInWithOAuth.mockResolvedValue({ tokens: { access_token: 'token', refresh_token: 'refresh' }, error: null });
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    await renderAuth();

    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    await waitFor(() => expect(screen.getByText(/Allow site storage/)).toBeTruthy());
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(mocks.getUser).not.toHaveBeenCalled();
  });
});
