"use client";

/** Engineer jobs console — only jobs assigned to the authenticated engineer. */

import { useCallback, useEffect, useState } from "react";
import { useBackendSession } from "@/lib/backend-session";
import { useBackendQuery } from "@/lib/use-backend";
import { useStore } from "@/lib/store";
import { useEngineerTickets } from "@/lib/session";
import {
  engineerApi,
  type Presence,
  type RepairReport,
  type ServiceRequest,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, StatCard } from "@/components/ui/card";
import { FileUpload, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, LoadingScreen } from "@/components/ui/states";
import { formatDate } from "@/lib/utils";
import { ENGINEER_WORKFLOW, statusLabel, statusTone } from "@/lib/service-status";

export default function EngineerJobsPage() {
  const { role, ready, subject } = useBackendSession();
  const { run, loading, error, setError } = useBackendQuery();
  const { effectiveRole } = useStore();
  /* Role switcher (preview) does not change the JWT — fall back to demo data. */
  const previewEngineer = effectiveRole === "engineer" && role !== "engineer";
  const { engineer: demoEngineer, active: demoActive } = useEngineerTickets();
  const { state } = useStore();
  const [jobs, setJobs] = useState<ServiceRequest[]>([]);
  const [presence, setPresence] = useState<Presence | null>(null);
  const [selected, setSelected] = useState<ServiceRequest | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [loc, setLoc] = useState({ latitude: "", longitude: "" });
  const [report, setReport] = useState({
    diagnosis: "",
    workPerformed: "",
    partsReplaced: "",
    finalRemarks: "",
    completionDetails: "",
  });
  const [photos, setPhotos] = useState<{ name: string; dataUrl: string }[]>([]);

  const load = useCallback(async () => {
    if (previewEngineer) {
      // Demo role switcher: backend JWT is not an engineer, so show the
      // locally seeded tickets for the previewed engineer instead.
      setJobs(
        demoActive.map((t) => ({
          requestId: t.ref,
          customerName: state.customers.find((c) => c.id === t.customerId)?.name ?? "—",
          city: t.location?.city ?? "—",
          status: t.status,
        })) as unknown as ServiceRequest[],
      );
      setPresence(
        demoEngineer
          ? ({ engineerUserId: demoEngineer.id, availability: demoEngineer.availability } as Presence)
          : null,
      );
      return;
    }
    const [j, p] = await Promise.all([
      run(() => engineerApi.myJobs()),
      run(() => engineerApi.myPresence()),
    ]);
    if (j) setJobs(j.jobs);
    if (p) setPresence(p);
  }, [run, previewEngineer, demoActive, demoEngineer, state.customers]);

  useEffect(() => {
    if (ready && (role === "engineer" || previewEngineer)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on console mount
      void load();
    }
  }, [ready, role, previewEngineer, load]);

  const openJob = async (requestId: string) => {
    const doc = await run(() => engineerApi.job(requestId));
    if (doc) setSelected(doc);
  };

  if (!ready) return <LoadingScreen label="Preparing your jobs…" />;
  if (role !== "engineer" && !previewEngineer) {
    return <ErrorState title="Engineer access required" description="This workspace is available to field engineers only." />;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">My Jobs</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Assigned to {subject ?? "you"} · status updates, GPS and repair reports are saved to the backend.
        </p>
      </div>

      {error && <ErrorState description={error} action={<Button onClick={() => setError(null)}>Dismiss</Button>} />}
      {loading && jobs.length === 0 && <LoadingScreen label="Loading assigned jobs…" />}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Active jobs" value={jobs.length} tone="brand" />
        <StatCard label="Availability" value={presence?.availability ?? "offline"} tone={presence?.availability === "available" ? "success" : "warning"} />
        <Card className="flex flex-col justify-between">
          <div>
            <p className="text-[12px] text-ink-muted">GPS location</p>
            <p className="text-[13px] font-medium text-ink">
              {presence?.latitude != null && presence?.longitude != null
                ? `${presence.latitude.toFixed(4)}, ${presence.longitude.toFixed(4)}`
                : "No location shared"}
            </p>
          </div>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { setFormError(null); setLocOpen(true); }}>Update GPS</Button>
            <Select
              aria-label="Availability"
              value={presence?.availability ?? "offline"}
              onChange={async (e) => {
                const updated = await run(() => engineerApi.updateAvailability(e.target.value));
                if (updated) setPresence(updated);
              }}
              options={["available", "busy", "offline"].map((s) => ({ value: s, label: s }))}
              className="w-28"
            />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card padded={false}>
          <div className="p-5"><CardHeader title="Assigned jobs" description="Only your own active jobs appear here." /></div>
          {jobs.length === 0 ? (
            <div className="px-5 pb-5"><EmptyState title="No active jobs" description="When an admin assigns a job it will appear here." /></div>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {jobs.map((j) => (
                <li key={j.requestId}>
                  <button
                    type="button"
                    onClick={() => void openJob(j.requestId)}
                    className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-left transition-colors hover:bg-surface-alt"
                  >
                    <span className="font-mono text-xs font-medium text-brand-700">{j.requestId}</span>
                    <span className="text-sm font-medium text-ink">{j.customerName}</span>
                    <span className="text-xs text-ink-muted">{j.city}</span>
                    <span className="ml-auto"><Badge tone={statusTone(j.status)}>{statusLabel(j.status)}</Badge></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          {!selected ? (
            <Card><EmptyState title="Select a job" description="Open a job to update its status or submit a repair report." /></Card>
          ) : (
            <>
              <Card>
                <CardHeader title={selected.requestId} description={`${selected.customerName} · ${selected.city}`} />
                <div className="space-y-2 text-[13px]">
                  <p><span className="text-ink-muted">Equipment:</span> {selected.inverterBrand} {selected.inverterModel}</p>
                  <p><span className="text-ink-muted">Address:</span> {selected.address}, {selected.state} {selected.pincode}</p>
                  <p><span className="text-ink-muted">Issue:</span> {selected.issueDescription}</p>
                  <p><span className="text-ink-muted">Phone:</span> {selected.customerPhone}</p>
                  <Badge tone={statusTone(selected.status)}>{statusLabel(selected.status)}</Badge>
                </div>
              </Card>

              <Card>
                <CardHeader title="Workflow" description="Each step is recorded with a timestamp and optional remarks." />
                <ol className="space-y-1.5">
                  {ENGINEER_WORKFLOW.map((step, i) => {
                    const currentIndex = ENGINEER_WORKFLOW.indexOf(selected.status as (typeof ENGINEER_WORKFLOW)[number]);
                    const done = currentIndex >= i && currentIndex >= 0;
                    return (
                      <li key={step} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] ${done ? "bg-success-50 text-success-700" : "bg-surface-alt text-ink-muted"}`}>
                        <span className="font-semibold">{i + 1}.</span> {statusLabel(step)}
                      </li>
                    );
                  })}
                </ol>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                  {nextEngineerStatuses(selected.status).map((next) => (
                    <Button
                      key={next}
                      size="sm"
                      variant={next === "unable_to_complete" ? "outline" : "primary"}
                      onClick={async () => {
                        const updated = await run(() => engineerApi.updateStatus(selected.requestId, next));
                        if (updated) { setSelected(updated); await load(); }
                      }}
                    >
                      {statusLabel(next)}
                    </Button>
                  ))}
                  <Button size="sm" variant="outline" onClick={() => { setFormError(null); setReportOpen(true); }}>
                    Repair report
                  </Button>
                </div>
              </Card>

              {selected.report && (
                <Card>
                  <CardHeader title="Submitted report" description={`Updated ${formatDate(selected.report.updatedAt)}`} />
                  <ReportBody report={selected.report} />
                </Card>
              )}

              <Card>
                <CardHeader title="Status history" />
                <ol className="space-y-1.5">
                  {selected.timeline.map((event, i) => (
                    <li key={i} className="rounded-lg bg-surface-alt px-3 py-2 text-[12px]">
                      {statusLabel(event.status)} · {formatDate(event.at)}
                      {event.remarks ? ` — ${event.remarks}` : ""}
                    </li>
                  ))}
                </ol>
              </Card>
            </>
          )}
        </div>
      </div>

      {/* GPS modal */}
      <Modal open={locOpen} onClose={() => setLocOpen(false)} title="Update GPS location" size="sm"
        footer={<><Button variant="outline" onClick={() => setLocOpen(false)}>Cancel</Button><Button form="gps-form" type="submit">Save location</Button></>}>
        <form id="gps-form" className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          const updated = await run(() => engineerApi.updateLocation(Number(loc.latitude), Number(loc.longitude)));
          if (updated) { setPresence(updated); setLocOpen(false); }
          else setFormError(error ?? "Invalid coordinates.");
        }}>
          {formError && <p className="rounded-lg bg-danger-50 px-3 py-2 text-[12px] text-danger-700">{formError}</p>}
          <Input label="Latitude" type="number" step="any" min={-90} max={90} value={loc.latitude} onChange={(e) => setLoc({ ...loc, latitude: e.target.value })} required />
          <Input label="Longitude" type="number" step="any" min={-180} max={180} value={loc.longitude} onChange={(e) => setLoc({ ...loc, longitude: e.target.value })} required />
          <p className="text-[11px] text-ink-faint">Locations older than the configured staleness window are excluded from assignment searches.</p>
        </form>
      </Modal>

      {/* Report modal */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Repair report" size="lg"
        footer={<><Button variant="outline" onClick={() => setReportOpen(false)}>Cancel</Button><Button form="report-form" type="submit">Submit report</Button></>}>
        {selected && (
          <form id="report-form" className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            const created = await run(() => engineerApi.submitReport(selected.requestId, {
              diagnosis: report.diagnosis.trim(),
              workPerformed: report.workPerformed.trim(),
              partsReplaced: report.partsReplaced.trim() || undefined,
              finalRemarks: report.finalRemarks.trim(),
              completionDetails: report.completionDetails.trim(),
              photos: photos.length ? photos : undefined,
            }));
            if (created) { setSelected(created); setReportOpen(false); setPhotos([]); await load(); }
            else setFormError(error ?? "Please complete all required fields.");
          }}>
            {formError && <p className="rounded-lg bg-danger-50 px-3 py-2 text-[12px] text-danger-700">{formError}</p>}
            <Textarea label="Problem diagnosis" value={report.diagnosis} onChange={(e) => setReport({ ...report, diagnosis: e.target.value })} rows={2} required />
            <Textarea label="Work performed" value={report.workPerformed} onChange={(e) => setReport({ ...report, workPerformed: e.target.value })} rows={2} required />
            <Input label="Parts replaced (optional)" value={report.partsReplaced} onChange={(e) => setReport({ ...report, partsReplaced: e.target.value })} />
            <Textarea label="Final remarks" value={report.finalRemarks} onChange={(e) => setReport({ ...report, finalRemarks: e.target.value })} rows={2} required />
            <Textarea label="Completion details" value={report.completionDetails} onChange={(e) => setReport({ ...report, completionDetails: e.target.value })} rows={2} required />
            <FileUpload label="Repair photos (max 5, 5 MB each)" accept="image/jpeg,image/png,image/webp,image/gif" multiple onFilesData={(files) => setPhotos(files.slice(0, 5))} />
            {photos.length > 0 && <p className="text-[11px] text-success-700">{photos.length} photo(s) ready to upload.</p>}
          </form>
        )}
      </Modal>
    </div>
  );
}

function ReportBody({ report }: { report: RepairReport }) {
  return (
    <div className="space-y-2 text-[13px]">
      <p><span className="text-ink-muted">Diagnosis:</span> {report.diagnosis}</p>
      <p><span className="text-ink-muted">Work:</span> {report.workPerformed}</p>
      {report.partsReplaced && <p><span className="text-ink-muted">Parts:</span> {report.partsReplaced}</p>}
      <p><span className="text-ink-muted">Remarks:</span> {report.finalRemarks}</p>
      <p><span className="text-ink-muted">Completion:</span> {report.completionDetails}</p>
      {report.photos.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {report.photos.map((p) => (
            <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="rounded-lg border border-line px-2 py-1 text-[12px] font-medium text-brand-700 hover:bg-brand-50">
              {p.name}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

/** Statuses an engineer can move to from the given status. */
function nextEngineerStatuses(status: string): string[] {
  switch (status) {
    case "assigned": return ["accepted", "unable_to_complete"];
    case "accepted": return ["on_the_way", "unable_to_complete"];
    case "on_the_way": return ["reached_location", "unable_to_complete"];
    case "reached_location": return ["work_in_progress", "unable_to_complete"];
    case "work_in_progress": return ["completed", "unable_to_complete"];
    default: return [];
  }
}
