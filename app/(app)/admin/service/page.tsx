"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, MapPin, Navigation, Wrench } from "lucide-react";
import { useAdminBackend } from "@/lib/use-admin-backend";
import { useBackendQuery } from "@/lib/use-backend";
import {
  adminApi,
  type RecommendedEngineer,
  type ServiceRequest,
} from "@/lib/api";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, LoadingScreen, TableSkeleton } from "@/components/ui/states";
import { Pagination, Table, TBody, Td, THead, Tr } from "@/components/ui/table";
import { formatDate } from "@/lib/utils";

/** Map the backend state machine onto the simple operational lifecycle. */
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

const PRIORITY_TONE: Record<string, Tone> = {
  low: "gray",
  medium: "blue",
  high: "amber",
  critical: "red",
};

const EQUIPMENT_LABEL: Record<string, string> = {
  inverter: "Inverter",
  battery: "Battery",
  solar_system: "Solar system",
  other: "Other",
};

const STATUS_OPTIONS = Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }));

export default function AdminServiceRequestsPage() {
  const { isAdminUi, adminSession, connecting, failed, backendReady } = useAdminBackend();
  const { run, error } = useBackendQuery();

  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");

  const [detail, setDetail] = useState<ServiceRequest | null>(null);
  const [candidates, setCandidates] = useState<RecommendedEngineer[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [assigningId, setAssigningId] = useState<string | null>(null);

  const [statusDraft, setStatusDraft] = useState("");
  const [statusRemarks, setStatusRemarks] = useState("");
  const [updating, setUpdating] = useState(false);

  const [tab, setTab] = useState<"requests" | "reports">("requests");
  const [reports, setReports] = useState<ServiceRequest[]>([]);
  const [reportFilter, setReportFilter] = useState("submitted");
  const [reportRemarks, setReportRemarks] = useState("");
  const [reviewing, setReviewing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await run(() =>
      adminApi.requests({
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        page,
        limit: 25,
      }),
    );
    setLoading(false);
    if (result) {
      setRequests(result.requests ?? []);
      setTotal(result.total);
      setTotalPages(Math.max(1, result.totalPages));
    }
  }, [run, statusFilter, priorityFilter, page]);

  const loadReports = useCallback(async () => {
    const result = await run(() =>
      adminApi.reports({ reviewStatus: reportFilter || undefined }),
    );
    if (result) setReports(result.requests ?? []);
  }, [run, reportFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial backend data fetch on mount
    if (adminSession) void load();
  }, [adminSession, load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch when the Reports tab is opened
    if (adminSession && tab === "reports") void loadReports();
  }, [adminSession, tab, loadReports]);

  const openRequest = async (requestId: string) => {
    const doc = await run(() => adminApi.request(requestId));
    if (doc) {
      setDetail(doc);
      setCandidates(null);
      setStatusDraft("");
      setStatusRemarks("");
    }
  };

  const findEngineers = async () => {
    if (!detail) return;
    setSearching(true);
    const result = await run(() => adminApi.recommended(detail.requestId, { limit: 8 }));
    setSearching(false);
    if (result) setCandidates(result.engineers);
  };

  const assign = async (engineerUserId: string) => {
    if (!detail) return;
    setAssigningId(engineerUserId);
    const updated = await run(() => adminApi.assign(detail.requestId, engineerUserId));
    setAssigningId(null);
    if (updated) {
      setDetail(updated);
      await load();
    }
  };

  const updateStatus = async () => {
    if (!detail || !statusDraft) return;
    setUpdating(true);
    const updated = await run(() => adminApi.setStatus(detail.requestId, statusDraft, statusRemarks.trim() || undefined));
    setUpdating(false);
    if (updated) {
      setDetail(updated);
      setStatusDraft("");
      setStatusRemarks("");
      await load();
    }
  };

  /** Forward the engineer's report to the OEM, or send it back for rework. */
  const reviewReport = async (decision: "forward" | "rework") => {
    if (!detail) return;
    setReviewing(true);
    const updated = await run(() =>
      adminApi.reviewReport(detail.requestId, decision, reportRemarks.trim() || undefined),
    );
    setReviewing(false);
    if (updated) {
      setDetail(updated);
      setReportRemarks("");
      await load();
      await loadReports();
    }
  };

  if (!backendReady) return <LoadingScreen label="Preparing control centre…" />;
  if (!isAdminUi) {
    return (
      <ErrorState
        title="Super Admin access required"
        description="Service request allocation is a RAYVIQ platform-admin responsibility."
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
    <div className="space-y-4">
      <PageHeader
        title="Service requests"
        description="Every OEM request in one queue. Open a request, find nearby suitable engineers and allocate the job."
      />

      {error && <ErrorState description={error} />}

      {/* Module tabs: live requests vs. engineer reports awaiting RAYVIQ review */}
      <div className="flex w-fit items-center gap-1 rounded-lg border border-line bg-surface p-1">
        {([
          ["requests", "Service requests"],
          ["reports", "Reports"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
              tab === key ? "bg-brand-600 text-white" : "text-ink-soft hover:bg-surface-alt"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "requests" && (
      <>
      <div className="flex flex-wrap items-end gap-2">
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          placeholder="All statuses"
          options={STATUS_OPTIONS}
          className="w-52"
          aria-label="Filter by status"
        />
        <Select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(1);
          }}
          placeholder="All priorities"
          options={[
            { value: "critical", label: "Critical" },
            { value: "high", label: "High" },
            { value: "medium", label: "Medium" },
            { value: "low", label: "Low" },
          ]}
          className="w-44"
          aria-label="Filter by priority"
        />
        <span className="ml-auto pb-1 text-[11px] text-ink-faint">{total} requests</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        {loading && requests.length === 0 ? (
          <TableSkeleton rows={6} cols={7} />
        ) : requests.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title="No service requests"
              description="OEM requests appear here as soon as a partner submits one."
            />
          </div>
        ) : (
          <>
            <Table>
              <THead
                columns={[
                  { label: "Request" },
                  { label: "OEM company" },
                  { label: "Customer / site" },
                  { label: "Location" },
                  { label: "Required service" },
                  { label: "Equipment" },
                  { label: "Priority" },
                  { label: "Requested" },
                  { label: "Assignment" },
                  { label: "Action" },
                ]}
              />
              <TBody>
                {requests.map((request) => (
                  <Tr key={request.requestId}>
                    <Td className="whitespace-nowrap font-mono text-xs font-medium text-brand-700">
                      {request.requestId}
                      <span className="mt-1 block">
                        <Badge tone={STATUS_TONE[request.status] ?? "gray"}>
                          {STATUS_LABEL[request.status] ?? request.status}
                        </Badge>
                      </span>
                    </Td>
                    <Td className="text-xs">
                      {request.oemCompanyName ?? request.oemCompanyId}
                    </Td>
                    <Td className="text-xs">{request.customerName}</Td>
                    <Td className="text-xs">
                      {request.city}
                      {request.state ? <span className="block text-[10px] text-ink-faint">{request.state}</span> : null}
                    </Td>
                    <Td className="max-w-56 truncate text-xs">{request.issueDescription}</Td>
                    <Td className="text-xs">{EQUIPMENT_LABEL[request.equipmentType ?? "inverter"]}</Td>
                    <Td>
                      <Badge tone={PRIORITY_TONE[request.priority ?? "medium"]}>
                        {request.priority ?? "medium"}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-ink-muted">{formatDate(request.createdAt)}</Td>
                    <Td className="text-xs">
                      {request.assignedEngineerName ?? request.assignedEngineerId ?? (
                        <span className="text-ink-faint">Unassigned</span>
                      )}
                    </Td>
                    <Td>
                      <Button size="sm" variant="outline" onClick={() => void openRequest(request.requestId)}>
                        View / Assign
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            {totalPages > 1 && (
              <Pagination
                page={page}
                totalPages={totalPages}
                total={total}
                onPage={setPage}
                pageSizeLabel="25 per page"
              />
            )}
          </>
        )}
      </div>
      </>
      )}

      {/* ---------------- Engineer reports awaiting OEM forwarding ---------------- */}
      {tab === "reports" && (
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          <div className="flex flex-wrap items-end gap-2 border-b border-line p-4">
            <Select
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value)}
              placeholder="All reports"
              options={[
                { value: "submitted", label: "Awaiting RAYVIQ review" },
                { value: "needs_rework", label: "Sent back for rework" },
                { value: "forwarded", label: "Forwarded to OEM" },
              ]}
              className="w-56"
              aria-label="Filter reports"
            />
            <span className="ml-auto pb-1 text-[11px] text-ink-faint">{reports.length} reports</span>
          </div>
          {reports.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={<ClipboardList className="h-5 w-5" />}
                title="No reports in this state"
                description="Engineer reports appear here after the engineer submits them from a job."
              />
            </div>
          ) : (
            <Table>
              <THead
                columns={[
                  { label: "Request" },
                  { label: "Engineer" },
                  { label: "Customer / site" },
                  { label: "Location" },
                  { label: "Submitted" },
                  { label: "Review" },
                  { label: "Action" },
                ]}
              />
              <TBody>
                {reports.map((request) => (
                  <Tr key={request.requestId}>
                    <Td className="whitespace-nowrap font-mono text-xs font-medium text-brand-700">
                      {request.requestId}
                    </Td>
                    <Td className="text-xs">
                      {request.report?.engineerUserId ?? request.assignedEngineerName ?? "—"}
                    </Td>
                    <Td className="text-xs">{request.customerName}</Td>
                    <Td className="text-xs">{request.city}</Td>
                    <Td className="whitespace-nowrap text-xs text-ink-muted">
                      {request.report?.submittedAt ? formatDate(request.report.submittedAt) : "—"}
                    </Td>
                    <Td>
                      <Badge
                        tone={
                          request.report?.reviewStatus === "forwarded"
                            ? "green"
                            : request.report?.reviewStatus === "needs_rework"
                              ? "red"
                              : "amber"
                        }
                        dot
                      >
                        {(request.report?.reviewStatus ?? "submitted").replace(/_/g, " ")}
                      </Badge>
                    </Td>
                    <Td>
                      <Button size="sm" variant="outline" onClick={() => void openRequest(request.requestId)}>
                        Review
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </div>
      )}

      {/* ---------------- Request detail + allocation ---------------- */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Service request ${detail.requestId}` : "Service request"}
        description="Complete request details, timeline and engineer allocation."
        size="xl"
      >
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[detail.status] ?? "gray"} dot>
                {STATUS_LABEL[detail.status] ?? detail.status}
              </Badge>
              <Badge tone={PRIORITY_TONE[detail.priority ?? "medium"]}>{detail.priority ?? "medium"} priority</Badge>
              <span className="text-[11px] text-ink-faint">Raised {formatDate(detail.createdAt)}</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <InfoTile label="OEM company" value={detail.oemCompanyName ?? detail.oemCompanyId} />
              <InfoTile label="Customer / site" value={detail.customerName} />
              <InfoTile label="Contact" value={[detail.customerPhone, detail.customerEmail].filter(Boolean).join(" · ")} />
              <InfoTile label="Equipment" value={`${EQUIPMENT_LABEL[detail.equipmentType ?? "inverter"]} · ${detail.inverterBrand} ${detail.inverterModel ?? ""}`.trim()} />
              <InfoTile label="Preferred date" value={detail.preferredServiceDate ? formatDate(detail.preferredServiceDate) : "Not specified"} />
              <InfoTile
                label="Assigned engineer"
                value={detail.assignedEngineerName ?? detail.assignedEngineerId ?? "Not assigned"}
              />
            </div>

            <div className="rounded-lg border border-line bg-surface-alt px-3 py-2">
              <p className="text-[10px] uppercase tracking-wide text-ink-faint">Service address</p>
              <p className="mt-0.5 text-[13px] leading-5 text-ink">
                {detail.address}, {detail.city}
                {detail.state ? `, ${detail.state}` : ""} {detail.pincode ?? ""}
              </p>
              {detail.latitude != null && detail.longitude != null ? (
                <a
                  href={`https://www.google.com/maps?q=${detail.latitude},${detail.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-brand-700"
                >
                  <MapPin className="h-3 w-3" aria-hidden /> {detail.latitude}, {detail.longitude} · Open in Maps
                </a>
              ) : (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-ink-faint">
                  <MapPin className="h-3 w-3" aria-hidden /> No GPS coordinates saved for this request.
                </p>
              )}
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Reported problem</p>
              <p className="mt-1 text-[13px] leading-5 text-ink">{detail.issueDescription}</p>
              {(detail.requiredSkills ?? []).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {detail.requiredSkills?.map((skill) => (
                    <Badge key={skill} tone="blue">{skill}</Badge>
                  ))}
                </div>
              )}
            </div>

            {(detail.attachments ?? []).length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Uploaded media</p>
                <ul className="mt-1 flex flex-wrap gap-2">
                  {detail.attachments.map((attachment) => (
                    <li key={attachment}>
                      <a href={attachment} target="_blank" rel="noreferrer" className="text-[12px] text-brand-700 underline">
                        Attachment
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* ---------------- Nearby engineer allocation ---------------- */}
            <div className="rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[13px] font-semibold text-ink">Find nearby engineers</p>
                  <p className="text-[11px] text-ink-muted">
                    Ranked by distance, skills, availability and workload from the live engineer database.
                  </p>
                </div>
                <Button size="sm" loading={searching} onClick={() => void findEngineers()}>
                  <Navigation className="h-3.5 w-3.5" aria-hidden /> Find Nearby Engineers
                </Button>
              </div>

              {candidates !== null && (
                <div className="mt-3">
                  {candidates.length === 0 ? (
                    <p className="rounded-lg bg-surface-alt px-3 py-2 text-[12px] text-ink-muted">
                      No available engineer matches this location and skills right now. Ask an engineer to
                      update their GPS and availability, then search again.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {candidates.map((candidate) => (
                        <li
                          key={candidate.engineerUserId}
                          className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-alt px-3 py-2"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
                            {candidate.engineerUserId.slice(-2)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-ink">
                              {candidate.engineerUserId}
                              <span className="ml-2 text-[11px] font-normal text-ink-faint">
                                {candidate.verificationStatus}
                              </span>
                            </span>
                            <span className="block text-[11px] text-ink-muted">
                              {candidate.distanceAvailable
                                ? `${candidate.distanceKm} km away`
                                : "Precise distance unavailable (no GPS)"}
                              {" · "}
                              {candidate.matchedSkills.length > 0
                                ? `Skills: ${candidate.matchedSkills.join(", ")}`
                                : "No matching skill on file"}
                              {" · "}
                              {candidate.activeJobs}/{candidate.maxConcurrentJobs} jobs
                            </span>
                          </span>
                          <span className="text-[11px] font-semibold text-brand-700">score {candidate.score}</span>
                          <Button
                            size="sm"
                            loading={assigningId === candidate.engineerUserId}
                            disabled={candidate.atCapacity}
                            title={candidate.atCapacity ? "Engineer is at capacity" : undefined}
                            onClick={() => void assign(candidate.engineerUserId)}
                          >
                            Assign Engineer
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* ---------------- Status control ---------------- */}
            <div className="rounded-xl border border-line p-3">
              <p className="text-[13px] font-semibold text-ink">Update request status</p>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <Select
                  label="Move to"
                  value={statusDraft}
                  onChange={(e) => setStatusDraft(e.target.value)}
                  placeholder="Choose a status"
                  options={STATUS_OPTIONS}
                  className="w-52"
                />
                <Textarea
                  label="Remarks (optional)"
                  value={statusRemarks}
                  onChange={(e) => setStatusRemarks(e.target.value)}
                  rows={1}
                  className="min-w-56 flex-1"
                />
                <Button loading={updating} disabled={!statusDraft} onClick={() => void updateStatus()}>
                  Update
                </Button>
              </div>
              <p className="mt-1 text-[10px] text-ink-faint">
                The server enforces the allowed status transitions; illegal moves are rejected.
              </p>
            </div>

            {/* ---------------- Timeline ---------------- */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Status history</p>
              <ol className="mt-1.5 space-y-1.5">
                {detail.timeline.map((event, index) => (
                  <li key={index} className="rounded-lg border border-line px-3 py-2 text-[12px]">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge tone={STATUS_TONE[event.status] ?? "gray"}>
                        {event.fromStatus
                          ? `${STATUS_LABEL[event.fromStatus] ?? event.fromStatus} → ${STATUS_LABEL[event.status] ?? event.status}`
                          : STATUS_LABEL[event.status] ?? event.status}
                      </Badge>
                      <span className="text-ink-faint">{formatDate(event.at)}</span>
                    </p>
                    <p className="mt-0.5 text-ink-muted">
                      By {event.actor} ({event.actorRole})
                      {event.remarks ? ` · ${event.remarks}` : ""}
                    </p>
                  </li>
                ))}
                {detail.timeline.length === 0 && <li className="text-[12px] text-ink-muted">No events yet.</li>}
              </ol>
            </div>

            {detail.report && (
              <div className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="flex items-center gap-1 text-[13px] font-semibold text-ink">
                    <Wrench className="h-3.5 w-3.5" aria-hidden /> Engineer report
                  </p>
                  <Badge
                    tone={
                      detail.report.reviewStatus === "forwarded"
                        ? "green"
                        : detail.report.reviewStatus === "needs_rework"
                          ? "red"
                          : "amber"
                    }
                    dot
                  >
                    {(detail.report.reviewStatus ?? "submitted").replace(/_/g, " ")}
                  </Badge>
                  <span className="text-[11px] text-ink-faint">
                    {detail.report.submittedAt ? formatDate(detail.report.submittedAt) : ""}
                  </span>
                </div>
                <div className="mt-2 grid gap-1 text-[12px]">
                  <p className="text-ink-muted"><strong className="font-medium text-ink">Diagnosis:</strong> {detail.report.diagnosis}</p>
                  <p className="text-ink-muted"><strong className="font-medium text-ink">Work performed:</strong> {detail.report.workPerformed}</p>
                  {detail.report.partsReplaced ? (
                    <p className="text-ink-muted"><strong className="font-medium text-ink">Parts replaced:</strong> {detail.report.partsReplaced}</p>
                  ) : null}
                  {detail.report.completionDetails ? (
                    <p className="text-ink-muted"><strong className="font-medium text-ink">Completion:</strong> {detail.report.completionDetails}</p>
                  ) : null}
                  {detail.report.finalRemarks ? (
                    <p className="text-ink-muted"><strong className="font-medium text-ink">Final remarks:</strong> {detail.report.finalRemarks}</p>
                  ) : null}
                  {(detail.report.photos ?? []).length > 0 && (
                    <p className="flex flex-wrap gap-2">
                      {detail.report.photos.map((photo) => (
                        <a key={photo.url} href={photo.url} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                          {photo.name}
                        </a>
                      ))}
                    </p>
                  )}
                </div>

                {detail.report.reviewStatus !== "forwarded" && (
                  <div className="mt-3 border-t border-line pt-3">
                    <Textarea
                      label="Review remarks (required to send back)"
                      value={reportRemarks}
                      onChange={(e) => setReportRemarks(e.target.value)}
                      rows={2}
                      placeholder="e.g. Add the serial number photo and the measured output values"
                    />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        loading={reviewing}
                        disabled={!reportRemarks.trim()}
                        onClick={() => void reviewReport("rework")}
                      >
                        Send back for rework
                      </Button>
                      <Button loading={reviewing} onClick={() => void reviewReport("forward")}>
                        Forward to OEM
                      </Button>
                    </div>
                    <p className="mt-1 text-[10px] text-ink-faint">
                      OEM ko report sirf forward karne ke baad dikhti hai.
                    </p>
                  </div>
                )}
              </div>
            )}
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
      <p className="mt-0.5 truncate text-[13px] font-medium text-ink">{value}</p>
    </div>
  );
}
