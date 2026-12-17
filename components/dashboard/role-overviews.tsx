"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCheck2,
  Plus,
  Timer,
  Users,
  Wrench,
} from "lucide-react";
import { useStore, useMyOemId } from "@/lib/store";
import {
  categoryDistribution,
  cityDistribution,
  engineerLoadLabel,
  engineerStats,
  monthlyTrend,
  recentActivity,
  priorityBreakdown,
  slaHealth,
  statusBreakdown,
  ticketKpis,
  visibleTickets,
} from "@/lib/selectors";
import { OPEN_STATUSES, PRIORITY_LABELS } from "@/lib/constants";
import { Badge, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { Table, TBody, Td, THead, Tr } from "@/components/ui/table";
import { Select } from "@/components/ui/form";
import {
  BarsChart,
  CHART_COLORS,
  ChartCard,
  DonutChart,
  ProgressBar,
  TrendChart,
} from "@/components/charts";
import { EmptyState } from "@/components/ui/states";
import { usePartnerScope } from "@/components/vendor/scope";
import { downloadCsv, initials, relativeTime, todayIso } from "@/lib/utils";

/**
 * Focused, role-specific dashboard content.
 *
 * Each account type gets only the numbers and queues that belong to it:
 * OEM / Vendor, Engineer (see engineer-home.tsx) and RAYVIQ Super Admin.
 * Customers use the standalone /client app. No data is invented here — every
 * figure comes from the shared store selectors used by the rest of the app.
 */

/* ------------------------------------------------------------------ */
/* OEM / Vendor                                                        */
/* ------------------------------------------------------------------ */

export function OemOverview() {
  const router = useRouter();
  const { state, effectiveRole } = useStore();
  const oemId = useMyOemId();
  const oem = state.oems.find((o) => o.id === oemId);
  const [range, setRange] = useState("90");

  const scope = useMemo(
    () => visibleTickets(state, effectiveRole, oemId),
    [state, effectiveRole, oemId],
  );
  const tickets = useMemo(() => {
    const cutoff = new Date(todayIso()).getTime() - Number(range) * 86_400_000;
    return scope.filter((t) => new Date(t.createdAt).getTime() >= cutoff);
  }, [scope, range]);
  const kpis = useMemo(() => ticketKpis(tickets), [tickets]);
  const sla = useMemo(() => slaHealth(tickets), [tickets]);
  const slaTotal = Math.max(1, sla.reduce((a, b) => a + b.count, 0));
  const trend = useMemo(() => monthlyTrend(scope), [scope]);
  const statuses = useMemo(
    () => statusBreakdown(tickets).map((s) => ({ name: s.label, value: s.count })),
    [tickets],
  );
  const priorities = useMemo(
    () => priorityBreakdown(tickets).map((p) => ({ name: PRIORITY_LABELS[p.priority], value: p.count })),
    [tickets],
  );
  const cities = useMemo(() => cityDistribution(tickets), [tickets]);
  const categories = useMemo(
    () =>
      categoryDistribution(tickets).map((c) => ({
        ...c,
        category: c.category.length > 22 ? `${c.category.slice(0, 21)}…` : c.category,
      })),
    [tickets],
  );
  const priority = useMemo(
    () =>
      tickets
        .filter((t) => OPEN_STATUSES.includes(t.status) && (t.priority === "critical" || t.priority === "high"))
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
        .slice(0, 5),
    [tickets],
  );
  const awaiting = useMemo(
    () => tickets.filter((t) => t.status === "awaiting_oem_review" || t.status === "report_submitted"),
    [tickets],
  );
  const engineers = useMemo(
    () =>
      engineerStats(state)
        .filter((row) => !row.engineer.exclusiveOemId || row.engineer.exclusiveOemId === oemId)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5),
    [state, oemId],
  );
  const activity = useMemo(() => recentActivity(state, 6), [state]);

  const exportRows = () =>
    downloadCsv(
      `rayviq-requests-${new Date().getFullYear()}`,
      tickets.map((t) => ({
        ref: t.ref,
        status: t.status,
        priority: t.priority,
        customer: t.contact.name,
        city: t.location.city,
        issue: t.issue.category,
        engineer: state.engineers.find((e) => e.id === t.assignedEngineerId)?.name ?? "Unassigned",
        created: t.createdAt,
        due: t.dueAt,
      })),
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${oem?.shortName ?? "OEM"} overview`}
        description="Service requests, performance analytics, SLA health and installed base — all in one view."
        actions={
          <>
            <Select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              options={[
                { value: "30", label: "Last 30 days" },
                { value: "90", label: "Last 90 days" },
                { value: "180", label: "Last 180 days" },
              ]}
              aria-label="Date range"
              className="w-40"
            />
            <Button variant="outline" onClick={exportRows}>
              <Download className="h-4 w-4" aria-hidden /> Export
            </Button>
            <Link href="/oem/tickets/new">
              <Button>
                <Plus className="h-4 w-4" aria-hidden /> New request
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Open requests" value={kpis.open} hint={`${kpis.fresh} new · ${kpis.inProgress} field-active`} icon={<ClipboardList className="h-4 w-4" />} tone="brand" />
        <StatCard label="SLA risk" value={kpis.overdue} hint={`${sla.find((s) => s.label.startsWith("At risk"))?.count ?? 0} at risk within 12h`} icon={<Timer className="h-4 w-4" />} tone={kpis.overdue ? "danger" : "success"} />
        <StatCard label="Awaiting review" value={awaiting.length} hint="Reports need a decision" icon={<FileCheck2 className="h-4 w-4" />} tone={awaiting.length ? "warning" : "success"} />
        <StatCard label="Unassigned" value={kpis.unassigned} hint="Waiting for an engineer offer" icon={<Users className="h-4 w-4" />} tone={kpis.unassigned ? "warning" : "success"} />
        <StatCard label="Avg. response" value={`${kpis.avgResponseMins}m`} hint="Created to first action" icon={<Timer className="h-4 w-4" />} />
        <StatCard label="Avg. resolution" value={`${kpis.avgResolutionHours}h`} hint={`${kpis.completed} finished requests`} icon={<ClipboardList className="h-4 w-4" />} tone="success" />
      </div>

      <Card padded={false}>
        <div className="px-5 pt-5">
          <CardHeader
            title="Needs attention"
            description="Critical and high priority requests closest to their deadline"
            action={<Link href="/oem/tickets?priority=critical" className="text-[12px] font-medium text-brand-700">View all</Link>}
          />
        </div>
        {priority.length === 0 ? (
          <div className="px-5 pb-5">
            <EmptyState icon={<CheckCircle2 className="h-5 w-5" />} title="Nothing urgent" description="No critical or high priority requests are open." />
          </div>
        ) : (
          <Table>
            <THead columns={[{ label: "Request" }, { label: "Priority" }, { label: "Status" }, { label: "City" }, { label: "Due" }]} />
            <TBody>
              {priority.map((t) => (
                <Tr key={t.id} onClick={() => router.push(`/oem/tickets/${t.id}`)} className="cursor-pointer">
                  <Td>
                    <span className="block font-mono text-xs font-medium text-brand-700">{t.ref}</span>
                    <span className="block max-w-52 truncate text-xs text-ink-muted">{t.contact.name} · {t.issue.category}</span>
                  </Td>
                  <Td><PriorityBadge priority={t.priority} /></Td>
                  <Td><StatusBadge status={t.status} /></Td>
                  <Td className="whitespace-nowrap text-xs">{t.location.city}</Td>
                  <Td className="whitespace-nowrap text-xs">{relativeTime(t.dueAt)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Volume trend" description="Created vs completed, last six months" className="lg:col-span-2">
          <TrendChart
            data={trend}
            series={[
              { key: "created", name: "Created", color: CHART_COLORS[0] },
              { key: "completed", name: "Completed", color: CHART_COLORS[4] },
            ]}
          />
        </ChartCard>
        <ChartCard title="Priority mix" description="Workload urgency distribution">
          <DonutChart data={priorities} innerLabel="tickets" />
        </ChartCard>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ChartCard title="City demand" description="Where requests originate">
          <BarsChart data={cities} dataKey="city" horizontal />
        </ChartCard>
        <ChartCard title="Top issue categories" description="Most frequent failure modes">
          <BarsChart data={categories} dataKey="category" horizontal color={CHART_COLORS[3]} />
        </ChartCard>
        <ChartCard title="Status distribution" description="Open vs closed spread">
          <DonutChart data={statuses} innerLabel="tickets" />
        </ChartCard>
        <Card>
          <CardHeader title="SLA health" description="Open requests by risk band" />
          <div className="space-y-4">
            {sla.map((s) => (
              <div key={s.label}>
                <div className="mb-1.5 flex items-center justify-between text-[13px]">
                  <span className="font-medium text-ink-soft">{s.label}</span>
                  <span className="font-semibold text-ink">{s.count}</span>
                </div>
                <ProgressBar
                  value={s.count}
                  max={slaTotal}
                  tone={s.tone === "green" ? "success" : s.tone === "amber" ? "warning" : "danger"}
                />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Reports awaiting review"
            description="Service reports ready for your decision"
            action={<Link href="/oem/reports?status=awaiting_oem_review" className="text-[12px] font-medium text-brand-700">Review queue</Link>}
          />
          {awaiting.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-ink-muted">Nothing waiting on you right now.</p>
          ) : (
            <ul className="divide-y divide-line">
              {awaiting.slice(0, 5).map((t) => (
                <li key={t.id} className="flex items-center gap-2 py-2.5">
                  <span className="font-mono text-[12px] text-ink">{t.ref}</span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-ink-muted">{t.issue.category}</span>
                  <Link href={`/oem/reports/${t.reportId ?? t.id}`} className="shrink-0 text-[12px] font-medium text-brand-700">Review</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Engineer performance"
            description="Top verified technicians for your products"
            action={<Link href="/oem/engineers" className="text-[12px] font-medium text-brand-700">Network</Link>}
          />
          <Table>
            <THead columns={[{ label: "Engineer" }, { label: "Load" }, { label: "Rating" }, { label: "Score" }]} />
            <TBody>
              {engineers.map(({ engineer, score }) => {
                const load = engineerLoadLabel(engineer);
                return (
                  <Tr key={engineer.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-50 text-[10px] font-semibold text-brand-700">{initials(engineer.name)}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium text-ink">{engineer.name}</span>
                          <span className="block truncate text-[11px] text-ink-faint">{engineer.city}</span>
                        </span>
                      </div>
                    </Td>
                    <Td><Badge tone={load.tone === "green" ? "green" : load.tone === "amber" ? "amber" : "red"}>{load.label}</Badge></Td>
                    <Td>{engineer.rating.toFixed(1)}</Td>
                    <Td><span className="font-semibold text-ink">{score}</span><span className="text-ink-faint">/100</span></Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </Card>
      </div>

      <Card>
        <CardHeader title="Recent activity" description="Latest lifecycle events across your requests" />
        <ul className="space-y-3">
          {activity.map((a, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-ink">{a.ref ? `${a.ref} · ` : ""}{a.title}</p>
                <p className="truncate text-[11px] text-ink-muted">{a.detail ?? "No extra detail"}</p>
              </div>
              <span className="shrink-0 text-[10px] text-ink-faint">{relativeTime(a.at)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Vendor / service partner                                            */
/* ------------------------------------------------------------------ */

export function VendorOverview() {
  const router = useRouter();
  const { state } = useStore();
  const { partner, engineers } = usePartnerScope();

  const teamTickets = useMemo(
    () => {
      const ids = new Set(engineers.map((e) => e.id));
      return state.tickets.filter((t) => t.assignedEngineerId != null && ids.has(t.assignedEngineerId));
    },
    [state.tickets, engineers],
  );
  const repairRequests = useMemo(
    () => state.repairRequests.filter((r) => r.companyId === partner?.id),
    [state.repairRequests, partner?.id],
  );
  const activeJobs = teamTickets.filter((t) =>
    ["accepted", "contact_pending", "visit_scheduled", "in_progress"].includes(t.status),
  ).length;
  const available = engineers.filter((e) => e.availability === "available" && e.status === "active").length;
  const pendingRepairs = repairRequests.filter((r) => r.status === "pending").length;
  const recent = [...teamTickets].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, 6);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Partner overview"
        description={`${partner?.name ?? "Your service partner"} · your team, live assignments and repair inbox.`}
        actions={
          <Link href="/vendor/onboarding">
            <Button><Plus className="h-4 w-4" aria-hidden /> Onboard engineer</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Team size" value={engineers.length} hint={`${engineers.filter((e) => e.verification === "approved").length} verified`} icon={<Users className="h-4 w-4" />} tone="brand" />
        <StatCard label="Available now" value={available} hint="Ready for dispatch" icon={<Wrench className="h-4 w-4" />} tone="success" />
        <StatCard label="Active jobs" value={activeJobs} hint="Across your technicians" icon={<ClipboardList className="h-4 w-4" />} />
        <StatCard label="New repair requests" value={pendingRepairs} hint="Awaiting your response" icon={<AlertTriangle className="h-4 w-4" />} tone={pendingRepairs ? "warning" : "success"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card padded={false}>
          <div className="px-5 pt-5">
            <CardHeader title="Your team" description="Verification, availability and workload" action={<Link href="/vendor/engineers" className="text-[12px] font-medium text-brand-700">Manage</Link>} />
          </div>
          {engineers.length === 0 ? (
            <div className="px-5 pb-5">
              <EmptyState icon={<Users className="h-5 w-5" />} title="No engineers yet" description="Onboard your first technician to start receiving offers." action={<Link href="/vendor/onboarding"><Button size="sm">Onboard engineer</Button></Link>} />
            </div>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {engineers.slice(0, 5).map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2 px-5 py-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-700">{initials(e.name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">{e.name}</span>
                    <span className="block text-[11px] text-ink-faint">{e.city} · {e.completedJobs} jobs</span>
                  </span>
                  <Badge tone={e.verification === "approved" ? "green" : "amber"} dot>{e.verification.replace(/_/g, " ")}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Repair inbox" description="Requests sent to your company" action={<Link href="/vendor/repair-requests" className="text-[12px] font-medium text-brand-700">Open inbox</Link>} />
          {repairRequests.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-ink-muted">No repair requests yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {repairRequests.slice(0, 5).map((r) => (
                <li key={r.id} className="flex items-center gap-2 py-2.5">
                  <span className="font-mono text-[12px] text-ink">{r.ref}</span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-ink-muted">{r.problem.category} · {r.contact.city}</span>
                  <Badge tone={r.status === "completed" ? "green" : r.status === "rejected" ? "red" : r.status === "pending" ? "amber" : "blue"} dot>{r.status.replace(/_/g, " ")}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card padded={false}>
        <div className="px-5 pt-5">
          <CardHeader title="Live assignments" description="Latest movement across your team's requests" action={<Link href="/vendor/assignments" className="text-[12px] font-medium text-brand-700">Open workflow</Link>} />
        </div>
        {recent.length === 0 ? (
          <div className="px-5 pb-5">
            <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No assignments yet" description="Once OEMs dispatch offers, they will appear here." />
          </div>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {recent.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => router.push(`/oem/tickets/${t.id}`)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-left transition-colors hover:bg-surface-alt">
                  <span className="font-mono text-[12px] font-medium text-ink">{t.ref}</span>
                  <span className="text-[13px] text-ink-soft">{t.issue.category}</span>
                  <span className="text-[12px] text-ink-faint">{state.engineers.find((e) => e.id === t.assignedEngineerId)?.name ?? "unassigned"}</span>
                  <span className="ml-auto flex items-center gap-2"><StatusBadge status={t.status} /><ArrowRight className="h-3.5 w-3.5 text-ink-faint" aria-hidden /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* RAYVIQ Super Admin                                                  */
/* ------------------------------------------------------------------ */

export function AdminOverview() {
  const router = useRouter();
  const { state } = useStore();
  const tickets = useMemo(() => state.tickets, [state.tickets]);
  const kpis = useMemo(() => ticketKpis(tickets), [tickets]);
  const trend = useMemo(() => monthlyTrend(tickets), [tickets]);
  const sla = useMemo(() => slaHealth(tickets), [tickets]);
  const escalations = useMemo(() => state.escalations.filter((e) => e.status === "open"), [state.escalations]);
  const pendingVerification = useMemo(() => state.engineers.filter((e) => e.verification !== "approved"), [state.engineers]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Platform overview"
        description="Network health, assignment coverage and commercial posture across every OEM workspace."
        actions={
          <>
            <Link href="/admin/tickets"><Button variant="outline">All tickets</Button></Link>
            <Link href="/admin/service"><Button><Wrench className="h-4 w-4" aria-hidden /> Service console</Button></Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="OEM workspaces" value={state.oems.length} hint={`${state.oems.filter((o) => o.status === "active").length} active`} icon={<ClipboardList className="h-4 w-4" />} tone="brand" />
        <StatCard label="Engineers" value={state.engineers.length} hint={`${pendingVerification.length} awaiting verification`} icon={<Users className="h-4 w-4" />} />
        <StatCard label="Open tickets" value={kpis.open} hint={`${kpis.overdue} beyond SLA`} icon={<Timer className="h-4 w-4" />} tone={kpis.overdue ? "warning" : "success"} />
        <StatCard label="Open escalations" value={escalations.length} hint="Across all levels" icon={<AlertTriangle className="h-4 w-4" />} tone={escalations.length ? "danger" : "success"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Platform ticket flow" description="Created vs completed, last six months" className="lg:col-span-2">
          <TrendChart data={trend} series={[{ key: "created", name: "Created", color: CHART_COLORS[0] }, { key: "completed", name: "Completed", color: CHART_COLORS[4] }]} />
        </ChartCard>
        <ChartCard title="SLA posture" description="Open tickets by resolution risk">
          <DonutChart data={sla.map((s) => ({ name: s.label, value: s.count }))} innerLabel="open" />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card padded={false}>
          <div className="px-5 pt-5">
            <CardHeader title="OEM workspaces" description="Plan, workload and subscription status" action={<Link href="/admin/oems" className="text-[12px] font-medium text-brand-700">Manage</Link>} />
          </div>
          <Table>
            <THead columns={[{ label: "OEM" }, { label: "Plan" }, { label: "Open" }, { label: "Subscription" }]} />
            <TBody>
              {state.oems.map((oem) => (
                <Tr key={oem.id} onClick={() => router.push(`/admin/oems/${oem.id}`)} className="cursor-pointer">
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg text-[10px] font-bold text-white" style={{ backgroundColor: oem.logoColor }}>{oem.shortName.slice(0, 2).toUpperCase()}</span>
                      <span><span className="block text-[13px] font-medium text-ink">{oem.shortName}</span><span className="block text-[11px] text-ink-faint">{oem.hqCity}</span></span>
                    </div>
                  </Td>
                  <Td>{state.plans.find((p) => p.id === oem.planId)?.name ?? "—"}</Td>
                  <Td>{tickets.filter((t) => t.oemId === oem.id && OPEN_STATUSES.includes(t.status)).length}</Td>
                  <Td><Badge tone={oem.subscriptionStatus === "active" ? "green" : oem.subscriptionStatus === "trial" ? "blue" : "amber"} dot>{oem.subscriptionStatus.replace(/_/g, " ")}</Badge></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>

        <Card>
          <CardHeader title="Verification queue" description="Engineer onboarding awaiting a decision" action={<Link href="/admin/engineers" className="text-[12px] font-medium text-brand-700">Review</Link>} />
          {pendingVerification.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-ink-muted">No pending verifications.</p>
          ) : (
            <ul className="divide-y divide-line">
              {pendingVerification.slice(0, 5).map((e) => (
                <li key={e.id} className="flex items-center gap-2 py-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-warning-50 text-[10px] font-semibold text-warning-700">{initials(e.name)}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[12px] font-medium text-ink">{e.name}</span><span className="block truncate text-[11px] text-ink-faint">{e.city} · {e.experienceYears}y exp</span></span>
                  <Badge tone="amber" dot>{e.verification.replace(/_/g, " ")}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Open escalations" description="Cross-party blockers needing coordination" action={<Link href="/admin/operations" className="text-[12px] font-medium text-brand-700">Operations</Link>} />
        {escalations.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-ink-muted">No open escalations.</p>
        ) : (
          <ul className="divide-y divide-line">
            {escalations.slice(0, 5).map((e) => {
              const t = state.tickets.find((x) => x.id === e.ticketId);
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <Badge tone={e.level >= 2 ? "red" : "amber"}>Level {e.level}</Badge>
                  <span className="font-mono text-[11px] text-ink">{t?.ref}</span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-ink-muted">{e.reason}</span>
                  <span className="shrink-0 text-[10px] text-ink-faint">{relativeTime(e.raisedAt)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <p className="text-[11px] text-ink-faint">
        SLA targets apply platform-wide. Open a workspace above for full details.
      </p>
    </div>
  );
}
