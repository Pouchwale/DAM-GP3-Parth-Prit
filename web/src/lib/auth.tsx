import { can, type Action, type LoginRequest, type User } from '@dam/shared';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { session } from './session';

interface AuthValue {
  user: User | null;
  login: (body: LoginRequest) => Promise<User>;
  logout: () => Promise<void>;
  can: (action: Action) => boolean;
}

const AuthContext = createContext<AuthValue | null>(null);

function deviceName(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : 'Browser';
  const os = /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iOS' : 'web';
  return `${browser} on ${os}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => session.get()?.user ?? null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const off = session.subscribe((s) => {
      setUser(s?.user ?? null);
      if (!s) queryClient.clear();
    });
    return () => {
      off();
    };
  }, [queryClient]);

  // Refresh name and role once per load; a revoked session gets a 401 here and signs out.
  useEffect(() => {
    if (!session.get()) return;
    api.auth
      .me()
      .then((me) => {
        const s = session.get();
        if (s) session.set({ ...s, user: me });
      })
      .catch(() => {
        /* 401 already cleared the session; other errors keep the cached user (server busy). */
      });
  }, []);

  const login = useCallback(async (body: LoginRequest) => {
    const res = await api.auth.login({ ...body, device: deviceName() });
    session.set(res);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      // Sign out locally even when the server cannot be reached.
    }
    session.set(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ user, login, logout, can: (action) => can(user?.role, action) }),
    [user, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
