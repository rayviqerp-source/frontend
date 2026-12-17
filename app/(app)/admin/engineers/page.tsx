"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileText, ShieldCheck } from "lucide-react";
import { useAdminBackend } from "@/lib/use-admin-backend";
import { useBackendQuery } from "@/lib/use-backend";
import {
  adminApi,
  type EngineerProfileView,
  type EngineerReviewDecision,
} from "@/lib/api";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, LoadingScreen, TableSkeleton } from "@/components/ui/states";
import { SearchInput, Table, TBody, Td, THead, Tr } from "@/components/ui/table";
import { PersonPhoto } from "@/components/ui/person-photo";
import { formatDate } from "@/lib/utils";

const STATUS_TONE: Record<string, Tone> = {
  unverified: "gray",
  pending: "amber",
  more_info_required: "blue",
  verified: "green",
  rejected: "red",
  suspended: "red",
};

const STATUS_LABEL: Record<string, string> = {
  unverified: "Not submitted",
  pending: "Pending review",
  more_info_required: "More info required",
  verified: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};

const STATUS_FILTERS = [
  { value: "pending", label: "Pending review" },
  { value: "verified", label: "Approved" },
  { value: "more_info_required", label: "More info required" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
];

export default function AdminEngineerApprovalsPage() {
  const { isAdminUi, adminSession, connecting, failed, backendReady } = useAdminBackend();
  const { run, error } = useBackendQuery();

  const [profiles, setProfiles] = useState<EngineerProfileView[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<EngineerProfileView | null>(null);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await run(() =>
      adminApi.engineerProfiles({ verificationStatus: statusFilter || undefined }),
    );
    setLoading(false);
    if (result) setProfiles(result.profiles);
  }, [run, statusFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial backend data fetch on mount
    if (adminSession) void load();
  }, [adminSession, load]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((profile) =>
      [profile.fullName, profile.city, profile.state, profile.phone, ...profile.skills]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [profiles, query]);

  const decide = async (decision: EngineerReviewDecision) => {
    if (!selected) return;
    setBusy(true);
    const updated = await run(() =>
      adminApi.reviewEngineer(selected.engineerUserId, decision, remarks.trim() || undefined),
    );
    setBusy(false);
    if (updated) {
      setSelected(updated);
      setRemarks("");
      await load();
    }
  };

  if (!backendReady) return <LoadingScreen label="Preparing control centre…" />;
  if (!isAdminUi) {
    return (
      <ErrorState
        title="Super Admin access required"
        description="Engineer approvals are a RAYVIQ platform-admin responsibility."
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

  const selectedStatus = selected?.verificationStatus ?? "";

  return (
    <div>
      <PageHeader
        title="Engineer approvals"
        description="Review engineers who want to join the RAYVIQ network. Only approved engineers can be assigned OEM jobs or customer bookings."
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
          placeholder="Search name, city, phone or skill…"
          className="w-full sm:w-80"
        />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          placeholder="All verification states"
          options={STATUS_FILTERS}
          className="w-56"
        />
        <span className="ml-auto pb-1 text-[11px] text-ink-faint">{rows.length} engineers</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        {loading && rows.length === 0 ? (
          <TableSkeleton rows={6} cols={7} />
        ) : rows.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={<ShieldCheck className="h-5 w-5" />}
              title="No engineers in this queue"
              description="Engineers appear here after submitting their onboarding profile."
            />
          </div>
        ) : (
          <Table>
            <THead
              columns={[
                { label: "Engineer" },
                { label: "Mobile" },
                { label: "Location" },
                { label: "Skills" },
                { label: "Experience" },
                { label: "Documents" },
                { label: "Registered" },
                { label: "Verification" },
                { label: "Actions" },
              ]}
            />
            <TBody>
              {rows.map((profile) => (
                <Tr key={profile.engineerUserId}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <PersonPhoto
                        id={profile.engineerUserId}
                        name={profile.fullName}
                        src={profile.photoUrl}
                        className="h-8 w-8 rounded-full bg-brand-600"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-ink">{profile.fullName}</p>
                        <p className="truncate font-mono text-[10px] text-ink-faint">{profile.engineerUserId}</p>
                      </div>
                    </div>
                  </Td>
                  <Td className="text-xs">{profile.phone}</Td>
                  <Td className="text-xs">
                    {profile.city}
                    {profile.state ? <span className="block text-[10px] text-ink-faint">{profile.state}</span> : null}
                  </Td>
                  <Td className="max-w-40 truncate text-xs">{profile.skills.join(", ") || "—"}</Td>
                  <Td className="text-xs">{profile.experienceYears ? `${profile.experienceYears} yrs` : "—"}</Td>
                  <Td className="text-xs">{profile.documents.length} files</Td>
                  <Td className="whitespace-nowrap text-xs text-ink-muted">
                    {formatDate(profile.submittedAt ?? profile.createdAt)}
                  </Td>
                  <Td>
                    <Badge tone={STATUS_TONE[profile.verificationStatus] ?? "gray"} dot>
                      {STATUS_LABEL[profile.verificationStatus] ?? profile.verificationStatus}
                    </Badge>
                  </Td>
                  <Td>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelected(profile);
                        setRemarks("");
                      }}
                    >
                      View details
                    </Button>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.fullName} · ${selected.engineerUserId}` : "Engineer profile"}
        description="Complete onboarding profile and verification documents."
        size="xl"
        footer={
          selected ? (
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              {selectedStatus === "suspended" ? (
                <Button loading={busy} onClick={() => void decide("reinstated")}>
                  Reinstate engineer
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    loading={busy}
                    onClick={() => void decide("more_info")}
                    disabled={!remarks.trim()}
                    title="Add remarks first"
                  >
                    Request more documents
                  </Button>
                  <Button
                    variant="danger"
                    loading={busy}
                    onClick={() => void decide("rejected")}
                    disabled={!remarks.trim()}
                    title="Add remarks first"
                  >
                    Reject
                  </Button>
                  {selectedStatus === "verified" ? (
                    <Button
                      variant="outline"
                      loading={busy}
                      onClick={() => void decide("suspended")}
                      disabled={!remarks.trim()}
                      title="Add remarks first"
                    >
                      Suspend
                    </Button>
                  ) : (
                    <Button loading={busy} onClick={() => void decide("approved")}>
                      Approve engineer
                    </Button>
                  )}
                </>
              )}
            </div>
          ) : null
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              <PersonPhoto
                id={selected.engineerUserId}
                name={selected.fullName}
                src={selected.photoUrl}
                className="h-16 w-16 rounded-2xl bg-brand-600 text-lg"
              />
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-ink">{selected.fullName}</p>
                <p className="text-[13px] text-ink-muted">
                  {selected.phone}
                  {selected.email ? ` · ${selected.email}` : ""}
                </p>
                <p className="text-[12px] text-ink-faint">
                  {selected.city}
                  {selected.state ? `, ${selected.state}` : ""}
                  {selected.pincode ? ` · ${selected.pincode}` : ""}
                </p>
              </div>
              <Badge tone={STATUS_TONE[selected.verificationStatus] ?? "gray"} dot>
                {STATUS_LABEL[selected.verificationStatus] ?? selected.verificationStatus}
              </Badge>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <InfoTile label="Experience" value={selected.experienceYears ? `${selected.experienceYears} years` : "Not provided"} />
              <InfoTile label="Service radius" value={`${selected.serviceRadiusKm} km`} />
              <InfoTile label="Job capacity" value={`${selected.maxConcurrentJobs} concurrent jobs`} />
              <InfoTile label="Rating" value={selected.rating ? selected.rating.toFixed(1) : "No rating yet"} />
              <InfoTile label="Completed jobs" value={String(selected.completedJobs)} />
              <InfoTile label="Registered" value={formatDate(selected.submittedAt ?? selected.createdAt)} />
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Technical skills</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {selected.skills.length === 0 && <span className="text-[12px] text-ink-muted">None listed.</span>}
                {selected.skills.map((skill) => (
                  <Badge key={skill} tone="blue">{skill}</Badge>
                ))}
                {selected.brandsServiced.map((brand) => (
                  <Badge key={`brand-${brand}`} tone="violet">{brand}</Badge>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Uploaded documents</p>
              {selected.documents.length === 0 ? (
                <p className="mt-1 text-[12px] text-ink-muted">No documents uploaded.</p>
              ) : (
                <ul className="mt-1.5 divide-y divide-line rounded-lg border border-line">
                  {selected.documents.map((document) => (
                    <li key={`${document.name}-${document.url}`} className="flex items-center gap-2 px-3 py-2 text-[12px]">
                      <FileText className="h-3.5 w-3.5 text-ink-faint" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-ink">{document.name}</span>
                      <Badge tone="gray">{document.type.replace(/_/g, " ")}</Badge>
                      <a href={document.url} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                        View
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {selected.reviewedAt && (
              <p className="rounded-lg bg-surface-alt px-3 py-2 text-[12px] text-ink-muted">
                Last reviewed {formatDate(selected.reviewedAt)}
                {selected.reviewedBy ? ` by ${selected.reviewedBy}` : ""}
                {selected.reviewRemarks ? ` · ${selected.reviewRemarks}` : ""}
              </p>
            )}

            <Textarea
              label="Review remarks (required to reject, request documents or suspend)"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              placeholder="e.g. Upload the electrical safety certificate"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface-alt px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-ink-faint">{label}</p>
      <p className="mt-0.5 text-[13px] font-medium text-ink">{value}</p>
    </div>
  );
}
