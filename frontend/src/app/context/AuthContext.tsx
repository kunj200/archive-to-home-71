import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { apiJson, AUTH_REQUIRED_EVENT, csrfToken, responseError, workerFetch } from '../lib/workerClient';

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  error: string | null;
  info: string | null;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (email: string, pass: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

interface WorkerSession {
  expires?: string;
  user?: {
    id?: unknown;
    email?: unknown;
    name?: unknown;
    image?: unknown;
  };
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const AUTH_SYNC_KEY = 'karni-sweetbox-auth-refresh';
const EMAIL_UNAVAILABLE = 'Email/password sign-in is not enabled in this Worker phase. Please use Google. / इस चरण में ईमेल/पासवर्ड उपलब्ध नहीं है। कृपया Google का उपयोग करें।';

function toAppUser(session: WorkerSession | null): AppUser | null {
  const value = session?.user;
  if (!value || typeof value.id !== 'string' || !UUID.test(value.id)) return null;
  return {
    uid: value.id,
    email: typeof value.email === 'string' ? value.email : null,
    displayName: typeof value.name === 'string' ? value.name : null,
    photoURL: typeof value.image === 'string' ? value.image : null,
  };
}

async function readSession(): Promise<AppUser | null> {
  const response = await workerFetch('/api/auth/session', {}, false);
  if (response.status === 401) return null;
  if (!response.ok) throw await responseError(response);
  const session = await response.json() as WorkerSession | null;
  return toAppUser(session);
}

function formBody(values: Record<string, string>): string {
  return new URLSearchParams(values).toString();
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const sessionGeneration = useRef(0);

  const refreshSession = async (silent = false) => {
    const generation = sessionGeneration.current;
    try {
      const next = await readSession();
      if (generation !== sessionGeneration.current) return;
      setUser((previous) => previous?.uid === next?.uid ? previous : next);
      if (!silent) setError(null);
    } catch (cause) {
      if (generation === sessionGeneration.current && !silent) {
        setError(cause instanceof Error ? cause.message : 'Unable to read the sign-in session');
      }
    } finally {
      if (generation === sessionGeneration.current) setLoading(false);
    }
  };

  useEffect(() => {
    void refreshSession();
    const authRequired = () => {
      sessionGeneration.current += 1;
      setUser(null);
      setLoading(false);
    };
    const focus = () => void refreshSession(true);
    const storage = (event: StorageEvent) => {
      if (event.key === AUTH_SYNC_KEY) void refreshSession(true);
    };
    window.addEventListener(AUTH_REQUIRED_EVENT, authRequired);
    window.addEventListener('focus', focus);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener(AUTH_REQUIRED_EVENT, authRequired);
      window.removeEventListener('focus', focus);
      window.removeEventListener('storage', storage);
    };
  }, []);

  const loginWithEmail = async (_email: string, _pass: string) => {
    setInfo(null);
    setError(EMAIL_UNAVAILABLE);
    throw new Error(EMAIL_UNAVAILABLE);
  };

  const registerWithEmail = async (_email: string, _pass: string) => {
    setInfo(null);
    setError(EMAIL_UNAVAILABLE);
    throw new Error(EMAIL_UNAVAILABLE);
  };

  const loginWithGoogle = async () => {
    setError(null);
    setInfo(null);
    try {
      const token = await csrfToken();
      const response = await workerFetch('/api/auth/signin/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-Auth-Return-Redirect': '1',
        },
        body: formBody({
          csrfToken: token,
          callbackUrl: `${window.location.origin}/`,
          json: 'true',
        }),
      }, false);
      if (!response.ok) throw await responseError(response);
      const body = await response.json() as { url?: unknown };
      if (typeof body.url !== 'string') throw new Error('Google sign-in did not return a redirect URL');
      const target = new URL(body.url, window.location.origin);
      const isGoogle = target.protocol === 'https:' && target.hostname === 'accounts.google.com';
      const isSameOrigin = target.origin === window.location.origin;
      if (!isGoogle && !isSameOrigin) throw new Error('Google sign-in returned an untrusted redirect');
      window.location.assign(target.toString());
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Google sign in failed';
      setError(message);
      throw cause;
    }
  };

  const logout = async () => {
    setError(null);
    setInfo(null);
    try {
      const token = await csrfToken();
      const response = await workerFetch('/api/auth/signout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-Auth-Return-Redirect': '1',
        },
        body: formBody({
          csrfToken: token,
          callbackUrl: `${window.location.origin}/`,
          json: 'true',
        }),
      }, false);
      if (!response.ok) throw await responseError(response);
      sessionGeneration.current += 1;
      setUser(null);
      localStorage.setItem(AUTH_SYNC_KEY, String(Date.now()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Logout failed');
    }
  };

  const clearError = () => { setError(null); setInfo(null); };

  return (
    <AuthContext.Provider value={{ user, loading, error, info, loginWithEmail, registerWithEmail, loginWithGoogle, logout, clearError }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
