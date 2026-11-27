type Tone = "gray" | "blue" | "cyan" | "amber" | "violet" | "green" | "red" | "indigo";

/** Labels for the backend service-request status machine. */
export const SERVICE_STATUS_LABELS: Record<string, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  assigned: "Assigned",
  accepted: "Accepted",
  on_the_way: "On the way",
  reached_location: "Reached location",
  work_in_progress: "Work in progress",
  in_progress: "In progress",
  report_submitted: "Report submitted",
  completed: "Completed",
  unable_to_complete: "Unable to complete",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const STATUS_TONES: Record<string, Tone> = {
  submitted: "blue",
  under_review: "amber",
  assigned: "cyan",
  accepted: "indigo",
  on_the_way: "violet",
  reached_location: "violet",
  work_in_progress: "blue",
  in_progress: "blue",
  report_submitted: "cyan",
  completed: "green",
  unable_to_complete: "red",
  rejected: "red",
  cancelled: "gray",
};

export function statusLabel(status: string): string {
  return SERVICE_STATUS_LABELS[status] ?? status.replace(/_/g, " ");
}

export function statusTone(status: string): Tone {
  return STATUS_TONES[status] ?? "gray";
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  paid: "Paid",
  partially_paid: "Partially paid",
  cancelled: "Cancelled",
};

const PAYMENT_TONES: Record<string, Tone> = {
  pending: "amber",
  paid: "green",
  partially_paid: "blue",
  cancelled: "gray",
};

export function paymentTone(status: string): Tone {
  return PAYMENT_TONES[status] ?? "gray";
}

/** Engineer workflow steps shown in the job-detail progress list. */
export const ENGINEER_WORKFLOW = [
  "assigned",
  "accepted",
  "on_the_way",
  "reached_location",
  "work_in_progress",
  "completed",
] as const;
