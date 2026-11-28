"use client";

/** OEM service console — all data is scoped by the backend JWT company identity. */

import { useCallback, useEffect, useState } from "react";
import { useBackendSession } from "@/lib/backend-session";
import { useBackendQuery } from "@/lib/use-backend";
import { useStore } from "@/lib/store";
import {
  oemApi,
  type AmcPlan,
  type AmcRecord,
  type Invoice,
  type OemSummary,
  type RequestOverview,
  type ServicePrice,
  type ServiceRequest,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, StatCard, PageHeader } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, LoadingScreen } from "@/components/ui/states";
import { Tabs } from "@/components/ui/tabs";
import { Table, TBody, Td, THead, Tr } from "@/components/ui/table";
import { formatDate } from "@/lib/utils";
import { paymentTone, statusLabel, statusTone } from "@/lib/service-status";

type TabKey = "overview" | "requests" | "billing";

export default function OemServiceConsolePage() {
  const { role, oemCompanyId, ready } = useBackendSession();
  const { run, loading, error, setError } = useBackendQuery();
  const { state, effectiveRole } = useStore();
  /* Role switcher (preview) does not change the JWT — use demo data instead. */
  const previewOem =
    ["oem_admin", "oem_service_manager", "oem_service_executive"].includes(effectiveRole) &&
    role !== "oem";
  const [tab, setTab] = useState<TabKey>("overview");
  const [summary, setSummary] = useState<OemSummary | null>(null);
  const [overview, setOverview] = useState<RequestOverview[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [plans, setPlans] = useState<AmcPlan[]>([]);
  const [prices, setPrices] = useState<ServicePrice[]>([]);
  const [amcs, setAmcs] = useState<AmcRecord[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [detail, setDetail] = useState<ServiceRequest | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [amcOpen, setAmcOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [requestForm, setRequestForm] = useState({
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    inverterBrand: "",
    inverterModel: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    latitude: "",
    longitude: "",
    issueDescription: "",
  });
  const [invoiceForm, setInvoiceForm] = useState({
    customerRef: "",
    customerName: "",
    serviceRequestId: "",
    lineItemDescription: "",
    amount: "",
    tax: "0",
    dueDate: "",
  });
  const [amcForm, setAmcForm] = useState({
    customerRef: "",
    customerName: "",
    planId: "",
    startDate: "",
    endDate: "",
    price: "",
  });

  const load = useCallback(async () => {
    if (previewOem) {
      // Demo role switcher — backend JWT is not OEM, so show locally seeded
      // requests for the company instead of calling the scoped APIs.
      const company = state.partners.find((p) => p.id === "SP-01") ?? null;
      const requests = state.repairRequests.filter((r) => r.companyId === "SP-01");
      setOverview(
        requests.map((r) => ({
          requestId: r.ref,
          customerName: state.customers.find((c) => c.id === r.customerId)?.name ?? "—",
          city: r.contact.city,
          inverterBrand: r.inverter.brand,
          inverterModel: r.inverter.model ?? "",
          status: r.status,
          assignedEngineerId: null,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })) as RequestOverview[],
      );
      setRequests([]);
      const byStatus: Record<string, number> = {};
      requests.forEach((r) => (byStatus[r.status] = (byStatus[r.status] ?? 0) + 1));
      setSummary({
        oemCompanyId: "SP-01",
        totalRequests: requests.length,
        requestsByStatus: byStatus,
        activeRequests: requests.filter((r) => !["completed", "closed", "rejected"].includes(r.status)).length,
        completedRequests: requests.filter((r) => r.status === "completed").length,
        unableToCompleteRequests: 0,
        assignedJobs: 0,
        unassignedRequests: requests.length,
      } as OemSummary);
      setPlans([]);
      setPrices([]);
      setAmcs([]);
      setInvoices([]);
      void company;
      return;
    }
    const [s, o, r, pl, pr, amc, inv] = await Promise.all([
      run(() => oemApi.summary()),
      run(() => oemApi.overview(1, 50)),
      run(() => oemApi.requests({ limit: 50 })),
      run(() => oemApi.plans()),
      run(() => oemApi.prices()),
      run(() => oemApi.amcRecords()),
      run(() => oemApi.invoices()),
    ]);
    if (s) setSummary(s);
    if (o) setOverview(o.requests ?? []);
    if (r) setRequests(r.requests ?? []);
    if (pl) setPlans(pl.plans);
    if (pr) setPrices(pr.prices);
    if (amc) setAmcs(amc.records);
    if (inv) setInvoices(inv.invoices);
  }, [run, previewOem, state]);

  useEffect(() => {
    if (ready && (role === "oem" || previewOem)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- initial backend data fetch on console mount
      void load();
    }
  }, [ready, role, previewOem, load]);

  const openRequest = async (requestId: string) => {
    const doc = await run(() => oemApi.request(requestId));
    if (doc) setDetail(doc);
  };

  if (!ready) return <LoadingScreen label="Preparing service console…" />;
  if (role !== "oem" && !previewOem) {
    return <ErrorState title="OEM access required" description="This console is available to OEM partner accounts only." />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Service Console"
        description={`Company ${oemCompanyId ?? "—"} · all data is scoped to your organisation by the backend.`}
      />
      {error && <ErrorState description={error} action={<Button onClick={() => setError(null)}>Dismiss</Button>} />}

      <Tabs
        active={tab}
        onChange={(k) => setTab(k as TabKey)}
        tabs={[
          { key: "overview", label: "Overview" },
          { key: "requests", label: "Service Requests", count: overview.length },
          { key: "billing", label: "AMC & Billing" },
        ]}
      />

      {loading && !summary && <LoadingScreen label="Loading company data…" />}

      {tab === "overview" && summary && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="My requests" value={summary.totalRequests} icon={<ClipboardIcon />} tone="brand" />
            <StatCard label="Active" value={summary.activeRequests} icon={<ClockIcon />} tone="warning" />
            <StatCard label="Completed" value={summary.completedRequests} icon={<CheckIcon />} tone="success" />
            <StatCard label="Unable to complete" value={summary.unableToCompleteRequests} icon={<AlertIcon />} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard label="Assigned jobs" value={summary.assignedJobs} icon={<WrenchIcon />} />
            <StatCard label="Unassigned requests" value={summary.unassignedRequests} icon={<ClipboardIcon />} />
          </div>
          <Card>
            <CardHeader title="Requests by status" description="Your company only." />
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {Object.entries(summary.requestsByStatus).map(([status, count]) => (
                <div key={status} className="flex items-center justify-between rounded-lg border border-line bg-surface-alt px-3 py-2">
                  <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>
                  <span className="text-sm font-semibold">{count}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "requests" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => { setFormError(null); setCreateOpen(true); }}>
              <PlusIcon /> New service request
            </Button>
          </div>
          <Card padded={false}>
            <div className="p-5"><CardHeader title="My service requests" description="Only your company's requests are visible." /></div>
            {overview.length === 0 ? (
              <div className="px-5 pb-5"><EmptyState title="No requests yet" description="Create your first service request." /></div>
            ) : (
              <Table>
                <THead columns={[{ label: "Request" }, { label: "Customer" }, { label: "City" }, { label: "Assigned" }, { label: "Status" }, { label: "Created" }]} />
                <TBody>
                  {overview.map((r) => (
                    <Tr key={r.requestId} onClick={() => void openRequest(r.requestId)}>
                      <Td className="font-mono text-xs text-brand-700">{r.requestId}</Td>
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

          {detail && (
            <Card>
              <CardHeader title={detail.requestId} description={`${detail.customerName} · ${detail.city}`} />
              <div className="space-y-2 text-[13px]">
                <p><span className="text-ink-muted">Equipment:</span> {detail.inverterBrand} {detail.inverterModel}</p>
                <p><span className="text-ink-muted">Issue:</span> {detail.issueDescription}</p>
                <p><span className="text-ink-muted">Assigned engineer:</span> {detail.assignedEngineerName ?? detail.assignedEngineerId ?? "not assigned yet"}</p>
                <Badge tone={statusTone(detail.status)}>{statusLabel(detail.status)}</Badge>
              </div>
              {detail.report && (
                <div className="mt-4 rounded-lg border border-line bg-surface-alt p-3 text-[12px]">
                  <p className="font-semibold text-ink">Repair report</p>
                  <p className="mt-1 text-ink-muted">Diagnosis: {detail.report.diagnosis}</p>
                  <p className="text-ink-muted">Work: {detail.report.workPerformed}</p>
                  <p className="text-ink-muted">Remarks: {detail.report.finalRemarks}</p>
                  {detail.report.photos.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {detail.report.photos.map((p) => (
                        <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="text-brand-700 underline">{p.name}</a>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 text-[12px] font-semibold text-ink">Status history</p>
                <ol className="space-y-1.5">
                  {detail.timeline.map((event, i) => (
                    <li key={i} className="rounded-lg bg-surface-alt px-3 py-2 text-[12px]">
                      {statusLabel(event.status)} · {formatDate(event.at)}
                      {event.remarks ? ` — ${event.remarks}` : ""}
                    </li>
                  ))}
                </ol>
              </div>
            </Card>
          )}
        </div>
      )}

      {tab === "billing" && (
        <div className="space-y-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="AMC plans" description="Available plans from the platform catalogue." />
            {plans.map((p) => (
              <div key={p.planId} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-[12px]">
                <span className="truncate font-medium text-ink">{p.name}</span>
                <span className="text-ink-muted">₹{p.price} / {p.durationMonths}mo</span>
              </div>
            ))}
            {plans.length === 0 && <EmptyState title="No plans" description="Plans are managed by the platform admin." />}
            <div className="mt-4 border-t border-line pt-4">
              <Button size="sm" onClick={() => { setFormError(null); setAmcOpen(true); }}>Add customer AMC</Button>
            </div>
          </Card>

          <Card>
            <CardHeader title="Service pricing" description="Standard rates." />
            {prices.map((p) => (
              <div key={p.priceId} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-[12px]">
                <span className="truncate text-ink">{p.serviceType}</span>
                <span className="text-ink-muted">₹{p.price}</span>
              </div>
            ))}
            {prices.length === 0 && <EmptyState title="No prices" description="Pricing is managed by the platform admin." />}
          </Card>

          <Card padded={false} className="lg:col-span-2">
            <div className="p-5"><CardHeader title="My customer AMC records" description="Company-scoped contracts." /></div>
            {amcs.length === 0 ? (
              <div className="px-5 pb-5"><EmptyState title="No AMC records" description="Add a customer AMC using the button above." /></div>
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
          </Card>

          <Card padded={false} className="lg:col-span-2">
            <div className="p-5">
              <CardHeader
                title="My invoices"
                description="Payment status can be updated here."
                action={<Button size="sm" onClick={() => { setFormError(null); setInvoiceOpen(true); }}><PlusIcon /> New invoice</Button>}
              />
            </div>
            {invoices.length === 0 ? (
              <div className="px-5 pb-5"><EmptyState title="No invoices" description="Create an invoice for a service request or AMC." /></div>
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
                            const updated = await run(() => oemApi.setInvoiceStatus(inv.invoiceNumber, e.target.value));
                            if (updated) {
                              const result = await run(() => oemApi.invoices());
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
          </Card>
        </div>
      )}

      {/* -------- Create request -------- */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New service request" size="lg"
        footer={<><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="new-service-request" type="submit">Submit request</Button></>}>
        <form id="new-service-request" className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          setFormError(null);
          const body: Record<string, unknown> = {
            ...requestForm,
            customerName: requestForm.customerName.trim(),
            customerPhone: requestForm.customerPhone.trim(),
            inverterBrand: requestForm.inverterBrand.trim(),
            inverterModel: requestForm.inverterModel.trim(),
            address: requestForm.address.trim(),
            city: requestForm.city.trim(),
            state: requestForm.state.trim(),
            pincode: requestForm.pincode.trim(),
            issueDescription: requestForm.issueDescription.trim(),
          };
          if (!requestForm.latitude && !requestForm.longitude) {
            delete body.latitude; delete body.longitude;
          } else {
            body.latitude = Number(requestForm.latitude);
            body.longitude = Number(requestForm.longitude);
          }
          if (!requestForm.customerEmail) delete body.customerEmail;
          const created = await run(() => oemApi.createRequest(body as Parameters<typeof oemApi.createRequest>[0]));
          if (created) { setCreateOpen(false); await load(); }
          else setFormError(error ?? "Please check the highlighted fields.");
        }}>
          {formError && <p className="rounded-lg bg-danger-50 px-3 py-2 text-[12px] text-danger-700">{formError}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Customer name" value={requestForm.customerName} onChange={(e) => setRequestForm({ ...requestForm, customerName: e.target.value })} required />
            <Input label="Customer phone" value={requestForm.customerPhone} onChange={(e) => setRequestForm({ ...requestForm, customerPhone: e.target.value })} required />
            <Input label="Email (optional)" type="email" value={requestForm.customerEmail} onChange={(e) => setRequestForm({ ...requestForm, customerEmail: e.target.value })} />
            <Input label="Inverter brand" value={requestForm.inverterBrand} onChange={(e) => setRequestForm({ ...requestForm, inverterBrand: e.target.value })} required />
            <Input label="Inverter model" value={requestForm.inverterModel} onChange={(e) => setRequestForm({ ...requestForm, inverterModel: e.target.value })} required />
            <Input label="Pincode" value={requestForm.pincode} onChange={(e) => setRequestForm({ ...requestForm, pincode: e.target.value })} required />
          </div>
          <Input label="Full address" value={requestForm.address} onChange={(e) => setRequestForm({ ...requestForm, address: e.target.value })} required />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="City" value={requestForm.city} onChange={(e) => setRequestForm({ ...requestForm, city: e.target.value })} required />
            <Input label="State" value={requestForm.state} onChange={(e) => setRequestForm({ ...requestForm, state: e.target.value })} required />
            <Input label="Latitude (optional)" type="number" step="any" value={requestForm.latitude} onChange={(e) => setRequestForm({ ...requestForm, latitude: e.target.value })} />
            <Input label="Longitude (optional)" type="number" step="any" value={requestForm.longitude} onChange={(e) => setRequestForm({ ...requestForm, longitude: e.target.value })} />
          </div>
          <Textarea label="Issue description" value={requestForm.issueDescription} onChange={(e) => setRequestForm({ ...requestForm, issueDescription: e.target.value })} rows={3} required />
        </form>
      </Modal>

      {/* -------- Create AMC -------- */}
      <Modal open={amcOpen} onClose={() => setAmcOpen(false)} title="Add customer AMC" size="md"
        footer={<><Button variant="outline" onClick={() => setAmcOpen(false)}>Cancel</Button><Button form="new-amc" type="submit">Create</Button></>}>
        <form id="new-amc" className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          const created = await run(() => oemApi.createAmc({
            customerRef: amcForm.customerRef.trim(),
            customerName: amcForm.customerName.trim(),
            planId: amcForm.planId,
            startDate: amcForm.startDate,
            endDate: amcForm.endDate,
            price: Number(amcForm.price),
          }));
          if (created) { setAmcOpen(false); const result = await run(() => oemApi.amcRecords()); if (result) setAmcs(result.records); }
        }}>
          <Input label="Customer name" value={amcForm.customerName} onChange={(e) => setAmcForm({ ...amcForm, customerName: e.target.value })} required />
          <Input label="Customer reference" value={amcForm.customerRef} onChange={(e) => setAmcForm({ ...amcForm, customerRef: e.target.value })} required />
          <Select label="Plan" value={amcForm.planId} onChange={(e) => setAmcForm({ ...amcForm, planId: e.target.value })} placeholder="Select plan" options={plans.map((p) => ({ value: p.planId, label: p.name }))} required />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start date" type="date" value={amcForm.startDate} onChange={(e) => setAmcForm({ ...amcForm, startDate: e.target.value })} required />
            <Input label="End date" type="date" value={amcForm.endDate} onChange={(e) => setAmcForm({ ...amcForm, endDate: e.target.value })} required />
          </div>
          <Input label="Price" type="number" min={0} value={amcForm.price} onChange={(e) => setAmcForm({ ...amcForm, price: e.target.value })} required />
        </form>
      </Modal>

      {/* -------- Create invoice -------- */}
      <Modal open={invoiceOpen} onClose={() => setInvoiceOpen(false)} title="New invoice" size="md"
        footer={<><Button variant="outline" onClick={() => setInvoiceOpen(false)}>Cancel</Button><Button form="new-invoice" type="submit">Create invoice</Button></>}>
        <form id="new-invoice" className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          const amount = Number(invoiceForm.amount);
          const tax = Number(invoiceForm.tax);
          const created = await run(() => oemApi.createInvoice({
            customerRef: invoiceForm.customerRef.trim(),
            customerName: invoiceForm.customerName.trim(),
            serviceRequestId: invoiceForm.serviceRequestId || undefined,
            lineItemDescription: invoiceForm.lineItemDescription.trim(),
            amount, tax, totalAmount: amount + tax,
            dueDate: invoiceForm.dueDate,
          }));
          if (created) { setInvoiceOpen(false); const result = await run(() => oemApi.invoices()); if (result) setInvoices(result.invoices); }
        }}>
          <Input label="Customer name" value={invoiceForm.customerName} onChange={(e) => setInvoiceForm({ ...invoiceForm, customerName: e.target.value })} required />
          <Input label="Customer reference" value={invoiceForm.customerRef} onChange={(e) => setInvoiceForm({ ...invoiceForm, customerRef: e.target.value })} required />
          <Select label="Link service request (optional)" value={invoiceForm.serviceRequestId} onChange={(e) => setInvoiceForm({ ...invoiceForm, serviceRequestId: e.target.value })} placeholder="No request" options={requests.map((r) => ({ value: r.requestId, label: `${r.requestId} · ${r.customerName}` }))} />
          <Input label="Line item" value={invoiceForm.lineItemDescription} onChange={(e) => setInvoiceForm({ ...invoiceForm, lineItemDescription: e.target.value })} required />
          <div className="grid grid-cols-3 gap-3">
            <Input label="Amount" type="number" min={0} value={invoiceForm.amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, amount: e.target.value })} required />
            <Input label="Tax" type="number" min={0} value={invoiceForm.tax} onChange={(e) => setInvoiceForm({ ...invoiceForm, tax: e.target.value })} />
            <Input label="Due date" type="date" value={invoiceForm.dueDate} onChange={(e) => setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })} required />
          </div>
        </form>
      </Modal>
    </div>
  );
}

function ClipboardIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>; }
function ClockIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>; }
function CheckIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M5 12l5 5L20 7" /></svg>; }
function AlertIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="9" /><path d="M12 8v4m0 4h.01" /></svg>; }
function WrenchIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M14.7 6.3a4 4 0 105.6 5.6l-8.4 8.4a2.1 2.1 0 01-3-3l8.4-8.4z" /></svg>; }
function PlusIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 5v14M5 12h14" /></svg>; }
