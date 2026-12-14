// Shape ตรงกับ response จริงของ backend (ดู backend/src/index.ts + repositories/services ที่เกี่ยวข้อง)

export interface LabSummaryValue {
  value: string;
  unit: string | null;
  normalRange: string | null;
}

export interface PatientBasic {
  hn: string;
  fullName: string;
  sex: string;
  age: number | null;
  lastVisitDate: string | null;
  diagnosisCodes: string[];
  bpSystolic: number | null;
  bpDiastolic: number | null;
  /** วันที่ของค่าล่าสุดแต่ละตัว (อาจต่างจาก lastVisitDate) */
  bpDate?: string | null;
  hba1cDate?: string | null;
  fbsDate?: string | null;
  hba1c: LabSummaryValue | null;
  fbs: LabSummaryValue | null;
}

export interface VisitLabResult {
  itemCode: string;
  name: string;
  unit: string | null;
  normalRange: string | null;
  value: string;
}

export interface VisitDetail {
  vn: string;
  date: string | null;
  doctor: string | null;
  weight: number | null;
  height: number | null;
  bmi: number | null;
  waist: number | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  pulse: number | null;
  respRate: number | null;
  diagnosisCodes: string[];
  labResults: VisitLabResult[];
  medications: VisitMedication[];
}

export interface LabHistoryVisit {
  vn: string;
  date: string | null;
  labResults: VisitLabResult[];
}

export interface VisitMedication {
  icode: string;
  name: string;
  strength: string | null;
  qty: number | null;
  units: string | null;
}

export interface EyeScreening {
  screenDate: string | null;
  vn: string | null;
  type: string | null;
  left: string | null;
  right: string | null;
  vaLeft: string | null;
  vaRight: string | null;
  iopLeft: string | null;
  iopRight: string | null;
  macular: string | null;
  cataract: string | null;
  laser: string | null;
  surgery: string | null;
  blindness: string | null;
  remark: string | null;
}

export interface FootScreening {
  screenDate: string | null;
  vn: string | null;
  left: string | null;
  right: string | null;
  ulcer: string | null;
  historyUlcer: string | null;
  historyAmputation: string | null;
  sensory: string | null;
  dorsalisPedisLeft: string | null;
  dorsalisPedisRight: string | null;
  remark: string | null;
}

export interface PatientScreenings {
  eye: EyeScreening[];
  foot: FootScreening[];
}

export interface PatientDetail {
  hn: string;
  fullName: string;
  sex: string;
  age: number | null;
  drugAllergy: string | null;
  visits: VisitDetail[];
  /** visit ล่าสุดที่มีผลแล็บ (ใหม่สุดก่อน) — ใช้แสดงแนวโน้มแล็บ */
  labHistory: LabHistoryVisit[];
  screenings: PatientScreenings;
}

export type RiskAssessmentStatus = "at_risk" | "not_at_risk" | "insufficient_data";

export interface RiskAssessmentResult {
  criteriaId: string;
  ncdGroupId: string;
  labParameter: string;
  comparisonOperator: "gt" | "lt" | "gte" | "lte";
  thresholdValue: number;
  unit: string;
  status: RiskAssessmentStatus;
  causingLabValue: number | null;
  relatedComplicationName: string | null;
}

/** ผลประเมินตามเกณฑ์ชุด ncd_* — GET /patients/:hn/ncd-risk-assessment */
export type NcdRiskLevel = "very_high" | "high" | "moderate" | "low" | "unknown";

export interface NcdOrganRisk {
  organ: string;
  level: NcdRiskLevel;
  matched: string[];
  /** เงื่อนไขที่ประเมินไม่ได้เพราะไม่มีข้อมูลต้นทาง */
  unevaluable: string[];
}

