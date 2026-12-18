/**
 * Centralized backend API client.
 *
 * NEXT_PUBLIC_API_URL must include the backend's /api prefix, e.g.
 * http://localhost:4000/api. All workspace calls send the JWT access token
 * stored at login; refresh tokens are never sent as bearer credentials.
 */
const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");

const TOKEN_KEY = "rayviq.accessToken";
const REFRESH_KEY = "rayviq.refreshToken";

export interface WorkspaceSession {
  token: string;
  refreshToken: string;
  user: {
    subject: string;
    role: string;
    name: string;
    email?: string;
    platformRole?: string;
    company?: string | null;
    customerId?: string | null;
    oemCompanyId?: string | null;
  };
}

/** RFC 7807 problem details returned by the backend. */
export class ApiError extends Error {
  status: number;
  code?: string;
  errors?: Record<string, string>;
  constructor(status: number, detail: string, code?: string, errors?: Record<string, string>) {
    super(detail || `Request failed (${status}).`);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

export function saveWorkspaceSession(session: WorkspaceSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, session.token);
  window.localStorage.setItem(REFRESH_KEY, session.refreshToken);
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(REFRESH_KEY);
}

export function clearWorkspaceSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
}

/** Decoded JWT claims (client-side only — never used for authorization). */
export interface JwtClaims {
  sub: string;
  role: "customer" | "engineer" | "vendor" | "oem" | "admin";
  name: string;
  typ?: "access" | "refresh";
  platformRole?: string;
  company?: string;
  customerId?: string;
  companyId?: string;
  oemCompanyId?: string;
  exp?: number;
}

export function decodeToken(token: string): JwtClaims | null {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = part + "=".repeat((4 - (part.length % 4)) % 4);
    return JSON.parse(decodeURIComponent(escape(atob(padded)))) as JwtClaims;
  } catch {
    return null;
  }
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** Public endpoints (auth, health, repair directory, assistant) skip the bearer header. */
  public?: boolean;
}

/** Single fetch wrapper with structured error handling. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!API_BASE) throw new ApiError(0, "Backend is not configured (NEXT_PUBLIC_API_URL).");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (!options.public) {
    const token = getAccessToken();
    if (!token) throw new ApiError(401, "Your session has expired. Please sign in again.");
    headers.Authorization = `Bearer ${token}`;
  }
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
  } catch {
    throw new ApiError(0, "Cannot reach the backend. Check that the API server is running.");
  }
  const data = (await response.json().catch(() => ({}))) as T & {
    detail?: string;
    code?: string;
    errors?: Record<string, string>;
  };
  if (!response.ok) {
    if (response.status === 401 && !options.public) clearWorkspaceSession();
    throw new ApiError(response.status, data.detail ?? `Request failed (${response.status}).`, data.code, data.errors);
  }
  return data;
}

/** Try to renew an expired access token using the stored refresh token. */
export async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken || !API_BASE) return false;
  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!response.ok) return false;
    const data = (await response.json()) as { token: string };
    window.localStorage.setItem(TOKEN_KEY, data.token);
    return true;
  } catch {
    return false;
  }
}

/* ---------------- Authentication ---------------- */

export async function loginWithPassword(email: string, password: string): Promise<WorkspaceSession | null> {
  if (!API_BASE) return null;
  const response = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: email, password }),
  });
  if (response.status === 401) return null;
  const data = (await response.json().catch(() => ({}))) as WorkspaceSession & { detail?: string };
  if (!response.ok) throw new Error(data.detail ?? `Sign-in failed (${response.status}).`);
  saveWorkspaceSession(data);
  return data;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role: string;
  company: string;
  phone: string;
  city?: string;
  state?: string;
  invitationToken?: string;
}

