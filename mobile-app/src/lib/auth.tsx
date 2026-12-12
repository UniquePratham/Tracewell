import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api, clearSession, loadStoredSession, setUnauthorizedHandler } from "./api";
import { hasPermission, type Permission } from "./rbac";

export interface SessionUser {
  userId: string;
  email: string;
  name: string;
  role: string;
  organisationId: string;
  organisationCode: string;
  organisationName: string;
}

interface AuthContextValue {
  user: SessionUser | null;
  /** False until the stored session has been checked once. */
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Whether the signed-in role holds a permission (mirrors the web RBAC). */
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const d = await api<{ user: SessionUser }>("/api/auth/me");
      setUser(d.user);
    } catch {
      setUser(null);
    }
  }, []);

  // An expired or revoked session drops the operator back to sign in.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void clearSession();
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const had = await loadStoredSession();
      if (had && !cancelled) await refresh();
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const d = await api<{ user: SessionUser }>("/api/auth/login", {
      method: "POST",
      body: { email, password },
      anonymous: true,
    });
    setUser(d.user);
  }, []);

  const signOut = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    await clearSession();
    setUser(null);
  }, []);

  const can = useCallback(
    (permission: Permission) => hasPermission(user?.role, permission),
    [user?.role]
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, ready, signIn, signOut, refresh, can }),
    [user, ready, signIn, signOut, refresh, can]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