export interface NcdRiskAssessment {
  hn: string;
  criteriaSet: { code: string; name: string; status: "draft" | "certified"; isDraft: boolean };
  trafficLight: {
    band: string | null;
    bandNameTh: string | null;
    bp: string | null;
    hba1c: string | null;
    fbs: string | null;
  };
  complications: { code: string; nameTh: string; makesBlack: boolean }[];
  organRisks: NcdOrganRisk[];
  overall: {
    level: NcdRiskLevel;
    matched: string[];
    proposedActionTh: string | null;
    incomplete: boolean;
    unevaluable: string[];
  };
  /** ข้อความสรุปจากแม่แบบ (FR-24–26) — ไม่มีในผลของ endpoint เก่า */
  summary?: PatientSummary;
}

export type PatientSummaryStatus = "composed" | "not_composed_out_of_scope" | "not_composed_failed";

export interface PatientSummary {
  status: PatientSummaryStatus;
  /** มีค่าเมื่อ status = composed เท่านั้น (คู่กับ disclaimer เสมอ) */
  text: string | null;
  disclaimer: string | null;
}

export interface NcdGroup {
  id: string;
  name: string;
  icd10Range: string;
}

export interface RegisteredAccount {
  id: string;
  email: string;
  approvalStatus: "pending_approval";
}

export interface LoginResult {
  sessionId: string;
  userId: string;
  idToken: string;
  refreshToken: string;
  userRole: UserRole;
}

// admin.firestore.Timestamp serialized ผ่าน res.json() ของ Express (toJSON ของ firebase-admin)
export interface FirestoreTimestamp {
  _seconds: number;
  _nanoseconds: number;
}

export type ComparisonOperator = "gt" | "lt" | "gte" | "lte";

export interface ClinicalCriteria {
  id: string;
  ncdGroupId: string;
  labParameter: string;
  comparisonOperator: ComparisonOperator;
  thresholdValue: number;
  unit: string;
  relatedComplicationName: string;
  certificationStatus: "pending" | "certified";
  certifiedByUserId: string | null;
  certifiedAt: FirestoreTimestamp | null;
  lastUpdatedAt: FirestoreTimestamp | null;
}

export interface ClinicalCriteriaInput {
  ncdGroupId: string;
  labParameter: string;
  comparisonOperator: ComparisonOperator;
  thresholdValue: number;
  unit: string;
  relatedComplicationName: string;
}

export interface ReviewCriteriaResult {
  criteria: ClinicalCriteria;
  /** ไม่ persist ฝั่ง backend — ส่งกลับมาให้แสดงครั้งเดียวเท่านั้น (เฉพาะกรณี reviewResult = "fail") */
  feedback: string | null;
}

export type UserRole = "clinician" | "admin";

// ฟีเจอร์ 8/9 (OP-17/OP-18) — เฉพาะ field ที่หน้า admin account approval ต้องใช้จริง
// (backend/src/repositories/users.repository.ts มี field เพิ่มเติมที่ไม่เกี่ยวข้องกับหน้านี้)
export interface ProviderLoginResult extends LoginResult {
  email: string;
}

export interface SettingsView {
  values: {
    base_url: string;
    pid_enabled: boolean;
    pid_env: "uat" | "prd";
    pid_redirect_uri: string;
    hid_client_id: string;
    pid_client_id: string;
    show_patient_summary: boolean;
    show_care_gaps: boolean;
  };
  secretSet: Record<string, boolean>;
  defaults: { redirectUri: string };
}

export interface SettingsInput {
  base_url: string;
  pid_enabled: boolean;
  pid_env: "uat" | "prd";
  pid_redirect_uri: string;
  hid_client_id: string;
  pid_client_id: string;
  hid_client_secret?: string;
  pid_secret_key?: string;
  show_patient_summary?: boolean;
  show_care_gaps?: boolean;
}

/** สวิตช์แสดงผลบนหน้าผู้ป่วยที่ admin ตั้งไว้ (GET /settings/features) */
export interface FeatureFlags {
  showPatientSummary: boolean;
  showCareGaps: boolean;
}

export interface PendingAccount {
  id: string;
  fullName?: string;
  providerId?: string | null;
  email: string | null;
  userRole: UserRole;
  approvalStatus: "pending_approval" | "approved" | "rejected" | null;
  rejectionReason: string | null;
  reviewedByUserId: string | null;
  reviewedAt: FirestoreTimestamp | null;
}

