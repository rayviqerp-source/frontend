"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { accountTypeForRole } from "@/lib/account";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { EngineerHome } from "@/components/dashboard/engineer-home";
import { OemOverview, VendorOverview } from "@/components/dashboard/role-overviews";
import { AdminOpsOverview } from "@/components/dashboard/admin-ops-overview";

/**
 * The dashboard is a thin dispatcher: each account type gets its own, focused
 * overview instead of one generic page with duplicated sections. Customer
 * users land in the separate /client application, never here.
 */
export default function DashboardPage() {
  const { currentUser, effectiveRole } = useStore();
  const account = accountTypeForRole(effectiveRole);

  if (account === "customer") return null;

  if (account === "engineer") {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title={`Good day, ${currentUser?.name.split(" ")[0] ?? "there"}`}
          description="Your offers, visits and service quality at a glance."
          actions={
            <Link href="/engineer/requests">
              <Button>
                <Sparkles className="h-4 w-4" aria-hidden /> Find requests
              </Button>
            </Link>
          }
        />
        <EngineerHome />
      </div>
    );
  }

  if (account === "oem") {
    return (
      <div className="mx-auto max-w-7xl">
        {effectiveRole === "partner_manager" ? <VendorOverview /> : <OemOverview />}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <AdminOpsOverview />
    </div>
  );
}
