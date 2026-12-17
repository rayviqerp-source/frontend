"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ApiError,
  clearWorkspaceSession,
  decodeToken,
  getAccessToken,
  getRefreshToken,
  refreshAccessToken,
  saveWorkspaceSession,
  type JwtClaims,
  type WorkspaceSession,
} from "@/lib/api";
import { useIsomorphicLayoutEffect } from "@/lib/use-isomorphic-layout-effect";

type BackendRole = JwtClaims["role"] | null;

interface BackendSessionValue {
  claims: JwtClaims | null;
  role: BackendRole;
  oemCompanyId: string | null;
  subject: string | null;
  ready: boolean;
  authenticated: boolean;
  signIn: (session: WorkspaceSession) => void;
  signOut: () => void;
  /** Run an API call, transparently retrying once after refreshing the token. */
  withAuth: <T>(call: () => Promise<T>) => Promise<T>;
}

const BackendSessionContext = createContext<BackendSessionValue | null>(null);

export function BackendSessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [claims, setClaims] = useState<JwtClaims | null>(null);
  const [ready, setReady] = useState(false);

  const sync = useCallback(() => {
    const token = getAccessToken();
    setClaims(token ? decodeToken(token) : null);
  }, []);

  useIsomorphicLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration of the JWT session from localStorage
    sync();
    setReady(true);
  }, [sync]);

  const signIn = useCallback(
    (session: WorkspaceSession) => {
      saveWorkspaceSession(session);
      setClaims(decodeToken(session.token));
    },
    [],
  );

  const signOut = useCallback(() => {
    clearWorkspaceSession();
    setClaims(null);
    router.push("/login");
  }, [router]);

  const withAuth = useCallback(
    async <T,>(call: () => Promise<T>): Promise<T> => {
      try {
        return await call();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          const renewed = await refreshAccessToken();
          if (renewed) {
            sync();
            return call();
          }
          clearWorkspaceSession();
          setClaims(null);
          router.push("/login");
        }
        throw error;
      }
    },
    [router, sync],
  );

  const value = useMemo<BackendSessionValue>(
    () => ({
      claims,
      role: claims?.role ?? null,
      oemCompanyId: claims?.oemCompanyId ?? null,
      subject: claims?.sub ?? null,
      ready,
      authenticated: Boolean(claims && getAccessToken() && getRefreshToken()),
      signIn,
      signOut,
      withAuth,
    }),
    [claims, ready, signIn, signOut, withAuth],
  );

  return <BackendSessionContext.Provider value={value}>{children}</BackendSessionContext.Provider>;
}

export function useBackendSession(): BackendSessionValue {
  const ctx = useContext(BackendSessionContext);
  if (!ctx) throw new Error("useBackendSession must be used inside BackendSessionProvider");
  return ctx;
}
