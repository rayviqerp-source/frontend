"use client";

import { useCallback, useState } from "react";
import { ApiError } from "@/lib/api";
import { useBackendSession } from "@/lib/backend-session";

/**
 * Runs backend calls with auth refresh and exposes standard loading/error
 * state for dashboards.
 */
export function useBackendQuery() {
  const { withAuth } = useBackendSession();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(call: () => Promise<T>): Promise<T | null> => {
      setLoading(true);
      setError(null);
      try {
        return await withAuth(call);
      } catch (err) {
        setError(err instanceof ApiError || err instanceof Error ? err.message : "Request failed.");
        return null;
      } finally {
        setLoading(false);
      }
    },
    [withAuth],
  );

  return { run, loading, error, setError };
}