export async function registerAccount(input: RegisterInput): Promise<WorkspaceSession> {
  if (!API_BASE) throw new Error("Registration needs the backend configured (NEXT_PUBLIC_API_URL).");
  const response = await fetch(`${API_BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await response.json().catch(() => ({}))) as WorkspaceSession & {
    detail?: string;
    errors?: Record<string, string>;
  };
  if (!response.ok) {
    const fields = data.errors ? ` (${Object.keys(data.errors).join(", ")})` : "";
    throw new Error(data.detail ? `${data.detail}${fields}` : `Registration failed (${response.status}).`);
  }
  saveWorkspaceSession(data);
  return data;
}

export interface GoogleSignInResult {
  token: string;
  refreshToken: string;
  user: { subject: string; role: string; name: string };
  profile: { email: string; name: string };
}

export async function googleSignIn(idToken: string): Promise<GoogleSignInResult> {
  return apiRequest<GoogleSignInResult>("/auth/google", {
    method: "POST",
    body: { idToken },
    public: true,
  });
}

export async function uploadCompanyLogo(input: {
  name: string;
  dataUrl: string;
  partnerId: string;
}): Promise<string> {
  if (!API_BASE) return input.dataUrl;
  try {
    const data = await apiRequest<{ logoUrl: string }>("/uploads/logo", { method: "POST", body: input });
    return data.logoUrl;
  } catch {
    return input.dataUrl;
  }
}

export async function sendAssistantMessage(input: {
  message: string;
  history: { role: "user" | "assistant"; text: string }[];
  role?: string;
}): Promise<string> {
  const data = await apiRequest<{ reply: string }>("/assistant/message", {
    method: "POST",
    body: input,
    public: true,
  });
  return data.reply;
}

/** Authenticated copilot message — role and data context come from the JWT. */
export async function askCopilot(input: {
  message: string;
  history: { role: "user" | "assistant"; text: string }[];
}): Promise<{ reply: string; role: string }> {
  // A stale tab can lose the access token while keeping a valid refresh token.
  if (!getAccessToken()) await refreshAccessToken();
  return apiRequest<{ reply: string; role: string }>("/assistant/ask", {
    method: "POST",
    body: input,
  });
}

/* ---------------- AI Copilot conversations ---------------- */

export interface CopilotMessage {
  id?: string;
  role: "user" | "assistant";
  text: string;
  at: string;
}

export interface Conversation {
  conversationId: string;
  title: string;
  messages: CopilotMessage[];
  createdAt: string;
  updatedAt: string;
}

export const conversationApi = {
  list: () => apiRequest<{ count: number; conversations: Conversation[] }>("/conversations"),
  get: (id: string) => apiRequest<Conversation>(`/conversations/${encodeURIComponent(id)}`),
  create: (title: string) =>
    apiRequest<Conversation>("/conversations", { method: "POST", body: { title } }),
  append: (id: string, messages: { role: "user" | "assistant"; text: string }[]) =>
    apiRequest<Conversation>(`/conversations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { messages },
    }),
  remove: (id: string) =>
    apiRequest<{ ok: boolean }>(`/conversations/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

/* ---------------- Domain types ---------------- */

export interface TimelineEvent {
  at: string;
  fromStatus: string | null;
  status: string;
  remarks?: string;
  actor: string;
  actorUserId?: string;
  actorRole: string;
}

export interface RepairReport {
  engineerUserId: string;
  diagnosis: string;
  workPerformed: string;
  partsReplaced: string;
  finalRemarks: string;
  completionDetails: string;
  photos: { name: string; url: string }[];
  submittedAt: string;
  updatedAt: string;
  /** RAYVIQ review before the OEM receives the report. */
  reviewStatus?: "submitted" | "forwarded" | "needs_rework" | "approved";
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
  forwardedAt?: string;
}

export type ServicePriority = "low" | "medium" | "high" | "critical";
export type EquipmentType = "inverter" | "battery" | "solar_system" | "other";

export interface ServiceRequest {
  requestId: string;
  oemCompanyId: string;
  oemCompanyName?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  inverterBrand: string;
  inverterModel?: string;
  address: string;
  city: string;
  state?: string;
  pincode?: string;
  latitude?: number;
  longitude?: number;
  issueDescription: string;
  attachments: string[];
  equipmentType?: EquipmentType;
  priority?: ServicePriority;
  requiredSkills?: string[];
  preferredServiceDate?: string | null;
  status: string;
  timeline: TimelineEvent[];
  createdBy: string;
  assignedEngineerId: string | null;
  assignedEngineerName?: string | null;
  assignedBy: string | null;
  assignedAt: string | null;
  assignmentHistory: {
    engineerUserId: string;
    previousEngineerUserId?: string;
    assignedBy: string;
    assignedAt: string;
    action: string;
  }[];
  report: RepairReport | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequestOverview {
  requestId: string;
  customerName: string;
  city: string;
  inverterBrand: string;
  inverterModel: string;
  status: string;
  priority?: ServicePriority;
  oemCompanyName?: string | null;
  assignedEngineerId: string | null;
  assignedEngineerName?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Engineer onboarding profile reviewed by the Super Admin. */
export interface EngineerProfileView {
  engineerUserId: string;
  fullName: string;
  phone: string;
  email?: string;
  photoUrl?: string;
  experienceYears: number;
  city: string;
  state: string;
  pincode?: string;
  skills: string[];
  brandsServiced: string[];
  productExpertise: string[];
  serviceRadiusKm: number;
  maxConcurrentJobs: number;
  documents: { type: string; name: string; url: string; uploadedAt: string }[];
  verificationStatus:
    | "unverified"
    | "pending"
    | "more_info_required"
    | "verified"
    | "rejected"
    | "suspended";
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy?: string;
  reviewRemarks?: string;
  rating: number;
  completedJobs: number;
  createdAt: string;
  updatedAt: string;
}

export type EngineerReviewDecision =
  | "approved"
  | "rejected"
  | "more_info"
  | "suspended"
  | "reinstated";

/** Ranked matching result (skills / availability / workload / distance). */
export interface RecommendedEngineer {
  engineerUserId: string;
  score: number;
  skillMatch: "matched" | "no_match" | "unknown";
  matchedSkills: string[];
  distanceKm: number | null;
  distanceAvailable: boolean;
  cityMatch: boolean;
  radiusKm: number;
  withinRadius: boolean;
  availability: "available" | "busy" | "offline";
  locationUpdatedAt: string | null;
  activeJobs: number;
  maxConcurrentJobs: number;
  atCapacity: boolean;
  verificationStatus: string;
  reasons: string[];
}

/** Distance-search result enriched with the engineer's identity and load. */
export interface NearestEngineer {
  engineerUserId: string;
  distanceKm: number;
  availability: string;
  locationUpdatedAt: string;
  name: string;
  city: string | null;
  state: string | null;
  skills: string[];
  brandsServiced: string[];
  rating: number;
  completedJobs: number;
  verificationStatus: string;
  activeJobs: number;
  maxConcurrentJobs: number;
}

export interface Paged<T> {
  count: number;
  total: number;
  page: number;
  totalPages: number;
  [key: string]: unknown;
  requests?: T[];
  jobs?: T[];
  invoices?: T[];
}

export interface AdminSummary {
  totalOemCompanies: number;
  totalServiceRequests: number;
  requestsByStatus: Record<string, number>;
  totalEngineers: number;
  availableEngineers: number;
  busyEngineers: number;
  offlineEngineers: number;
  totalCompletedJobs: number;
  totalUnableToCompleteJobs: number;
  pendingEngineerApprovals?: number;
  pendingServiceRequests?: number;
  pendingEngineers?: {
    engineerUserId: string;
    fullName: string;
    city: string;
    state: string;
    skills: string[];
    submittedAt: string | null;
    verificationStatus: string;
  }[];
  attentionRequests?: {
    requestId: string;
    oemCompanyId: string;
    oemCompanyName: string | null;
    customerName: string;
    city: string;
    state: string;
    issueDescription: string;
    equipmentType: string;
    priority: string;
    status: string;
    assignedEngineerId: string | null;
    assignedEngineerName: string | null;
    createdAt: string;
  }[];
}

export interface OemSummary {
  oemCompanyId: string;
  totalRequests: number;
  requestsByStatus: Record<string, number>;
  activeRequests: number;
  completedRequests: number;
  unableToCompleteRequests: number;
  assignedJobs: number;
  unassignedRequests: number;
}

export interface OemCompany {
  companyId: string;
  name: string;
  status: string;
  verificationStatus?: "pending" | "approved" | "rejected" | "suspended";
  verificationRemarks?: string;
  verifiedAt?: string | null;
  verifiedBy?: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
  gstNumber?: string;
  businessDetails?: string;
  documents?: { type: string; name: string; url: string; uploadedAt: string }[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Presence {
  engineerUserId: string;
  latitude: number | null;
  longitude: number | null;
  locationUpdatedAt: string | null;
  availability: "available" | "busy" | "offline";
  updatedAt: string;
}

export interface AmcPlan {
  planId: string;
  name: string;
  description: string;
  price: number;
  durationMonths: number;
  coverage: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServicePrice {
  priceId: string;
  serviceType: string;
  price: number;
  description: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface AmcRecord {
  recordId: string;
  oemCompanyId: string;
  customerRef: string;
  customerName: string;
  siteRef: string;
  planId: string;
  startDate: string;
  endDate: string;
  price: number;
  status: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  invoiceNumber: string;
  oemCompanyId: string;
  customerRef: string;
  customerName: string;
  serviceRequestId: string | null;
  amcRecordId: string | null;
  lineItemDescription: string;
  amount: number;
  tax: number;
  totalAmount: number;
  paymentStatus: "pending" | "paid" | "partially_paid" | "cancelled";
  invoiceDate: string;
  dueDate: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/* ---------------- API groups ---------------- */

export const adminApi = {
  summary: () => apiRequest<AdminSummary>("/service/dashboard/admin"),
  companies: (params: { verificationStatus?: string; q?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.verificationStatus) query.set("verificationStatus", params.verificationStatus);
    if (params.q) query.set("q", params.q);
    const suffix = query.toString();
    return apiRequest<{ count: number; companies: OemCompany[] }>(`/oem-companies${suffix ? `?${suffix}` : ""}`);
  },
  company: (companyId: string) => apiRequest<OemCompany>(`/oem-companies/${companyId}`),
  createCompany: (
    input:
      | string
      | {
          name: string;
          contactPerson?: string;
          email?: string;
          phone?: string;
          city?: string;
          state?: string;
          gstNumber?: string;
          businessDetails?: string;
        },
  ) =>
    apiRequest<OemCompany>("/oem-companies", {
      method: "POST",
      body: typeof input === "string" ? { name: input } : input,
    }),
  updateCompany: (companyId: string, body: Partial<Omit<OemCompany, "companyId" | "createdAt" | "updatedAt">>) =>
    apiRequest<OemCompany>(`/oem-companies/${companyId}`, { method: "PATCH", body }),
  verifyCompany: (companyId: string, decision: "approved" | "rejected" | "suspended", remarks?: string) =>
    apiRequest<OemCompany>(`/oem-companies/${companyId}/verification`, {
      method: "PATCH",
      body: { decision, remarks },
    }),
  renameCompany: (companyId: string, name: string) =>
    apiRequest<OemCompany>(`/oem-companies/${companyId}/name`, { method: "PATCH", body: { name } }),
  invite: (companyId: string, email: string, role: string) =>
    apiRequest<{ companyId: string; email: string; role: string; token: string; expiresAt: string }>(
      `/oem-companies/${companyId}/invitations`,
      { method: "POST", body: { email, role } },
    ),
  locations: () => apiRequest<{ count: number; engineers: Presence[] }>("/engineers/locations"),
  overview: (page = 1, limit = 50) =>
    apiRequest<Paged<RequestOverview>>(`/service/requests/overview?page=${page}&limit=${limit}`),
  requests: (params: { status?: string; priority?: string; page?: number; limit?: number } = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.priority) query.set("priority", params.priority);
    query.set("page", String(params.page ?? 1));
    query.set("limit", String(params.limit ?? 50));
    return apiRequest<Paged<ServiceRequest>>(`/service/requests?${query}`);
  },
  request: (requestId: string) => apiRequest<ServiceRequest>(`/service/requests/${requestId}`),
  nearest: (requestId: string, params: { verifiedOnly?: boolean } = {}) =>
    apiRequest<{ requestId: string; count: number; engineers: NearestEngineer[] }>(
      `/service/requests/${requestId}/nearest-engineers${params.verifiedOnly ? "?verifiedOnly=true" : ""}`,
    ),
  recommended: (requestId: string, params: { limit?: number; verifiedOnly?: boolean; skills?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.limit) query.set("limit", String(params.limit));
    if (params.verifiedOnly) query.set("verifiedOnly", "true");
    if (params.skills) query.set("skills", params.skills);
    const suffix = query.toString();
    return apiRequest<{ requestId: string; count: number; engineers: RecommendedEngineer[] }>(
      `/service/requests/${requestId}/recommended-engineers${suffix ? `?${suffix}` : ""}`,
    );
  },
  assign: (requestId: string, engineerUserId: string) =>
    apiRequest<ServiceRequest>(`/service/requests/${requestId}/assign`, {
      method: "POST",
      body: { engineerUserId },
    }),
  engineerProfiles: (params: { verificationStatus?: string; page?: number; limit?: number } = {}) => {
    const query = new URLSearchParams();
    if (params.verificationStatus) query.set("verificationStatus", params.verificationStatus);
    query.set("page", String(params.page ?? 1));
    query.set("limit", String(params.limit ?? 100));
    return apiRequest<{
      count: number;
      total: number;
      page: number;
      totalPages: number;
      profiles: EngineerProfileView[];
    }>(`/engineer-profiles?${query}`);
  },
  engineerProfile: (engineerUserId: string) =>
    apiRequest<EngineerProfileView>(`/engineer-profiles/${encodeURIComponent(engineerUserId)}`),
  reviewEngineer: (
    engineerUserId: string,
    decision: EngineerReviewDecision,
    remarks?: string,
  ) =>
    apiRequest<EngineerProfileView>(`/engineer-profiles/${encodeURIComponent(engineerUserId)}/review`, {
      method: "POST",
      body: { decision, remarks },
    }),
  reports: (params: { reviewStatus?: string; page?: number; limit?: number } = {}) => {
    const query = new URLSearchParams();
    if (params.reviewStatus) query.set("reviewStatus", params.reviewStatus);
    query.set("page", String(params.page ?? 1));
    query.set("limit", String(params.limit ?? 50));
    return apiRequest<Paged<ServiceRequest>>(`/service/requests/reports?${query}`);
  },
  reviewReport: (requestId: string, decision: "forward" | "rework", remarks?: string) =>
    apiRequest<ServiceRequest>(`/service/requests/${requestId}/report-review`, {
      method: "PATCH",
      body: { decision, remarks },
    }),
  setStatus: (requestId: string, status: string, remarks?: string) =>
    apiRequest<ServiceRequest>(`/service/requests/${requestId}/status`, {
      method: "PATCH",
      body: { status, remarks },
    }),
  plans: () => apiRequest<{ count: number; plans: AmcPlan[] }>("/billing/plans"),
  createPlan: (body: {
    name: string;
    description?: string;
    price: number;
    durationMonths: number;
    coverage?: string;
  }) =>
    apiRequest<AmcPlan>("/billing/plans", { method: "POST", body }),
  updatePlan: (planId: string, body: Partial<Omit<AmcPlan, "planId" | "createdAt" | "updatedAt">>) =>
    apiRequest<AmcPlan>(`/billing/plans/${planId}`, { method: "PATCH", body }),
  prices: () => apiRequest<{ count: number; prices: ServicePrice[] }>("/billing/prices"),
  createPrice: (body: { serviceType: string; price: number; description?: string }) =>
    apiRequest<ServicePrice>("/billing/prices", { method: "POST", body }),
  updatePrice: (priceId: string, body: Partial<{ serviceType: string; price: number; description: string; status: string }>) =>
    apiRequest<ServicePrice>(`/billing/prices/${priceId}`, { method: "PATCH", body }),
  amcRecords: () => apiRequest<{ count: number; records: AmcRecord[] }>("/billing/amc"),
  createAmc: (body: {
    oemCompanyId: string;
    customerRef: string;
    customerName: string;
    siteRef?: string;
    planId: string;
    startDate: string;
    endDate: string;
    price: number;
  }) => apiRequest<AmcRecord>("/billing/amc", { method: "POST", body }),
  setAmcStatus: (recordId: string, status: string) =>
    apiRequest<AmcRecord>(`/billing/amc/${recordId}/status`, { method: "PATCH", body: { status } }),
  invoices: () => apiRequest<{ count: number; invoices: Invoice[] }>("/billing/invoices"),
  invoice: (invoiceNumber: string) => apiRequest<Invoice>(`/billing/invoices/${invoiceNumber}`),
  createInvoice: (body: {
    oemCompanyId: string;
    customerRef: string;
    customerName: string;
    serviceRequestId?: string;
    amcRecordId?: string;
    lineItemDescription: string;
    amount: number;
    tax: number;
    totalAmount: number;
    dueDate: string;
  }) => apiRequest<Invoice>("/billing/invoices", { method: "POST", body }),
  setInvoiceStatus: (invoiceNumber: string, paymentStatus: string) =>
    apiRequest<Invoice>(`/billing/invoices/${invoiceNumber}/status`, { method: "PATCH", body: { paymentStatus } }),
};

export const oemApi = {
  summary: () => apiRequest<OemSummary>("/service/dashboard/oem"),
  overview: (page = 1, limit = 50) =>
    apiRequest<Paged<RequestOverview>>(`/service/requests/overview?page=${page}&limit=${limit}`),
  requests: (params: { status?: string; page?: number; limit?: number } = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    query.set("page", String(params.page ?? 1));
    query.set("limit", String(params.limit ?? 50));
    return apiRequest<Paged<ServiceRequest>>(`/service/requests?${query}`);
  },
  createRequest: (body: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    inverterBrand: string;
    inverterModel: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    latitude?: number;
    longitude?: number;
    issueDescription: string;
  }) => apiRequest<ServiceRequest>("/service/requests", { method: "POST", body }),
  request: (requestId: string) => apiRequest<ServiceRequest>(`/service/requests/${requestId}`),
  plans: () => apiRequest<{ count: number; plans: AmcPlan[] }>("/billing/plans"),
  prices: () => apiRequest<{ count: number; prices: ServicePrice[] }>("/billing/prices"),
  amcRecords: () => apiRequest<{ count: number; records: AmcRecord[] }>("/billing/amc"),
  createAmc: (body: {
    customerRef: string;
    customerName: string;
    siteRef?: string;
    planId: string;
    startDate: string;
    endDate: string;
    price: number;
  }) => apiRequest<AmcRecord>("/billing/amc", { method: "POST", body }),
  setAmcStatus: (recordId: string, status: string) =>
    apiRequest<AmcRecord>(`/billing/amc/${recordId}/status`, { method: "PATCH", body: { status } }),
  invoices: () => apiRequest<{ count: number; invoices: Invoice[] }>("/billing/invoices"),
  invoice: (invoiceNumber: string) => apiRequest<Invoice>(`/billing/invoices/${invoiceNumber}`),
  createInvoice: (body: {
    customerRef: string;
    customerName: string;
    serviceRequestId?: string;
    amcRecordId?: string;
    lineItemDescription: string;
    amount: number;
    tax: number;
    totalAmount: number;
    dueDate: string;
  }) => apiRequest<Invoice>("/billing/invoices", { method: "POST", body }),
  setInvoiceStatus: (invoiceNumber: string, paymentStatus: string) =>
    apiRequest<Invoice>(`/billing/invoices/${invoiceNumber}/status`, { method: "PATCH", body: { paymentStatus } }),
};

export const engineerApi = {
  myJobs: () => apiRequest<{ count: number; jobs: ServiceRequest[] }>("/service/requests/my-jobs"),
  myReports: () => apiRequest<{ count: number; requests: ServiceRequest[] }>("/service/requests/my-reports"),
  job: (requestId: string) => apiRequest<ServiceRequest>(`/service/requests/${requestId}`),
  updateStatus: (requestId: string, status: string, remarks?: string) =>
    apiRequest<ServiceRequest>(`/service/requests/${requestId}/job-status`, {
      method: "PATCH",
      body: { status, remarks },
    }),
  submitReport: (
    requestId: string,
    body: {
      diagnosis: string;
      workPerformed: string;
      partsReplaced?: string;
      finalRemarks: string;
      completionDetails: string;
      photos?: { name: string; dataUrl: string }[];
    },
  ) => apiRequest<ServiceRequest>(`/service/requests/${requestId}/report`, { method: "PUT", body }),
  myPresence: () => apiRequest<Presence>("/engineers/me/location").catch(() => null),
  updateLocation: (latitude: number, longitude: number) =>
    apiRequest<Presence>("/engineers/me/location", { method: "PATCH", body: { latitude, longitude } }),
  updateAvailability: (availability: string) =>
    apiRequest<Presence>("/engineers/me/availability", { method: "PATCH", body: { availability } }),
};

/** Public helpers (no token needed). */
export const publicApi = {
  health: () => apiRequest<{ status: string; service: string; time: string }>("/health", { public: true }),
  repairCompanies: (params: { q?: string; city?: string; serviceMode?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.city) query.set("city", params.city);
    if (params.serviceMode) query.set("serviceMode", params.serviceMode);
    return apiRequest<{ count: number; companies: unknown[] }>(`/repair-companies?${query}`, { public: true });
  },
};
