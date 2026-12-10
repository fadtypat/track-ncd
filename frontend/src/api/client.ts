import type {
  AccountDecisionInput,
  ClinicalCriteria,
  ClinicalCriteriaInput,
  ChronicStatusSummary,
  DashboardActivity,
  DashboardSummary,
  NcdCriteriaSetSummary,
  PatientAppointment,
  LoginResult,
  NcdGroup,
  NcdRiskAssessment,
  PatientAccessGrant,
  PatientBasic,
  PatientDetail,
  PendingAccount,
  ProviderLoginResult,
  SettingsInput,
  SettingsView,
  RegisteredAccount,
  ReviewCriteriaResult,
  RiskAssessmentResult,
} from "./types";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:8080";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  } catch {
    // เชื่อมต่อ backend ไม่ได้เลย (server down/network error) — ข้อความเดียวกับที่ NFR-08 ต้องการ
    throw new ApiError(0, "เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่ภายหลัง หรือติดต่อผู้ดูแลระบบ");
  }

  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json") ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const message = (body && typeof body.message === "string" && body.message) || `คำขอผิดพลาด (${response.status})`;
    throw new ApiError(response.status, message);
  }

  return body as T;
}

export const api = {
  register: (email: string, password: string) =>
    request<RegisteredAccount>("/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }),

  login: (email: string, password: string) =>
    request<LoginResult>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),

  // Provider ID (OP-01/OP-02, ฟีเจอร์ 7)
  getProviderLoginStatus: () => request<{ enabled: boolean }>("/auth/providerid/status"),

  startProviderLogin: () => request<{ authorizeUrl: string }>("/auth/providerid/start", { method: "POST" }),

  completeProviderLogin: (code: string, state: string) =>
    request<ProviderLoginResult>("/auth/providerid/callback", { method: "POST", body: JSON.stringify({ code, state }) }),

  // ตั้งค่าระบบ (เฉพาะ admin)
  getSettings: (token: string) => request<SettingsView>("/admin/settings", {}, token),

  saveSettings: (token: string, body: SettingsInput) =>
    request<SettingsView>("/admin/settings", { method: "PUT", body: JSON.stringify(body) }, token),

  listPatients: (token: string) => request<{ patients: PatientBasic[] }>("/patients", {}, token),

  getPatientDetail: (hn: string, token: string) =>
    request<PatientDetail>(`/patients/${encodeURIComponent(hn)}`, {}, token),

  getPatientAppointments: (hn: string, token: string) =>
    request<{ appointments: PatientAppointment[] }>(`/patients/${encodeURIComponent(hn)}/appointments`, {}, token),

  getVisitRiskAssessment: (hn: string, vn: string, token: string) =>
    request<{ results: RiskAssessmentResult[] }>(
      `/patients/${encodeURIComponent(hn)}/visits/${encodeURIComponent(vn)}/risk-assessment`,
      {},
      token
    ),

  getNcdRiskAssessment: (hn: string, token: string) =>
    request<NcdRiskAssessment>(`/patients/${encodeURIComponent(hn)}/ncd-risk-assessment`, {}, token),

  getDashboardSummary: (token: string, from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    const qs = q.toString();
    return request<DashboardSummary>(`/dashboard/summary${qs ? `?${qs}` : ""}`, {}, token);
  },

  getDashboardActivity: (token: string, from: string, to: string) =>
    request<DashboardActivity>(`/dashboard/activity?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, {}, token),

  getChronicStatus: (token: string) => request<ChronicStatusSummary>("/dashboard/chronic-status", {}, token),

  listNcdCriteriaSets: (token: string) =>
    request<{ canCertify: boolean; sets: NcdCriteriaSetSummary[] }>("/ncd-criteria-sets", {}, token),

  certifyNcdCriteriaSet: (token: string, id: number) =>
    request<{ status: string; message: string }>(
      `/ncd-criteria-sets/${id}/certify`,
      { method: "POST", body: JSON.stringify({ confirm: true }) },
      token
    ),

  listNcdGroups: () => request<{ groups: NcdGroup[] }>("/ncd-groups"),

  // Clinical Criteria (OP-08/09/10) — backend ยังไม่มี requireAuth บน endpoint กลุ่มนี้เลย (ดูโน้ตใน
  // backend/src/index.ts) จึงไม่ต้องแนบ token ให้ตรงกับ contract จริงตอนนี้
  listClinicalCriteria: () => request<{ criteria: ClinicalCriteria[] }>("/clinical-criteria"),

  createClinicalCriteria: (input: ClinicalCriteriaInput) =>
    request<ClinicalCriteria>("/clinical-criteria", { method: "POST", body: JSON.stringify(input) }),

  updateClinicalCriteria: (id: string, input: ClinicalCriteriaInput) =>
    request<ClinicalCriteria>(`/clinical-criteria/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),

  reviewClinicalCriteria: (
    id: string,
    body: { reviewResult: "pass" | "fail"; feedback?: string | null; certifiedByUserId?: string | null }
  ) =>
    request<ReviewCriteriaResult>(`/clinical-criteria/${encodeURIComponent(id)}/review`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Access Management (OP-12/13/14)
  listAccessGrants: (token: string) => request<{ grants: PatientAccessGrant[] }>("/access-grants", {}, token),

  createAccessGrant: (token: string, body: { granteeEmail: string; patientHN: string; scope: string }) =>
    request<PatientAccessGrant>("/access-grants", { method: "POST", body: JSON.stringify(body) }, token),

  updateAccessGrantScope: (token: string, grantId: string, scope: string) =>
    request<PatientAccessGrant>(
      `/access-grants/${encodeURIComponent(grantId)}`,
      { method: "PUT", body: JSON.stringify({ scope }) },
      token
    ),

  revokeAccessGrant: (token: string, grantId: string) =>
    request<PatientAccessGrant>(`/access-grants/${encodeURIComponent(grantId)}/revoke`, { method: "POST" }, token),

  // Admin account approval (OP-17/OP-18, ฟีเจอร์ 8/9 — เฉพาะบทบาท admin เท่านั้น, requireAdmin ฝั่ง backend)
  listPendingAccounts: (token: string) =>
    request<{ accounts: PendingAccount[] }>("/admin/accounts/pending", {}, token),

  decideAccount: (token: string, userId: string, body: AccountDecisionInput) =>
    request<PendingAccount>(
      `/admin/accounts/${encodeURIComponent(userId)}/decision`,
      { method: "POST", body: JSON.stringify(body) },
      token
    ),
};
