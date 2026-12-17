"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { accountTypeForRole, isAdminAccount } from "@/lib/account";
import { LoadingScreen } from "@/components/ui/states";

/**
 * Hard frontend boundary for the Super Admin panel. Backend admin APIs remain
 * protected independently by JWT role guards; this layout simply ensures a
 * partner/engineer account can never render admin screens or navigation.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { ready, currentUser, effectiveRole, toast } = useStore();
  const allowed = currentUser ? isAdminAccount(accountTypeForRole(effectiveRole)) : false;

  useEffect(() => {
    if (ready && currentUser && !allowed) {
      toast("Super Admin access required", {
        description: "Use the dedicated Super Admin sign-in page.",
        tone: "error",
      });
      router.replace("/dashboard");
    }
    if (ready && !currentUser) router.replace("/admin-login");
  }, [ready, currentUser, allowed, router, toast]);

  if (!ready || !currentUser || !allowed) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingScreen label="Checking Super Admin access…" />
      </div>
    );
  }

  return <>{children}</>;
}
