"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import { useAdminBackend } from "@/lib/use-admin-backend";
import { useBackendQuery } from "@/lib/use-backend";
import { adminApi, type AdminSummary } from "@/lib/api";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingScreen } from "@/components/ui/states";
import { formatDate, initials } from "@/lib/utils";

const STATUS_TONE: Record<string, Tone> = {
  submitted: "blue",
  under_review: "amber",
  assigned: "violet",
  accepted: "indigo",
  on_the_way: "cyan",
  reached_location: "cyan",
  work_in_progress: "amber",
  in_progress: "amber",
  report_submitted: "violet",
  completed: "green",
  unable_to_complete: "red",
  rejected: "red",
  cancelled: "gray",
};

const STATUS_LABEL: Record<string, string> = {
  submitted: "New",
  under_review: "Pending assignment",
  assigned: "Assigned",
  accepted: "Accepted",
  on_the_way: "On the way",
  reached_location: "Reached location",
  work_in_progress: "In progress",
  in_progress: "In progress",
  report_submitted: "Report submitted",
  completed: "Completed",
  unable_to_complete: "Unable to complete",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export function AdminOpsOverview() {
  const { isAdminUi, adminSession, connecting, failed, backendReady } = useAdminBackend();
  const { run, error } = useBackendQuery();
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await run(() => adminApi.summary());
    if (result) setSummary(result);
  }, [run]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial backend data fetch on mount
    if (adminSession) void load();
  }, [adminSession, load]);

  const approve = async (engineerUserId: string) => {
    setBusyId(engineerUserId);
    const updated = await run(() => adminApi.reviewEngineer(engineerUserId, "approved"));
    setBusyId(null);
    if (updated) await load();
  };

  if (!backendReady) return <LoadingScreen label="Preparing control centre…" />;
  if (!isAdminUi) {
    return (
      <ErrorState
        title="Super Admin access required"
        description="Sign in through the dedicated Super Admin entry point to use this control centre."
      />
    );
  }
  if (!adminSession) {
    return connecting ? (
      <LoadingScreen label="Connecting Super Admin session…" />
    ) : (
      <ErrorState
        title="Backend session unavailable"
        description="The RAYVIQ API could not be reached for this Super Admin session."
        action={
          failed ? (
            <Link href="/admin-login">
              <Button>Go to Super Admin sign-in</Button>
            </Link>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operations overview"
        description="Approve engineers, onboard OEM partners and keep every service request moving."
      />

      {error && <ErrorState description={error} />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Total engineers"
          value={summary?.totalEngineers ?? "—"}
          hint={`${summary?.availableEngineers ?? 0} available now`}
          icon={<Users className="h-4 w-4" />}
          tone="brand"
        />
        <StatCard
          label="Pending engineer approvals"
          value={summary?.pendingEngineerApprovals ?? "—"}
          hint="Waiting for a RAYVIQ decision"
          icon={<ShieldCheck className="h-4 w-4" />}
          tone={summary?.pendingEngineerApprovals ? "warning" : "success"}
        />
        <StatCard
          label="Total OEM partners"
          value={summary?.totalOemCompanies ?? "—"}
          hint="Registered companies"
          icon={<Building2 className="h-4 w-4" />}
        />
        <StatCard
          label="Pending service requests"
          value={summary?.pendingServiceRequests ?? "—"}
          hint="Unassigned or under review"
          icon={<ClipboardList className="h-4 w-4" />}
          tone={summary?.pendingServiceRequests ? "warning" : "success"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Pending engineer approvals"
            description="Engineers waiting to join the RAYVIQ network"
            action={
              <Link href="/admin/engineers" className="text-[12px] font-medium text-brand-700">
                Open queue
              </Link>
            }
          />
          {!summary ? (
            <p className="py-8 text-center text-[13px] text-ink-muted">Loading…</p>
          ) : (summary.pendingEngineers ?? []).length === 0 ? (
            <p className="py-8 text-center text-[13px] text-ink-muted">No engineer is waiting for approval.</p>
          ) : (
            <ul className="divide-y divide-line">
              {(summary.pendingEngineers ?? []).map((engineer) => (
                <li key={engineer.engineerUserId} className="flex flex-wrap items-center gap-2 py-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-700">
                    {initials(engineer.fullName)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">{engineer.fullName}</span>
                    <span className="block truncate text-[11px] text-ink-faint">
                      {engineer.city}
                      {engineer.state ? `, ${engineer.state}` : ""} ·{" "}
                      {engineer.skills.slice(0, 2).join(", ") || "No skills listed"}
                    </span>
                    <span className="block text-[10px] text-ink-faint">
                      Registered {engineer.submittedAt ? formatDate(engineer.submittedAt) : "recently"}
                    </span>
                  </span>
                  <Badge tone="amber" dot>
                    pending
                  </Badge>
                  <span className="flex items-center gap-1.5">
                    <Link href="/admin/engineers">
                      <Button size="sm" variant="outline">
                        View details
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      loading={busyId === engineer.engineerUserId}
                      onClick={() => void approve(engineer.engineerUserId)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Approve
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Recent OEM service requests"
            description="New requests that need an engineer"
            action={
              <Link href="/admin/service" className="text-[12px] font-medium text-brand-700">
                Open requests
              </Link>
            }
          />
          {!summary ? (
            <p className="py-8 text-center text-[13px] text-ink-muted">Loading…</p>
          ) : (summary.attentionRequests ?? []).length === 0 ? (
            <EmptyState
              icon={<Wrench className="h-5 w-5" />}
              title="Nothing pending"
              description="Every service request has been assigned or closed."
            />
          ) : (
            <ul className="divide-y divide-line">
              {(summary.attentionRequests ?? []).map((request) => (
                <li key={request.requestId} className="flex flex-wrap items-center gap-2 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-[12px] font-medium text-brand-700">{request.requestId}</span>
                      <Badge tone={STATUS_TONE[request.status] ?? "gray"}>
                        {STATUS_LABEL[request.status] ?? request.status}
                      </Badge>
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-ink-soft">
                      {request.oemCompanyName ?? request.oemCompanyId} · {request.customerName}
                    </span>
                    <span className="block truncate text-[11px] text-ink-faint">
                      {request.city}
                      {request.state ? `, ${request.state}` : ""} · {request.issueDescription}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[10px] text-ink-faint">{formatDate(request.createdAt)}</span>
                    <span className="block text-[11px] font-medium text-ink-soft">
                      {request.assignedEngineerName ? `Assigned · ${request.assignedEngineerName}` : "Unassigned"}
                    </span>
                  </span>
                  <Link href="/admin/service">
                    <Button size="sm" variant="outline">
                      View / Assign <ArrowRight className="h-3 w-3" aria-hidden />
                    </Button>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