export interface AccountDecisionInput {
  decision: "approved" | "rejected";
  rejectionReason?: string | null;
  reviewedByUserId?: string | null;
  /** มีผลเฉพาะ decision = "approved" เท่านั้น — ไม่ระบุ = default "clinician" เสมอ */
  userRole?: UserRole | null;
}

export type AppointmentStatus = "on_time" | "early" | "late" | "upcoming" | "missed";

export interface DashboardAppointment {
  hn: string;
  fullName: string;
  clinics: string[];
  appointmentDate: string;
  madeDate: string | null;
  actualDate: string | null;
  actualVn: string | null;
  /** วันที่มาจริง − วันนัด (ติดลบ = มาก่อนนัด, บวก = มาหลังนัด) */
  daysDiff: number | null;
  status: AppointmentStatus;
}

export interface DashboardSummary {
  from: string;
  to: string;
  today: string;
  totalPatients: number;
  counts: Record<AppointmentStatus, number>;
  appointments: DashboardAppointment[];
}

export interface NcdCriteriaSetSummary {
  id: number;
  code: string;
  name: string;
  status: "draft" | "certified";
  sourceUrl: string | null;
  sourceNote: string | null;
  createdAt: string | null;
  certifiedByUserId: string | null;
  certifiedByName: string | null;
  certifiedAt: string | null;
  counts: {
    trafficLightBands: number;
    complications: number;
    organRiskRules: number;
    overallRiskLevels: number;
    controlTargets: number;
    careGaps: number;
  };
  notes: { topic: string; noteTh: string }[];
}

export interface PatientAppointment {
  appointmentDate: string;
  madeDate: string | null;
  actualDate: string | null;
  actualVn: string | null;
  daysDiff: number | null;
  status: AppointmentStatus;
}

export interface MonthlyActivity {
  month: string;
  patients: number;
  visits: number;
}

export interface StaffHistoryCount {
  staff: string;
  visits: number;
}

export interface ServiceVisit {
  vn: string;
  hn: string;
  fullName: string;
  clinics: string[];
  visitDate: string;
  checkupDate: string | null;
  checkupForm: string | null;
  lastCheckupDate: string | null;
  nextAppointmentDate: string | null;
  hba1cLatest: { date: string; value: string } | null;
  hba1cPrevious: { date: string; value: string } | null;
}

/** GET /dashboard/monthly — ห้องตรวจโรคไม่ติดต่อเรื้อรัง รายเดือนทุกเดือนจนถึงปัจจุบัน */
export interface MonthlyClinicActivity {
  historyDepcode: string;
  monthly: MonthlyActivity[];
}

export interface DashboardActivity {
  from: string;
  to: string;
  historyDepcode: string;
  staffHistory: StaffHistoryCount[];
  visits: ServiceVisit[];
}

export interface ChronicDiseaseStatus {
  clinic: string;
  name: string;
  total: number;
  treating: number;
  others: { status: string; count: number }[];
}

export interface ChronicStatusSummary {
  totalPatients: number;
  treatingPatients: number;
  diseases: ChronicDiseaseStatus[];
}

/** OP-22 ผล care gap รายผู้ป่วย (FR-21–FR-23) — คำนวณสดฝั่ง backend ไม่ persist */
export type CareGapStatus = "gap" | "ok" | "unknown" | "not_applicable";

export interface CareGapItem {
  code: string;
  nameTh: string;
  status: CareGapStatus;
  reason: string;
}

export interface PatientCareGaps {
  hn: string;
  asOf: string;
  inPopulation: boolean;
  items: CareGapItem[];
  gapCount: number;
  unknownCount: number;
  upcrWarning: boolean;
  upcrWarningText: string | null;
  upcrConfirmation: { confirmedBy: string; confirmedAt: string; confirmedValue: number } | null;
  definitionsAvailable: boolean;
  criteriaSet: { code: string; name: string; certifiedAt: string | null };
}
