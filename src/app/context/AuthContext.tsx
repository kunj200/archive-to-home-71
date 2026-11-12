import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable/index';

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

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const toAppUser = (u: any): AppUser | null =>
  u
    ? {
        uid: u.id,
        email: u.email ?? null,
        displayName: u.user_metadata?.full_name ?? u.user_metadata?.name ?? null,
        photoURL: u.user_metadata?.avatar_url ?? null,
      }
    : null;

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser((prev) => {
        const next = toAppUser(session?.user);
        return prev?.uid === next?.uid ? prev : next;
      });
      setLoading(false);
    });
    supabase.auth.getSession().then(({ data }) => {
      setUser(toAppUser(data.session?.user));
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loginWithEmail = async (email: string, pass: string) => {
    setError(null); setInfo(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
    if (err) {
      const m = err.message.toLowerCase();
      if (m.includes('invalid login')) setError('Incorrect email or password / गलत ईमेल या पासवर्ड');
      else if (m.includes('not confirmed')) setError('Please confirm your email first (check your inbox) / कृपया पहले अपना ईमेल सत्यापित करें');
      else setError(err.message);
      throw err;
    }
  };

  const registerWithEmail = async (email: string, pass: string) => {
    setError(null); setInfo(null);
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password: pass,
      options: { emailRedirectTo: window.location.origin },
    });
    if (err) {
      const m = err.message.toLowerCase();
      if (m.includes('already')) setError('Email already registered. Please login. / यह ईमेल पहले से दर्ज है, कृपया लॉगिन करें');
      else if (m.includes('password')) setError('Password should be at least 6 characters / पासवर्ड कम से कम 6 अक्षरों का होना चाहिए');
      else setError(err.message);
      throw err;
    }
    if (!data.session) {
      setInfo('Check your email to confirm your account, then log in. / अपना ईमेल जांचें और खाते की पुष्टि करें');
      setError('Check your email to confirm your account, then log in. / अपना ईमेल जांचें और खाते की पुष्टि करें');
    }
  };

  const loginWithGoogle = async () => {
    setError(null); setInfo(null);
    const result = await lovable.auth.signInWithOAuth('google', { redirect_uri: window.location.origin });
    if (result.error) {
      setError(result.error instanceof Error ? result.error.message : 'Google sign in failed');
      throw result.error;
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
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
