"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  clearSession,
  getStoredUser,
  getToken,
  storeSession,
  type SessionUser,
} from "./api";

interface AuthContextValue {
  user: SessionUser | null;
  ready: boolean;
  signIn: (token: string, user: SessionUser) => void;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const token = getToken();
    const stored = getStoredUser();
    if (token && stored) setUser(stored);
    setReady(true);
  }, []);

  const signOut = useCallback(() => {
    clearSession();
    setUser(null);
    router.replace("/login");
  }, [router]);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      if (pathname !== "/login" && pathname !== "/signup") {
        router.replace("/login?reason=expired");
      }
    };
    window.addEventListener("jobpilot:unauthorized", onUnauthorized);
    return () => window.removeEventListener("jobpilot:unauthorized", onUnauthorized);
  }, [pathname, router]);

  const signIn = useCallback((token: string, nextUser: SessionUser) => {
    storeSession(token, nextUser);
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({ user, ready, signIn, signOut }),
    [user, ready, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

export function useRequireAuth() {
  const auth = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (auth.ready && !auth.user) router.replace("/login");
  }, [auth.ready, auth.user, router]);
  return auth;
}
