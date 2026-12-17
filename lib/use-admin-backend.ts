"use client";

import { useEffect, useRef, useState } from "react";
import { loginWithPassword } from "@/lib/api";
import { useBackendSession } from "@/lib/backend-session";
import { useStore } from "@/lib/store";
import { accountTypeForRole, isAdminAccount } from "@/lib/account";

/**
 * Ensures a Super Admin signed in through the workspace also holds a backend
 * JWT, so every admin API call is authorized with a real token.
 *
 * Registered admin accounts already received a token at sign-in. Demo
 * personas have none, so their workspace id is exchanged once for the
 * matching backend demo identity (USR-06 / USR-07). If the persona has no
 * backend identity, the canonical demo Super Admin is used; the UI reports
 * `failed` when even that is unavailable (for example the API is offline).
 */
export function useAdminBackend() {
  const { role, ready: backendReady, signIn } = useBackendSession();
  const { currentUser, effectiveRole } = useStore();
  const isAdminUi = isAdminAccount(accountTypeForRole(effectiveRole));
  const attempted = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!backendReady || role === "admin" || !isAdminUi || attempted.current) return;
    attempted.current = true;
    void (async () => {
      try {
        const demoId = currentUser?.id?.startsWith("USR-") ? currentUser.id : "USR-06";
        let session = await loginWithPassword(demoId, "");
        if (!session && demoId !== "USR-06") {
          session = await loginWithPassword("USR-06", "");
        }
        if (session) signIn(session);
        else setFailed(true);
      } catch {
        setFailed(true);
      }
    })();
  }, [backendReady, role, isAdminUi, currentUser, signIn]);

  return {
    isAdminUi,
    /** True once a backend admin JWT is in place. */
    adminSession: role === "admin",
    /** True while the demo identity is being exchanged for a token. */
    connecting: isAdminUi && role !== "admin" && !failed,
    failed,
    backendReady,
  };
}
