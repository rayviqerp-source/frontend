"use client";

/** Admin service console — backed by real backend APIs (no demo store data). */

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileText,
  MapPin,
  Receipt,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { useBackendSession } from "@/lib/backend-session";
import { useBackendQuery } from "@/lib/use-backend";
import {
  adminApi,
  type AdminSummary,
  type AmcPlan,
  type AmcRecord,
  type Invoice,
  type OemCompany,
  type Presence,
  type RequestOverview,
  type ServicePrice,
  type ServiceRequest,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, StatCard } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState, ErrorState, LoadingScreen } from "@/components/ui/states";
import { Tabs } from "@/components/ui/tabs";
import { Table, TBody, Td, THead, Tr } from "@/components/ui/table";
import { formatDate } from "@/lib/utils";
import { paymentTone, statusLabel, statusTone } from "@/lib/service-status";

type TabKey = "overview" | "companies" | "engineers" | "requests" | "billing";

export default function AdminServiceConsolePage() {
  const { role, ready } = useBackendSession();
  const { run, loading, error, setError } = useBackendQuery();

  const [tab, setTab] = useState<TabKey>("overview");
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [companies, setCompanies] = useState<OemCompany[]>([]);
  const [presence, setPresence] = useState<Presence[]>([]);
  const [overview, setOverview] = useState<RequestOverview[]>([]);
  const [plans, setPlans] = useState<AmcPlan[]>([]);
  const [prices, setPrices] = useState<ServicePrice[]>([]);
  const [amcs, setAmcs] = useState<AmcRecord[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [detail, setDetail] = useState<ServiceRequest | null>(null);
  const [nearest, setNearest] = useState<
    { engineerUserId: string; distanceKm: number; availability: string; locationUpdatedAt: string }[]
  >([]);
  const [notes, setNotes] = useState("");

  const [companyName, setCompanyName] = useState("");
  const [invite, setInvite] = useState<{ companyId: string; email: string; role: string }>({
    companyId: "",
    email: "",
    role: "oem_admin",
  });
  const [newToken, setNewToken] = useState<string | null>(null);

  const [planDraft, setPlanDraft] = useState({ name: "", price: "", durationMonths: "12", coverage: "" });
  const [priceDraft, setPriceDraft] = useState({ serviceType: "", price: "" });
  const [invoiceDraft, setInvoiceDraft] = useState({
    oemCompanyId: "",
    customerRef: "",
    customerName: "",
    lineItemDescription: "",
    amount: "",
    tax: "0",
    dueDate: "",
  });
  const [amcDraft, setAmcDraft] = useState({
    oemCompanyId: "",
    customerRef: "",
    customerName: "",
    planId: "",
    startDate: "",
    endDate: "",
    price: "",
  });

  const load = useCallback(async () => {
    const [s, c, p, o, pl, pr, amc, inv] = await Promise.all([
      run(() => adminApi.summary()),
      run(() => adminApi.companies()),
      run(() => adminApi.locations()),
      run(() => adminApi.overview(1, 50)),
      run(() => adminApi.plans()),
      run(() => adminApi.prices()),
      run(() => adminApi.amcRecords()),
      run(() => adminApi.invoices()),
    ]);
    if (s) setSummary(s);
    if (c) setCompanies(c.companies);
    if (p) setPresence(p.engineers);
    if (o) setOverview(o.requests ?? []);
    if (pl) setPlans(pl.plans);
    if (pr) setPrices(pr.prices);
    if (amc) setAmcs(amc.records);
    if (inv) setInvoices(inv.invoices);
  }, [run]);

  useEffect(() => {
    if (ready && role === "admin") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- initial backend data fetch on console mount
      void load();
    }
  }, [ready, role, load]);

  const openRequest = async (requestId: string) => {
    const doc = await run(() => adminApi.request(requestId));
    if (doc) {
      setDetail(doc);
      setNotes("");
      /* Auto-load nearby engineers when the request has GPS coordinates. */
      if (doc.latitude != null && doc.longitude != null) {
        const result = await run(() => adminApi.nearest(requestId));
        setNearest(result?.engineers ?? []);
      } else {
        setNearest([]);
      }
    }
  };

  const refreshDetail = async (requestId: string) => {
    await openRequest(requestId);
  };

  if (!ready) return <LoadingScreen label="Preparing service console…" />;
  if (role !== "admin") {
    return (
      <ErrorState
        title="Admin access required"
        description="The service console is available to platform administrators only."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Service Console</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Live OEM service operations — requests, assignments, field reports, AMC and billing.
        </p>
      </div>

      {error && <ErrorState description={error} action={<Button onClick={() => setError(null)}>Dismiss</Button>} />}

      <Tabs
        active={tab}
        onChange={(k) => setTab(k as TabKey)}
        tabs={[
          { key: "overview", label: "Overview", icon: <ClipboardList className="h-3.5 w-3.5" /> },
          { key: "companies", label: "OEM & Invites", icon: <Building2 className="h-3.5 w-3.5" />, count: companies.length },
          { key: "engineers", label: "Engineers", icon: <MapPin className="h-3.5 w-3.5" />, count: presence.length },
          { key: "requests", label: "Requests", icon: <Wrench className="h-3.5 w-3.5" />, count: overview.length },
          { key: "billing", label: "AMC & Billing", icon: <Receipt className="h-3.5 w-3.5" /> },
        ]}
      />

      {loading && !summary && <LoadingScreen label="Loading live data…" />}

      {/* ---------------- Overview ---------------- */}
      {tab === "overview" && summary && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="OEM companies" value={summary.totalOemCompanies} icon={<Building2 className="h-4 w-4" />} tone="brand" />
            <StatCard label="Service requests" value={summary.totalServiceRequests} icon={<ClipboardList className="h-4 w-4" />} />
            <StatCard label="Completed jobs" value={summary.totalCompletedJobs} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
            <StatCard label="Unable to complete" value={summary.totalUnableToCompleteJobs} icon={<FileText className="h-4 w-4" />} tone="warning" />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Available engineers" value={summary.availableEngineers} icon={<ShieldCheck className="h-4 w-4" />} tone="success" />
            <StatCard label="Busy engineers" value={summary.busyEngineers} icon={<Wrench className="h-4 w-4" />} tone="warning" />
            <StatCard label="Offline engineers" value={summary.offlineEngineers} icon={<ClockIcon />} />
          </div>
          <Card>
            <CardHeader title="Requests by status" description="Live counts from the service_requests collection." />
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {Object.entries(summary.requestsByStatus).map(([status, count]) => (
                <div key={status} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-alt px-3 py-2">
                  <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>
                  <span className="text-sm font-semibold text-ink">{count}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* ---------------- OEM companies ---------------- */}
      {tab === "companies" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="OEM companies" description="Create and rename tenant organisations." />
            <div className="space-y-2">
              {companies.map((c) => (
                <div key={c.companyId} className="flex flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{c.name}</p>
                    <p className="font-mono text-[11px] text-ink-faint">{c.companyId}</p>
                  </div>
                  <Badge tone={c.status === "active" ? "green" : "gray"}>{c.status}</Badge>
                </div>
              ))}
              {companies.length === 0 && <EmptyState title="No OEM companies" description="Create the first company." />}
            </div>
            <form
              className="mt-4 flex gap-2 border-t border-line pt-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const created = await run(() => adminApi.createCompany(companyName.trim()));
                if (created) {
                  setCompanyName("");
                  setInvite((v) => ({ ...v, companyId: created.companyId }));
                  await load();
                }
              }}
            >
              <Input
                label="Company name"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Voltrix Energy"
                className="flex-1"
                required
              />
              <div className="self-end"><Button type="submit">Add</Button></div>
            </form>
          </Card>

          <Card>
            <CardHeader title="Invite an OEM employee" description="A single-use token is generated for manual sharing." />
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const result = await run(() =>
                  adminApi.invite(invite.companyId, invite.email.trim(), invite.role),
                );
                if (result) setNewToken(result.token);
              }}
            >
              <Select
                label="Company"
                value={invite.companyId}
                onChange={(e) => setInvite((v) => ({ ...v, companyId: e.target.value }))}
                placeholder="Select a company"
                options={companies.map((c) => ({ value: c.companyId, label: c.name }))}
                required
              />
              <Input
                label="Invited email"
                type="email"
                value={invite.email}
                onChange={(e) => setInvite((v) => ({ ...v, email: e.target.value }))}
                required
              />
              <Select
                label="Role"
                value={invite.role}
                onChange={(e) => setInvite((v) => ({ ...v, role: e.target.value }))}
                options={[
                  { value: "oem_admin", label: "OEM Admin" },
                  { value: "oem_service_manager", label: "Service Manager" },
                  { value: "oem_service_executive", label: "Service Executive" },
                ]}
              />
              <Button type="submit">Generate invitation</Button>
            </form>
            {newToken && (
              <div className="mt-4 rounded-lg border border-success-100 bg-success-50 p-3">
                <p className="text-[12px] font-medium text-success-700">Share this token once — it expires in 7 days:</p>
                <code className="mt-2 block break-all rounded bg-surface px-2 py-1 text-[12px] text-ink">{newToken}</code>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ---------------- Engineers ---------------- */}
      {tab === "engineers" && (
        <Card padded={false}>
          <div className="p-5">
            <CardHeader title="Engineer locations" description="Latest GPS reading and availability from engineer_presence." />
          </div>
          {presence.length === 0 ? (
            <div className="px-5 pb-5">
              <EmptyState title="No location updates yet" description="Engineers appear once they publish a GPS reading." />
            </div>
          ) : (
            <Table>
              <THead columns={[{ label: "Engineer" }, { label: "Availability" }, { label: "Coordinates" }, { label: "Last update" }]} />
              <TBody>
                {presence.map((p) => (
                  <Tr key={p.engineerUserId}>
                    <Td><span className="font-mono text-xs text-brand-700">{p.engineerUserId}</span></Td>
                    <Td><Badge tone={p.availability === "available" ? "green" : p.availability === "busy" ? "amber" : "gray"} dot>{p.availability}</Badge></Td>
                    <Td className="text-xs">
                      {p.latitude != null && p.longitude != null
                        ? `${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}`
                        : "—"}
                    </Td>
                    <Td className="text-xs text-ink-muted">
                      {p.locationUpdatedAt ? formatDate(p.locationUpdatedAt) : "never"}
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      )}

      {/* ---------------- Requests ---------------- */}
      {tab === "requests" && (
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Card padded={false}>
            <div className="p-5">
              <CardHeader title="Service requests" description="All OEM companies — click a row for details and assignment." />
            </div>
            {overview.length === 0 ? (
              <div className="px-5 pb-5"><EmptyState title="No requests yet" description="Requests appear when OEMs submit them." /></div>
            ) : (
              <Table>
                <THead columns={[{ label: "Request" }, { label: "Customer" }, { label: "City" }, { label: "Assigned" }, { label: "Status" }, { label: "Created" }]} />
                <TBody>
                  {overview.map((r) => (
                    <Tr key={r.requestId} onClick={() => void openRequest(r.requestId)}>
                      <Td><span className="font-mono text-xs font-medium text-brand-700">{r.requestId}</span></Td>
                      <Td className="text-xs">{r.customerName}</Td>
                      <Td className="text-xs">{r.city}</Td>
                      <Td className="text-xs">{r.assignedEngineerName ?? r.assignedEngineerId ?? "—"}</Td>
                      <Td><Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge></Td>
                      <Td className="text-xs text-ink-muted">{formatDate(r.createdAt)}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>

          <div className="space-y-4">
            {!detail ? (
              <Card><EmptyState icon={<Wrench className="h-5 w-5" />} title="Select a request" description="Choose a request to see details, timeline and assignment options." /></Card>
            ) : (
              <>
                <Card>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium text-ink-faint">SERVICE REQUEST</p>
                      <h3 className="mt-0.5 font-mono text-base font-semibold text-ink">{detail.requestId}</h3>
                      <p className="mt-1 text-[13px] text-ink-muted">
                        {detail.customerName} · {detail.city}, {detail.state}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <Badge tone={statusTone(detail.status)} dot>{statusLabel(detail.status)}</Badge>
                      <span className="text-[11px] text-ink-faint">
                        Created {formatDate(detail.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-line bg-surface-alt px-3 py-2">
                      <p className="text-[10px] uppercase tracking-wide text-ink-faint">Equipment</p>
                      <p className="mt-0.5 text-[13px] font-medium text-ink">
                        {detail.inverterBrand} {detail.inverterModel}
                      </p>
                    </div>
                    <div className="rounded-lg border border-line bg-surface-alt px-3 py-2">
                      <p className="text-[10px] uppercase tracking-wide text-ink-faint">Assigned engineer</p>
                      <p className="mt-0.5 text-[13px] font-medium text-ink">
                        {detail.assignedEngineerName ?? detail.assignedEngineerId ?? "Not assigned yet"}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 rounded-lg border border-line bg-surface-alt px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wide text-ink-faint">Problem reported</p>
                    <p className="mt-0.5 text-[13px] leading-5 text-ink">{detail.issueDescription}</p>
                  </div>
                  {detail.report && (
                    <div className="mt-4 rounded-lg border border-line bg-surface-alt p-3 text-[12px]">
                      <p className="font-semibold text-ink">Repair report</p>
                      <p className="mt-1 text-ink-muted">{detail.report.diagnosis}</p>
                      <p className="text-ink-muted">{detail.report.workPerformed}</p>
                      {detail.report.photos.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {detail.report.photos.map((p) => (
                            <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                              {p.name}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </Card>

                <Card>
                  <CardHeader
                    title="Choose an engineer"
                    description="Nearest available engineers, sorted by distance from the job location."
                  />
                  {detail.assignedEngineerId ? (
                    <div className="rounded-lg border border-success-100 bg-success-50 px-3 py-2 text-[12px] text-success-700">
                      Already assigned to{" "}
                      <strong>{detail.assignedEngineerName ?? detail.assignedEngineerId}</strong>. You can
                      reassign below if needed.
                    </div>
                  ) : null}

                  {nearest.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {nearest.map((e, i) => (
                        <div
                          key={e.engineerUserId}
                          className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-alt px-3 py-2.5"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-ink">
                              {presence.find((p) => p.engineerUserId === e.engineerUserId)?.availability === "available"
                                ? e.engineerUserId
                                : e.engineerUserId}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              {e.distanceKm} km away · location updated {formatDate(e.locationUpdatedAt)}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            onClick={async () => {
                              const updated = await run(() => adminApi.assign(detail.requestId, e.engineerUserId));
                              if (updated) {
                                await refreshDetail(detail.requestId);
                                await load();
                              }
                            }}
                          >
                            {detail.assignedEngineerId ? "Reassign" : "Assign"}
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          const result = await run(() => adminApi.nearest(detail.requestId));
                          if (result) setNearest(result.engineers);
                        }}
                      >
                        <Sparkles className="h-4 w-4" /> Refresh nearby engineers
                      </Button>
                      {noteError(detail)}
                      {nearest.length === 0 && detail.latitude != null && (
                        <p className="mt-2 text-[12px] text-ink-muted">
                          No available engineers nearby right now. Ask an engineer to update their GPS and
                          availability, then refresh.
                        </p>
                      )}
                    </div>
                  )}
                </Card>

                <Card>
                  <CardHeader
                    title="Status history"
                    description="Har status change kisne kiya, kab kiya aur kya likha — sab yahan."
                  />
                  <ol className="space-y-2">
                    {detail.timeline.map((event, i) => (
                      <li key={i} className="rounded-lg border border-line px-3 py-2 text-[12px]">
                        <p className="flex flex-wrap items-center gap-2">
                          <Badge tone={statusTone(event.status)}>
                            {event.fromStatus
                              ? `${statusLabel(event.fromStatus)} → ${statusLabel(event.status)}`
                              : statusLabel(event.status)}
                          </Badge>
                          <span className="text-ink-faint">{formatDate(event.at)}</span>
                        </p>
                        <p className="mt-1 text-ink-muted">
                          By <strong className="font-medium text-ink-soft">{event.actor}</strong>
                          {event.actorRole ? ` (${event.actorRole})` : ""}
                        </p>
                        {event.remarks && (
                          <p className="mt-1 rounded bg-surface-alt px-2 py-1 text-ink-muted">
                            Remarks: {event.remarks}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                  <form
                    className="mt-3 space-y-2 border-t border-line pt-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const next = nextAdminStatus(detail.status);
                      if (!next) return;
                      const updated = await run(() => adminApi.setStatus(detail.requestId, next, notes.trim()));
                      if (updated) {
                        await refreshDetail(detail.requestId);
                        await load();
                      }
                    }}
                  >
                    <Textarea
                      label="Remarks (optional)"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={2}
                      placeholder="e.g. Engineer confirmed for tomorrow morning"
                    />
                    <Button type="submit" size="sm" disabled={!nextAdminStatus(detail.status)}>
                      {nextAdminStatus(detail.status)
                        ? `Move to ${statusLabel(nextAdminStatus(detail.status) ?? "")}`
                        : "No further step available"}
                    </Button>
                  </form>
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      {/* ---------------- Billing ---------------- */}
      {tab === "billing" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="AMC plans" description="Create and deactivate global plans." />
              <div className="space-y-1.5">
                {plans.map((p) => (
                  <div key={p.planId} className="flex flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2 text-[12px]">
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">{p.name}</span>
                    <span className="text-ink-muted">₹{p.price} / {p.durationMonths}mo</span>
                    <Badge tone={p.status === "active" ? "green" : "gray"}>{p.status}</Badge>
                    <Button size="sm" variant="outline" onClick={async () => {
                      await run(() => adminApi.updatePlan(p.planId, { status: p.status === "active" ? "inactive" : "active" }));
                      const result = await run(() => adminApi.plans());
                      if (result) setPlans(result.plans);
                    }}>{p.status === "active" ? "Deactivate" : "Activate"}</Button>
                  </div>
                ))}
              </div>
              <form className="mt-4 space-y-2 border-t border-line pt-4" onSubmit={async (e) => {
                e.preventDefault();
                const created = await run(() => adminApi.createPlan({
                  name: planDraft.name.trim(),
                  price: Number(planDraft.price),
                  durationMonths: Number(planDraft.durationMonths),
                  coverage: planDraft.coverage.trim(),
                }));
                if (created) {
                  setPlanDraft({ name: "", price: "", durationMonths: "12", coverage: "" });
                  const result = await run(() => adminApi.plans());
                  if (result) setPlans(result.plans);
                }
              }}>
                <Input label="Plan name" value={planDraft.name} onChange={(e) => setPlanDraft({ ...planDraft, name: e.target.value })} required />
                <div className="grid grid-cols-2 gap-2">
                  <Input label="Price" type="number" min={0} value={planDraft.price} onChange={(e) => setPlanDraft({ ...planDraft, price: e.target.value })} required />
                  <Input label="Months" type="number" min={1} value={planDraft.durationMonths} onChange={(e) => setPlanDraft({ ...planDraft, durationMonths: e.target.value })} required />
                </div>
                <Input label="Coverage" value={planDraft.coverage} onChange={(e) => setPlanDraft({ ...planDraft, coverage: e.target.value })} />
                <Button type="submit" size="sm">Add plan</Button>
              </form>
            </Card>

            <Card>
              <CardHeader title="Service pricing" description="Standard rates for service work." />
              <div className="space-y-1.5">
                {prices.map((p) => (
                  <div key={p.priceId} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-[12px]">
                    <span className="min-w-0 flex-1 truncate text-ink">{p.serviceType}</span>
                    <span className="text-ink-muted">₹{p.price}</span>
                    <Badge tone={p.status === "active" ? "green" : "gray"}>{p.status}</Badge>
                  </div>
                ))}
              </div>
              <form className="mt-4 flex gap-2 border-t border-line pt-4" onSubmit={async (e) => {
                e.preventDefault();
                const created = await run(() => adminApi.createPrice({
                  serviceType: priceDraft.serviceType.trim(),
                  price: Number(priceDraft.price),
                }));
                if (created) {
                  setPriceDraft({ serviceType: "", price: "" });
                  const result = await run(() => adminApi.prices());
                  if (result) setPrices(result.prices);
                }
              }}>
                <Input label="Service type" value={priceDraft.serviceType} onChange={(e) => setPriceDraft({ ...priceDraft, serviceType: e.target.value })} required />
                <Input label="Price" type="number" min={0} value={priceDraft.price} onChange={(e) => setPriceDraft({ ...priceDraft, price: e.target.value })} required />
                <div className="self-end"><Button type="submit" size="sm">Add</Button></div>
              </form>
            </Card>
          </div>

          <Card padded={false}>
            <div className="p-5"><CardHeader title="Customer AMC records" description="Company-scoped contracts." /></div>
            {amcs.length === 0 ? (
              <div className="px-5 pb-5"><EmptyState title="No AMC records" description="Create one below." /></div>
            ) : (
              <Table>
                <THead columns={[{ label: "Customer" }, { label: "Plan" }, { label: "Period" }, { label: "Price" }, { label: "Status" }]} />
                <TBody>
                  {amcs.map((a) => (
                    <Tr key={a.recordId}>
                      <Td className="text-xs">{a.customerName}</Td>
                      <Td className="font-mono text-xs">{a.planId}</Td>
                      <Td className="text-xs">{formatDate(a.startDate)} – {formatDate(a.endDate)}</Td>
                      <Td className="text-xs">₹{a.price}</Td>
                      <Td><Badge tone={a.status === "active" ? "green" : a.status === "expired" ? "amber" : "gray"}>{a.status}</Badge></Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            )}
            <form className="grid gap-2 p-5 sm:grid-cols-2 lg:grid-cols-4" onSubmit={async (e) => {
              e.preventDefault();
              const created = await run(() => adminApi.createAmc({
                oemCompanyId: amcDraft.oemCompanyId,
                customerRef: amcDraft.customerRef.trim(),
                customerName: amcDraft.customerName.trim(),
                planId: amcDraft.planId,
                startDate: amcDraft.startDate,
                endDate: amcDraft.endDate,
                price: Number(amcDraft.price),
              }));
              if (created) {
                const result = await run(() => adminApi.amcRecords());
                if (result) setAmcs(result.records);
              }
            }}>
              <Select label="Company" value={amcDraft.oemCompanyId} onChange={(e) => setAmcDraft({ ...amcDraft, oemCompanyId: e.target.value })} placeholder="Select company" options={companies.map((c) => ({ value: c.companyId, label: c.name }))} required />
              <Input label="Customer name" value={amcDraft.customerName} onChange={(e) => setAmcDraft({ ...amcDraft, customerName: e.target.value })} required />
              <Input label="Customer ref" value={amcDraft.customerRef} onChange={(e) => setAmcDraft({ ...amcDraft, customerRef: e.target.value })} required />
              <Select label="Plan" value={amcDraft.planId} onChange={(e) => setAmcDraft({ ...amcDraft, planId: e.target.value })} placeholder="Select plan" options={plans.map((p) => ({ value: p.planId, label: p.name }))} required />
              <Input label="Start date" type="date" value={amcDraft.startDate} onChange={(e) => setAmcDraft({ ...amcDraft, startDate: e.target.value })} required />
              <Input label="End date" type="date" value={amcDraft.endDate} onChange={(e) => setAmcDraft({ ...amcDraft, endDate: e.target.value })} required />
              <Input label="Price" type="number" min={0} value={amcDraft.price} onChange={(e) => setAmcDraft({ ...amcDraft, price: e.target.value })} required />
              <div className="self-end"><Button type="submit" size="sm">Create AMC</Button></div>
            </form>
          </Card>

          <Card padded={false}>
            <div className="p-5"><CardHeader title="Invoices" description="Payment status management." /></div>
            {invoices.length === 0 ? (
              <div className="px-5 pb-5"><EmptyState title="No invoices" description="Create one below." /></div>
            ) : (
              <Table>
                <THead columns={[{ label: "Invoice" }, { label: "Customer" }, { label: "Amount" }, { label: "Due" }, { label: "Payment" }, { label: "" }]} />
                <TBody>
                  {invoices.map((inv) => (
                    <Tr key={inv.invoiceNumber}>
                      <Td className="font-mono text-xs text-brand-700">{inv.invoiceNumber}</Td>
                      <Td className="text-xs">{inv.customerName}</Td>
                      <Td className="text-xs">₹{inv.totalAmount}</Td>
                      <Td className="text-xs">{formatDate(inv.dueDate)}</Td>
                      <Td><Badge tone={paymentTone(inv.paymentStatus)}>{inv.paymentStatus.replace(/_/g, " ")}</Badge></Td>
                      <Td>
                        <Select
                          aria-label={`Payment status for ${inv.invoiceNumber}`}
                          value={inv.paymentStatus}
                          onChange={async (e) => {
                            const updated = await run(() => adminApi.setInvoiceStatus(inv.invoiceNumber, e.target.value));
                            if (updated) {
                              const result = await run(() => adminApi.invoices());
                              if (result) setInvoices(result.invoices);
                            }
                          }}
                          options={["pending", "paid", "partially_paid", "cancelled"].map((s) => ({ value: s, label: s.replace(/_/g, " ") }))}
                          className="w-36"
                        />
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            )}
            <form className="grid gap-2 p-5 sm:grid-cols-2 lg:grid-cols-4" onSubmit={async (e) => {
              e.preventDefault();
              const amount = Number(invoiceDraft.amount);
              const tax = Number(invoiceDraft.tax);
              const created = await run(() => adminApi.createInvoice({
                oemCompanyId: invoiceDraft.oemCompanyId,
                customerRef: invoiceDraft.customerRef.trim(),
                customerName: invoiceDraft.customerName.trim(),
                lineItemDescription: invoiceDraft.lineItemDescription.trim(),
                amount,
                tax,
                totalAmount: amount + tax,
                dueDate: invoiceDraft.dueDate,
                serviceRequestId: detail?.requestId || undefined,
              }));
              if (created) {
                const result = await run(() => adminApi.invoices());
                if (result) setInvoices(result.invoices);
              }
            }}>
              <Select label="Company" value={invoiceDraft.oemCompanyId} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, oemCompanyId: e.target.value })} placeholder="Select company" options={companies.map((c) => ({ value: c.companyId, label: c.name }))} required />
              <Input label="Customer name" value={invoiceDraft.customerName} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, customerName: e.target.value })} required />
              <Input label="Customer ref" value={invoiceDraft.customerRef} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, customerRef: e.target.value })} required />
              <Input label="Line item" value={invoiceDraft.lineItemDescription} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, lineItemDescription: e.target.value })} required />
              <Input label="Amount" type="number" min={0} value={invoiceDraft.amount} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, amount: e.target.value })} required />
              <Input label="Tax" type="number" min={0} value={invoiceDraft.tax} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, tax: e.target.value })} />
              <Input label="Due date" type="date" value={invoiceDraft.dueDate} onChange={(e) => setInvoiceDraft({ ...invoiceDraft, dueDate: e.target.value })} required />
              <div className="self-end"><Button type="submit" size="sm">Create invoice</Button></div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}

function ClockIcon() {
  return <CalendarClock className="h-4 w-4" aria-hidden />;
}

function noteError(detail: ServiceRequest) {
  if (detail.latitude == null || detail.longitude == null) {
    return (
      <p className="mt-2 flex items-center gap-1 text-[12px] text-warning-700">
        <MapPin className="h-3 w-3" aria-hidden /> This request has no GPS coordinates for nearby search.
      </p>
    );
  }
  return null;
}

function nextAdminStatus(status: string): string | null {
  const chain = ["submitted", "under_review", "assigned", "in_progress", "report_submitted", "completed"];
  const index = chain.indexOf(status);
  if (index < 0 || index >= chain.length - 1) return null;
  return chain[index + 1];
}
