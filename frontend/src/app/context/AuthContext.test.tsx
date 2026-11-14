import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import { AUTH_REQUIRED_EVENT } from '../lib/workerClient';

const A = '00000000-0000-4000-8000-00000000000a';
type AuthValue = ReturnType<typeof useAuth>;
let current: AuthValue;

function Probe() {
  current = useAuth();
  return null;
}

function sessionResponse(user: unknown) {
  return new Response(JSON.stringify(user ? { user, expires: '2026-11-21T00:00:00.000Z' } : null), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Worker AuthContext', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('restores the original UUID from the Worker session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sessionResponse({ id: A })));
    render(<AuthProvider><Probe /></AuthProvider>);

    await waitFor(() => expect(current.user?.uid).toBe(A));
    expect(current.loading).toBe(false);
    expect(current.user?.email).toBeNull();

    act(() => window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT)));
    expect(current.user).toBeNull();
  });

  it('rejects a malformed identity instead of accepting an email-mapped account', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sessionResponse({ id: 'not-a-uuid', email: 'same@example.test' })));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(current.loading).toBe(false));
    expect(current.user).toBeNull();
  });

  it('ignores a slow session response after authentication is revoked', async () => {
    let resolveSession!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { resolveSession = resolve; })));
    render(<AuthProvider><Probe /></AuthProvider>);
    act(() => window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT)));
    resolveSession(sessionResponse({ id: A }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(current.user).toBeNull();
    expect(current.loading).toBe(false);
  });

  it('keeps email controls explicit without sending passwords to an unsupported endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sessionResponse(null));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(current.loading).toBe(false));
    const callsAfterSession = fetchMock.mock.calls.length;

    await act(async () => {
      await expect(current.loginWithEmail('owner@example.test', 'synthetic-password')).rejects.toThrow('Please use Google');
    });
    expect(current.error).toContain('Please use Google');
    expect(fetchMock).toHaveBeenCalledTimes(callsAfterSession);
  });
});
