"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Building2, FileText, Plus } from "lucide-react";
import { useAdminBackend } from "@/lib/use-admin-backend";
import { useBackendQuery } from "@/lib/use-backend";
import { adminApi, type AmcRecord, type OemCompany } from "@/lib/api";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, LoadingScreen, TableSkeleton } from "@/components/ui/states";
import { SearchInput, Table, TBody, Td, THead, Tr } from "@/components/ui/table";
import { formatDate, initials } from "@/lib/utils";

const VERIFICATION_TONE: Record<string, Tone> = {
  pending: "amber",
  approved: "green",
  rejected: "red",
  suspended: "red",
};

const VERIFICATION_LABEL: Record<string, string> = {
  pending: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};

const EMPTY_FORM = {
  name: "",
  contactPerson: "",
  email: "",
  phone: "",
  city: "",
  state: "",
  gstNumber: "",
  businessDetails: "",
};

export default function AdminOemPartnersPage() {
  const { isAdminUi, adminSession, connecting, failed, backendReady } = useAdminBackend();
  const { run, error } = useBackendQuery();

  const [companies, setCompanies] = useState<OemCompany[]>([]);
  const [amcRecords, setAmcRecords] = useState<AmcRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [verification, setVerification] = useState("");
  const [query, setQuery] = useState("");

  const [selected, setSelected] = useState<OemCompany | null>(null);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const [registerOpen, setRegisterOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("oem_admin");
  const [inviteToken, setInviteToken] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [companyResult, amcResult] = await Promise.all([
      run(() => adminApi.companies({ verificationStatus: verification || undefined })),
      run(() => adminApi.amcRecords()),
    ]);
    setLoading(false);
    if (companyResult) setCompanies(companyResult.companies);
    if (amcResult) setAmcRecords(amcResult.records);
  }, [run, verification]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial backend data fetch on mount
    if (adminSession) void load();
  }, [adminSession, load]);

  const amcByCompany = useMemo(() => {
    const map = new Map<string, { total: number; active: number }>();
    for (const record of amcRecords) {
      const entry = map.get(record.oemCompanyId) ?? { total: 0, active: 0 };
      entry.total += 1;
      if (record.status === "active") entry.active += 1;
      map.set(record.oemCompanyId, entry);
    }
    return map;
  }, [amcRecords]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter((company) =>
      [company.name, company.companyId, company.contactPerson, company.email, company.city, company.phone]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [companies, query]);

  const decide = async (decision: "approved" | "rejected" | "suspended") => {
    if (!selected) return;
    setBusy(true);
    const updated = await run(() => adminApi.verifyCompany(selected.companyId, decision, remarks.trim() || undefined));
    setBusy(false);
    if (updated) {
      setSelected(updated);
      setRemarks("");
      await load();
    }
  };

  const register = async () => {
    setBusy(true);
    const created = await run(() =>
      adminApi.createCompany({
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim() || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        city: form.city.trim() || undefined,
        state: form.state.trim() || undefined,
        gstNumber: form.gstNumber.trim() || undefined,
        businessDetails: form.businessDetails.trim() || undefined,
      }),
    );
    setBusy(false);
    if (created) {
      setRegisterOpen(false);
      setForm(EMPTY_FORM);
      await load();
    }
  };

  const invite = async () => {
    if (!selected) return;
    setBusy(true);
    const result = await run(() => adminApi.invite(selected.companyId, inviteEmail.trim(), inviteRole));
    setBusy(false);
    if (result) {
      setInviteToken(result.token);
      setInviteEmail("");
    }
  };

  if (!backendReady) return <LoadingScreen label="Preparing control centre…" />;
  if (!isAdminUi) {
    return (
      <ErrorState
        title="Super Admin access required"
        description="OEM partner onboarding is a RAYVIQ platform-admin responsibility."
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

  const selectedVerification = selected?.verificationStatus ?? "approved";

  return (
    <div>
      <PageHeader
        title="OEM partners"
        description="Solar companies and OEM vendors on RAYVIQ. Approved partners can sign in to their dashboard and raise service requests."
        actions={
          <Button onClick={() => setRegisterOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Register OEM
          </Button>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorState description={error} />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search company, contact, city or id…"
          className="w-full sm:w-80"
        />
        <Select
          value={verification}
          onChange={(e) => setVerification(e.target.value)}
          placeholder="All verification states"
          options={[
            { value: "approved", label: "Approved" },
            { value: "pending", label: "Pending review" },
            { value: "rejected", label: "Rejected" },
            { value: "suspended", label: "Suspended" },
          ]}
          className="w-56"
        />
        <span className="ml-auto pb-1 text-[11px] text-ink-faint">{rows.length} partners</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        {loading && rows.length === 0 ? (
          <TableSkeleton rows={5} cols={6} />
        ) : rows.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No OEM partners"
              description="Register the first OEM partner to start receiving service requests."
              action={<Button size="sm" onClick={() => setRegisterOpen(true)}>Register OEM</Button>}
            />
          </div>
        ) : (
          <Table>
            <THead
              columns={[
                { label: "Company" },
                { label: "Contact" },
                { label: "Location" },
                { label: "Registered" },
                { label: "AMC / subscription" },
                { label: "Verification" },
                { label: "Actions" },
              ]}
            />
            <TBody>
              {rows.map((company) => {
                const amc = amcByCompany.get(company.companyId);
                return (
                  <Tr key={company.companyId}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-[10px] font-bold text-white">
                          {initials(company.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-ink">{company.name}</p>
                          <p className="truncate font-mono text-[10px] text-ink-faint">{company.companyId}</p>
                        </div>
                      </div>
                    </Td>
                    <Td className="text-xs">
                      {company.contactPerson || "—"}
                      <span className="block text-[10px] text-ink-faint">{company.email || company.phone || ""}</span>
                    </Td>
                    <Td className="text-xs">
                      {company.city || "—"}
                      {company.state ? <span className="block text-[10px] text-ink-faint">{company.state}</span> : null}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-ink-muted">{formatDate(company.createdAt)}</Td>
                    <Td className="text-xs">
                      {amc ? (
                        <>
                          {amc.active} active
                          <span className="block text-[10px] text-ink-faint">{amc.total} AMC records</span>
                        </>
                      ) : (
                        <span className="text-ink-faint">No AMC</span>
                      )}
                    </Td>
                    <Td>
                      <Badge tone={VERIFICATION_TONE[company.verificationStatus ?? "approved"] ?? "gray"} dot>
                        {VERIFICATION_LABEL[company.verificationStatus ?? "approved"] ?? company.verificationStatus}
                      </Badge>
                      <span className="mt-1 block text-[10px] text-ink-faint">tenant: {company.status}</span>
                    </Td>
                    <Td>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelected(company);
                          setRemarks("");
                          setInviteToken(null);
                        }}
                      >
                        View details
                      </Button>
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </div>

      {/* ---------------- Company details / verification ---------------- */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.name} · ${selected.companyId}` : "OEM partner"}
        description="Company details, documents and onboarding decision."
        size="xl"
        footer={
          selected ? (
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              {selectedVerification === "approved" ? (
                <Button
                  variant="outline"
                  loading={busy}
                  onClick={() => void decide("suspended")}
                  disabled={!remarks.trim()}
                  title="Add remarks first"
                >
                  Suspend OEM
                </Button>
              ) : (
                <Button
                  variant="danger"
                  loading={busy}
                  onClick={() => void decide("rejected")}
                  disabled={!remarks.trim()}
                  title="Add remarks first"
                >
                  Reject OEM
                </Button>
              )}
              {selectedVerification !== "approved" && (
                <Button loading={busy} onClick={() => void decide("approved")}>
                  Approve OEM
                </Button>
              )}
            </div>
          ) : null
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid gap-2 sm:grid-cols-3">
              <InfoTile label="Contact person" value={selected.contactPerson || "Not provided"} />
              <InfoTile label="Email" value={selected.email || "Not provided"} />
              <InfoTile label="Mobile" value={selected.phone || "Not provided"} />
              <InfoTile label="Location" value={[selected.city, selected.state].filter(Boolean).join(", ") || "Not provided"} />
              <InfoTile label="GST number" value={selected.gstNumber || "Not provided"} />
              <InfoTile label="Registered" value={formatDate(selected.createdAt)} />
            </div>

            <div className="rounded-lg border border-line bg-surface-alt px-3 py-2">
              <p className="text-[10px] uppercase tracking-wide text-ink-faint">Business details</p>
              <p className="mt-0.5 text-[13px] leading-5 text-ink">
                {selected.businessDetails || "No business details recorded."}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Documents</p>
              {(selected.documents ?? []).length === 0 ? (
                <p className="mt-1 text-[12px] text-ink-muted">No documents uploaded by this OEM.</p>
              ) : (
                <ul className="mt-1.5 divide-y divide-line rounded-lg border border-line">
                  {(selected.documents ?? []).map((document) => (
                    <li key={`${document.name}-${document.url}`} className="flex items-center gap-2 px-3 py-2 text-[12px]">
                      <FileText className="h-3.5 w-3.5 text-ink-faint" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-ink">{document.name}</span>
                      <Badge tone="gray">{document.type.replace(/_/g, " ")}</Badge>
                      <a href={document.url} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                        Review
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {selected.verifiedAt && (
              <p className="rounded-lg bg-surface-alt px-3 py-2 text-[12px] text-ink-muted">
                Last decision {formatDate(selected.verifiedAt)}
                {selected.verifiedBy ? ` by ${selected.verifiedBy}` : ""}
                {selected.verificationRemarks ? ` · ${selected.verificationRemarks}` : ""}
              </p>
            )}

            <div className="rounded-lg border border-line p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                Invite an OEM employee
              </p>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <Input
                  label="Work email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="min-w-56 flex-1"
                />
                <Select
                  label="Role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  options={[
                    { value: "oem_admin", label: "OEM Admin" },
                    { value: "oem_service_manager", label: "Service Manager" },
                    { value: "oem_service_executive", label: "Service Executive" },
                  ]}
                  className="w-48"
                />
                <Button
                  loading={busy}
                  disabled={!inviteEmail.trim() || selectedVerification !== "approved"}
                  title={selectedVerification !== "approved" ? "Approve the OEM first" : undefined}
                  onClick={() => void invite()}
                >
                  Generate invitation
                </Button>
              </div>
              {inviteToken && (
                <div className="mt-2 rounded-lg border border-success-100 bg-success-50 p-2.5">
                  <p className="text-[11px] font-medium text-success-700">Single-use token (expires in 7 days):</p>
                  <code className="mt-1 block break-all rounded bg-surface px-2 py-1 text-[11px] text-ink">{inviteToken}</code>
                </div>
              )}
            </div>

            <Textarea
              label="Decision remarks (required to reject or suspend)"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              placeholder="e.g. GST certificate does not match the registered name"
            />
          </div>
        )}
      </Modal>

      {/* ---------------- Register a new OEM ---------------- */}
      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register OEM partner"
        description="Admin-registered partners are approved immediately. Documents can be attached later by the OEM."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setRegisterOpen(false)}>Cancel</Button>
            <Button loading={busy} disabled={!form.name.trim()} onClick={() => void register()}>
              Register OEM
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Company name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="sm:col-span-2" />
          <Input label="Contact person" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="Mobile" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="GST number" value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} />
          <Input label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          <Input label="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          <Textarea label="Business details" value={form.businessDetails} onChange={(e) => setForm({ ...form, businessDetails: e.target.value })} rows={2} className="sm:col-span-2" />
        </div>
      </Modal>
    </div>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface-alt px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-ink-faint">{label}</p>
      <p className="mt-0.5 truncate text-[13px] font-medium text-ink">{value}</p>
    </div>
  );
}
