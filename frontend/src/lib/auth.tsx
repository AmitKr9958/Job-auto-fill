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
import { setCompanionToken } from "./extension-bridge";

function isTokenExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64)) as { exp?: number };
    if (typeof payload.exp !== "number") return false;
    return payload.exp * 1000 <= Date.now() + 5_000;
  } catch {
    return false;
  }
}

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
    if (token && stored) {
      if (isTokenExpired(token)) {
        clearSession();
      } else {
        setUser(stored);
      }
    }
    setReady(true);
  }, []);

  const signOut = useCallback(() => {
    clearSession();
    setCompanionToken("");
    setUser(null);
    router.replace("/login");
  }, [router]);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      if (pathname !== "/login" && pathname !== "/signup") {
        const next = encodeURIComponent(`${pathname}${window.location.search}`);
        const hadToken =
          typeof window !== "undefined" &&
          !!window.sessionStorage.getItem("jobpilot_access_token");
        router.replace(
          hadToken
            ? `/login?reason=expired&next=${next}`
            : `/login?next=${next}`,
        );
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
  const pathname = usePathname();
  useEffect(() => {
    if (auth.ready && !auth.user) {
      const next = pathname && pathname.startsWith("/") ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${next}`);
    }
  }, [auth.ready, auth.user, pathname, router]);
  return auth;
}
