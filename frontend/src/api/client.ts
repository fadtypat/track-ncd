import type {
  FeatureFlags,
  AccountDecisionInput,
  ClinicalCriteria,
  ClinicalCriteriaInput,
  ChronicStatusSummary,
  DashboardActivity,
  DashboardSummary,
  MonthlyClinicActivity,
  NcdCriteriaSetSummary,
  PatientAppointment,
  LoginResult,
  NcdGroup,
  NcdRiskAssessment,
  PatientCareGaps,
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

/**
 * สะพานระหว่าง api client กับ AuthContext เพื่อต่ออายุ ID token อัตโนมัติ (ID token ของ Firebase อายุ ~1 ชั่วโมง)
 * — หน้าต่างๆ ยังส่ง token เข้า api.* เหมือนเดิม แต่ request() จะใช้ token ล่าสุดของ session แทน และเมื่อได้ 401
 * จะแลก refresh token แล้วลองใหม่อีกครั้งเดียว ถ้าต่ออายุไม่ได้จึงเรียก onExpired (ออกจากระบบ)
 */
export interface AuthBridge {
  getIdToken: () => string | null;
  /** คืน ID token ใหม่ หรือ null ถ้าไม่มี refresh token / ต่ออายุไม่ได้ */
  refresh: () => Promise<string | null>;
}

let authBridge: AuthBridge | null = null;
export function setAuthBridge(bridge: AuthBridge | null): void {
  authBridge = bridge;
}

async function send(path: string, options: RequestInit, token?: string | null): Promise<Response> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  try {
    return await fetch(`${BASE_URL}${path}`, { ...options, headers });
  } catch {
    // เชื่อมต่อ backend ไม่ได้เลย (server down/network error) — ข้อความเดียวกับที่ NFR-08 ต้องการ
    throw new ApiError(0, "เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่ภายหลัง หรือติดต่อผู้ดูแลระบบ");
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  // ใช้ token ล่าสุดของ session แทนค่าที่หน้าเว็บถืออยู่ (อาจเป็นค่าเก่าที่เพิ่งถูกต่ออายุไปแล้ว)
  const activeToken = token ? (authBridge?.getIdToken() ?? token) : token;
  let response = await send(path, options, activeToken);

  if (response.status === 401 && token && authBridge) {
    const fresh = await authBridge.refresh();
    if (fresh) response = await send(path, options, fresh);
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
  refreshToken: (refreshToken: string) =>
    request<{ idToken: string; refreshToken: string }>("/auth/refresh", { method: "POST", body: JSON.stringify({ refreshToken }) }),

  getProviderLoginStatus: () => request<{ enabled: boolean }>("/auth/providerid/status"),

  startProviderLogin: () => request<{ authorizeUrl: string }>("/auth/providerid/start", { method: "POST" }),

  completeProviderLogin: (code: string, state: string) =>
    request<ProviderLoginResult>("/auth/providerid/callback", { method: "POST", body: JSON.stringify({ code, state }) }),

  // HOSXP (OP-03, ฟีเจอร์ 7)
  loginWithHosxp: (username: string, password: string) =>
    request<ProviderLoginResult>("/auth/hosxp/login", { method: "POST", body: JSON.stringify({ username, password }) }),

  // ตั้งค่าระบบ (เฉพาะ admin)
  getSettings: (token: string) => request<SettingsView>("/admin/settings", {}, token),

  saveSettings: (token: string, body: SettingsInput) =>
    request<SettingsView>("/admin/settings", { method: "PUT", body: JSON.stringify(body) }, token),

  getFeatureFlags: (token: string) => request<FeatureFlags>("/settings/features", {}, token),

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

  /** OP-22 — เรียกแยกจาก getNcdRiskAssessment (ล้มเหลวได้โดยไม่กระทบผลประเมินความเสี่ยง) */
  getPatientCareGaps: (hn: string, token: string) =>
    request<PatientCareGaps>(`/patients/${encodeURIComponent(hn)}/care-gaps`, {}, token),

  getDashboardSummary: (token: string, from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    const qs = q.toString();
    return request<DashboardSummary>(`/dashboard/summary${qs ? `?${qs}` : ""}`, {}, token);
  },

  getDashboardActivity: (token: string, from: string, to: string) =>
    request<DashboardActivity>(`/dashboard/activity?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, {}, token),

  getMonthlyActivity: (token: string) => request<MonthlyClinicActivity>("/dashboard/monthly", {}, token),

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

  // Clinical Criteria (OP-08/09/10) — ต้อง login (requireAuth ฝั่ง backend); ผู้รับรองอ่านจาก token ไม่รับจาก body
  listClinicalCriteria: (token: string) =>
    request<{ criteria: ClinicalCriteria[] }>("/clinical-criteria", {}, token),

  createClinicalCriteria: (token: string, input: ClinicalCriteriaInput) =>
    request<ClinicalCriteria>("/clinical-criteria", { method: "POST", body: JSON.stringify(input) }, token),

  updateClinicalCriteria: (token: string, id: string, input: ClinicalCriteriaInput) =>
    request<ClinicalCriteria>(
      `/clinical-criteria/${encodeURIComponent(id)}`,
      { method: "PUT", body: JSON.stringify(input) },
      token
    ),

  reviewClinicalCriteria: (
    token: string,
    id: string,
    body: { reviewResult: "pass" | "fail"; feedback?: string | null }
  ) =>
    request<ReviewCriteriaResult>(
      `/clinical-criteria/${encodeURIComponent(id)}/review`,
      { method: "POST", body: JSON.stringify(body) },
      token
    ),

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
