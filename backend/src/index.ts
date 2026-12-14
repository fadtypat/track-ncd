import "dotenv/config";
import express from "express";
import { countNcdGroups, listNcdGroups } from "./repositories/ncdGroups.repository";
import { listPatientsBasic, getPatientDetail } from "./repositories/hosxpPatients.repository";
import { mysqlPool, hosxpPool, hosxpIsSeparate, HosxpUnavailableError } from "./config/mysql";
import { listNcdCriteriaSets, certifyNcdCriteriaSet } from "./repositories/ncdCriteriaSets.repository";
import { getUser, pingUsersStore } from "./repositories/users.repository";
import { getDashboardSummary, isValidDate, listPatientAppointments } from "./repositories/dashboardAppointments.repository";
import { getChronicStatusSummary, getDashboardActivity, getMonthlyClinicActivity } from "./repositories/dashboardActivity.repository";
import { analyzeVisitComplicationRisk } from "./services/complicationRiskAnalysis.service";
import { assessPatientByNcdCriteria, CriteriaNotCertifiedError } from "./services/ncdRiskAssessment.service";
import { assessPatientCareGaps } from "./services/careGapPatient.service";
import { listCriteria } from "./repositories/clinicalCriteria.repository";
import {
  upsertCriteria,
  reviewCriteria,
  ValidationError,
} from "./services/clinicalCriteriaManagement.service";
import {
  registerWithEmailPassword,
  loginWithEmailPassword,
  ValidationError as AuthValidationError,
  AuthError,
} from "./services/emailPasswordAuth.service";
import { refreshIdToken } from "./services/tokenRefresh.service";
import {
  listPendingAccounts,
  decideAccount,
  ValidationError as ApprovalValidationError,
} from "./services/accountApproval.service";
import {
  getProviderLoginStatus,
  startProviderLogin,
  completeProviderLogin,
} from "./services/providerIdLogin.service";
import { loginWithHosxp } from "./services/hosxpLogin.service";
import { ProviderError } from "./services/providerId.service";
import {
  getSettingsView,
  updateSettings,
  ValidationError as SettingsValidationError,
} from "./services/settingsManagement.service";
import { getFeatureFlags } from "./services/settings.service";
import { requireAuth, requireAdmin, AuthenticatedRequest } from "./middleware/auth";
import { logPatientAccessSuccess, logAggregateAccessSuccess } from "./services/patientAccessControl.service";

const app = express();
const port = process.env.PORT ?? 8080;
app.use(express.json());

/**
 * ตอบ 500 ด้วยข้อความกลาง — รายละเอียดจริง (ข้อความจาก DB/driver/Firebase ซึ่งอาจมีชื่อ host, user,
 * โครงสร้างตาราง) บันทึกไว้ที่ log ฝั่งเซิร์ฟเวอร์เท่านั้น ไม่ส่งให้ client
 * ข้อความที่ตั้งใจให้ผู้ใช้เห็น (validation/auth/สถานะ 4xx, HOSXP ใช้ไม่ได้ NFR-08) ต้องจัดการเป็น error
 * ชนิดเฉพาะก่อนถึงตรงนี้
 */
function internalError(res: express.Response, error: unknown): void {
  if (error instanceof HosxpUnavailableError) {
    // NFR-08: แจ้งผู้ใช้ว่า HOSXP ใช้ไม่ได้ (ข้อความไม่มีรายละเอียดภายใน) — สาเหตุจริงลง log เท่านั้น
    console.error("HOSXP unavailable:", error.cause instanceof Error ? error.cause.message : error.cause);
    res.status(503).json({ status: "error", message: error.message });
    return;
  }
  console.error("internal error:", error instanceof Error ? (error.stack ?? error.message) : error);
  res.status(500).json({ status: "error", message: "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง หรือติดต่อผู้ดูแลระบบ" });
}

// CORS แบบ allow-list (เดิมเปิดทุก origin "*" ซึ่งไม่เหมาะกับข้อมูลผู้ป่วย): ตอบ Access-Control-Allow-Origin เฉพาะ origin ที่
// อยู่ใน CORS_ALLOWED_ORIGINS (คั่นด้วยจุลภาค; ถ้าไม่ตั้ง ใช้ origin ของ FRONTEND_URL + dev frontend localhost:5173) — origin อื่นไม่ได้ header
// เบราว์เซอร์จึงบล็อกเอง ส่วนการใช้งานผ่านโดเมนจริงที่ frontend proxy /api มาให้ (same-origin) ไม่ต้องพึ่ง CORS
// Authorization ต้องอยู่ใน Allow-Headers เพราะ OP-04 ตรวจสอบสิทธิ์ผ่าน Bearer token ในนี้
const frontendOrigin = (() => {
  try {
    return process.env.FRONTEND_URL ? new URL(process.env.FRONTEND_URL).origin : null;
  } catch {
    return null;
  }
})();
const allowedOrigins = new Set(
  (process.env.CORS_ALLOWED_ORIGINS ?? [frontendOrigin, "http://localhost:5173", "http://127.0.0.1:5173"].filter(Boolean).join(","))
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
);
app.use((req, res, next) => {
  const origin = req.header("Origin");
  res.header("Vary", "Origin");
  if (origin && allowedOrigins.has(origin)) {
    res.header("Access-Control-Allow-Origin", origin);
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT");
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

/**
 * พิสูจน์ connectivity ของ backend <-> MySQL (ตาราง users) และ
 * backend <-> MySQL ในเครื่อง ฐานข้อมูล trackncd (ข้อมูลของระบบ: audit log/session/กลุ่มโรค/เกณฑ์ทางคลินิก และข้อมูลผู้ป่วย) แบบ end-to-end
 */
app.get("/health", async (_req, res) => {
  const [usersStore, mysql, hosxp, ncdGroups] = await Promise.allSettled([
    pingUsersStore(),
    mysqlPool.query("SELECT 1"),
    // ถ้าไม่ได้ตั้งฐาน HOSXP แยก hosxpPool คือ pool เดียวกับ mysqlPool จึงไม่ต้องยิงซ้ำ
    hosxpIsSeparate ? hosxpPool.query("SELECT 1") : Promise.resolve(null),
    countNcdGroups(),
  ]);
  const ok =
    usersStore.status === "fulfilled" && mysql.status === "fulfilled" && hosxp.status === "fulfilled" && ncdGroups.status === "fulfilled";
  // endpoint นี้เรียกได้โดยไม่ต้อง login — รายละเอียด error (host/user ของฐานข้อมูล) ลง log เท่านั้น ไม่ส่งออก
  [usersStore, mysql, hosxp, ncdGroups].forEach((r, i) => {
    if (r.status === "rejected") {
      const e = r.reason;
      console.error(`health check failed (${["users", "mysql", "hosxp", "ncd_groups"][i]}):`, e instanceof Error ? e.message : e);
    }
  });
  res.status(ok ? 200 : 500).json({
    status: ok ? "ok" : "error",
    users: usersStore.status === "fulfilled" ? "connected" : "disconnected",
    mysql: mysql.status === "fulfilled" ? "connected" : "disconnected",
    hosxp: !hosxpIsSeparate ? "same-as-mysql" : hosxp.status === "fulfilled" ? "connected" : "disconnected",
    ...(ncdGroups.status === "fulfilled" ? { ncdGroupCount: ncdGroups.value } : {}),
    ...(ok ? {} : { message: "บางส่วนของระบบเชื่อมต่อไม่ได้ ดูรายละเอียดที่ log ของเซิร์ฟเวอร์" }),
  });
});

/**
 * รายชื่อผู้ป่วยพื้นฐานจาก MySQL ฐานข้อมูล trackncd (ตาราง patient/opdscreen/vn_stat/lab_*) — ไม่มี risk
 * score/badge ในรายการนี้ (ต้องเรียก OP-07 ต่อ visit ที่สนใจแยกทีละรายการ ดู
 * GET /patients/:hn/visits/:vn/risk-assessment ด้านล่าง)
 *
 * ต้อง login ก่อนเรียกได้ (requireAuth) — ไม่กรองตาม PatientAccessGrant ของผู้ใช้แต่ละคน จึงเห็น
 * ผู้ป่วยทุกคนในระบบเมื่อ login แล้ว (ตั้งใจตามนโยบายใหม่ — NFR-02 ผ่อนคลายเป็นระดับรายบทบาทผู้ใช้
 * เมื่อ 2026-09-13 ดู patientAccessControl.service.ts)
 */
app.get("/patients", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const patients = await listPatientsBasic();
    await logAggregateAccessSuccess(req.userId!, "patient_list"); // NFR-05: 1 รายการต่อ 1 การเรียก
    res.json({ patients });
  } catch (error) {
    internalError(res, error);
  }
});

/**
 * ชุดเกณฑ์ ncd_* ทั้งหมดและสถานะการรับรอง — ผู้ใช้ที่ login แล้วดูได้ทุกคน
 * canCertify บอกว่าผู้ใช้ปัจจุบันรับรองได้หรือไม่ (เฉพาะ admin)
 */
app.get("/ncd-criteria-sets", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const sets = await listNcdCriteriaSets();
    const certifierIds = [...new Set(sets.map((s) => s.certifiedByUserId).filter((x): x is string => !!x))];
    const names = new Map<string, string>();
    await Promise.all(
      certifierIds.map(async (id) => {
        const u = await getUser(id);
        names.set(id, u?.fullName || u?.email || id);
      })
    );
    res.json({
      canCertify: req.userRole === "admin",
      sets: sets.map((s) => ({ ...s, certifiedByName: s.certifiedByUserId ? names.get(s.certifiedByUserId) ?? null : null })),
    });
  } catch (error) {
    internalError(res, error);
  }
});

/**
 * รับรองชุดเกณฑ์ ncd_* (draft -> certified) — เฉพาะ admin; ต้องส่ง confirm: true (ยืนยันว่าทีมแพทย์รับรองแล้ว)
 * บันทึกผู้รับรองจาก token ของผู้เรียก ไม่รับค่าจาก body เพื่อกันการสวมรอยผู้รับรอง
 */
app.post("/ncd-criteria-sets/:id/certify", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ status: "error", message: "รหัสชุดเกณฑ์ไม่ถูกต้อง" });
    return;
  }
  if (req.body?.confirm !== true) {
    res.status(400).json({ status: "error", message: "ต้องยืนยันว่าทีมแพทย์รับรองชุดเกณฑ์นี้แล้ว (confirm: true)" });
    return;
  }
  try {
    const outcome = await certifyNcdCriteriaSet(id, req.userId!);
    if (outcome === "not_found") {
      res.status(404).json({ status: "error", message: "ไม่พบชุดเกณฑ์นี้" });
      return;
    }
    if (outcome === "already_certified") {
      res.status(409).json({ status: "error", message: "ชุดเกณฑ์นี้ได้รับการรับรองแล้ว" });
      return;
    }
    res.json({ status: "ok", message: "รับรองชุดเกณฑ์เรียบร้อยแล้ว" });
  } catch (error) {
    internalError(res, error);
  }
});

/**
 * Dashboard หน้าแรก — สรุปการมาตามนัดของผู้ป่วยในช่วงวันนัด from..to (ค่าเริ่มต้น 90 วันก่อนถึง 30 วันหลังวันนี้)
 * จากตาราง oapp เทียบกับ visit จริงใน vn_stat: ตามนัด / มาก่อนนัด / มาหลังนัด / ยังไม่ถึงนัด / ขาดนัด
 */
app.get("/dashboard/summary", requireAuth, async (req: AuthenticatedRequest, res) => {
  const { from, to } = req.query;
  if ((from !== undefined && !isValidDate(from)) || (to !== undefined && !isValidDate(to))) {
    res.status(400).json({ status: "error", message: "from/to ต้องอยู่ในรูปแบบ YYYY-MM-DD" });
    return;
  }
  try {
    const summary = await getDashboardSummary(from as string | undefined, to as string | undefined);
    await logAggregateAccessSuccess(req.userId!, "dashboard");
    res.json(summary);
  } catch (error) {
    internalError(res, error);
  }
});

/** กิจกรรมการรับบริการตามช่วงวันที่: จำนวนผู้ป่วย/ครั้งรายเดือน, จำนวนที่ซักประวัติแยกตามเจ้าหน้าที่ (depcode 045), รายชื่อผู้ป่วยพร้อมวันตรวจสุขภาพ */
app.get("/dashboard/activity", requireAuth, async (req: AuthenticatedRequest, res) => {
  const { from, to } = req.query;
  if (!isValidDate(from) || !isValidDate(to) || from > to) {
    res.status(400).json({ status: "error", message: "from/to ต้องอยู่ในรูปแบบ YYYY-MM-DD และ from ต้องไม่เกิน to" });
    return;
  }
  try {
    const activity = await getDashboardActivity(from, to);
    await logAggregateAccessSuccess(req.userId!, "dashboard");
    res.json(activity);
  } catch (error) {
    internalError(res, error);
  }
});

/** จำนวนผู้ป่วย/ครั้งรายเดือนของห้องตรวจโรคไม่ติดต่อเรื้อรัง ทุกเดือนจนถึงปัจจุบัน (ไม่ขึ้นกับช่วงวันที่ — เดือนที่ผ่านแล้วถูก cache) */
app.get("/dashboard/monthly", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const monthly = await getMonthlyClinicActivity();
    await logAggregateAccessSuccess(req.userId!, "dashboard");
    res.json(monthly);
  } catch (error) {
    internalError(res, error);
  }
});

/** ผู้ป่วยโรคเรื้อรังทั้งหมดแยกตามโรคและสถานะการรักษา (ไม่ขึ้นกับช่วงวันที่) */
app.get("/dashboard/chronic-status", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const chronic = await getChronicStatusSummary();
    await logAggregateAccessSuccess(req.userId!, "dashboard");
    res.json(chronic);
  } catch (error) {
    internalError(res, error);
  }
});

/** ประวัติการนัดหมายจริงของผู้ป่วย (oapp) พร้อมสถานะการมาตามนัด — ใหม่สุดก่อน */
app.get("/patients/:hn/appointments", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const appointments = await listPatientAppointments(req.params.hn);
    await logPatientAccessSuccess(req.userId!, req.params.hn); // NFR-05
    res.json({ appointments });
  } catch (error) {
    internalError(res, error);
  }
});

/**
 * OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย + OP-06 ดึงประวัติ visit และผล lab 5 รายการล่าสุด
 * (visit-history-lab-trend.md) — ต้องผ่าน requireAuth (ระบุ "ผู้ใช้ปัจจุบัน" จาก token, บทบาท
 * clinician/admin, บัญชี "ใช้งานได้") เท่านั้นก็เพียงพอแล้ว (NFR-02 ผ่อนคลายเมื่อ 2026-09-13 —
 * ไม่ต้องมี PatientAccessGrant ต่อ HN นี้อีกต่อไป)
 */
app.get("/patients/:hn", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const patient = await getPatientDetail(req.params.hn);
    if (!patient) {
      res.status(404).json({ status: "error", message: `ไม่พบผู้ป่วย HN ${req.params.hn}` });
      return;
    }
    await logPatientAccessSuccess(req.userId!, req.params.hn);
    res.json(patient);
  } catch (error) {
    internalError(res, error);
  }
});

/**
 * OP-04 + OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit
 * (docs/02-design/02-technical/detailed-design/complication-risk-analysis.md) — ใช้เฉพาะ
 * ClinicalCriteria สถานะ "certified" เท่านั้น (NFR-04); ไม่มีเกณฑ์ที่เกี่ยวข้อง = รายการผลว่างเปล่า
 * ไม่ใช่ error state ตามที่ api-spec.md ระบุไว้ — ต้องผ่าน requireAuth เช่นเดียวกับ OP-05/06 (ไม่ต้องมี
 * PatientAccessGrant อีกต่อไป เหมือนกัน)
 */
app.get(
  "/patients/:hn/visits/:vn/risk-assessment",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const results = await analyzeVisitComplicationRisk(req.params.hn, req.params.vn);
      if (results === null) {
        res.status(404).json({
          status: "error",
          message: `ไม่พบ visit ${req.params.vn} ของผู้ป่วย HN ${req.params.hn}`,
        });
        return;
      }
      await logPatientAccessSuccess(req.userId!, req.params.hn);
      res.json({ results });
    } catch (error) {
      internalError(res, error);
    }
  }
);

/**
 * ประเมินความเสี่ยงผู้ป่วยตามเกณฑ์ชุด ncd_* (ปิงปองจราจร/ภาวะแทรกซ้อน/รายระบบ/ระดับรวม) จากประวัติทั้งหมด
 * ใช้ชุดที่ certified เท่านั้น (NFR-04) — ตั้ง NCD_ALLOW_DRAFT_CRITERIA=true เพื่อใช้ชุด draft ชั่วคราว
 */
app.get("/patients/:hn/ncd-risk-assessment", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await assessPatientByNcdCriteria(req.params.hn);
    if (!result) {
      res.status(404).json({ status: "error", message: `ไม่พบผู้ป่วย HN ${req.params.hn}` });
      return;
    }
    await logPatientAccessSuccess(req.userId!, req.params.hn);
    // ผู้ดูแลระบบปิดการแสดงข้อความสรุป → ไม่ส่ง summary ไปเลย (ผลประเมินยังส่งตามปกติ)
    if (!(await getFeatureFlags()).showPatientSummary) delete result.summary;
    res.json(result);
  } catch (error) {
    if (error instanceof CriteriaNotCertifiedError) {
      res.status(409).json({ status: "error", message: error.message });
      return;
    }
    internalError(res, error);
  }
});

/**
 * OP-04 + OP-22 ดูผล care gap ของผู้ป่วย (FR-21–FR-23) — client เรียกแยกหลังแสดงผล OP-07/ncd-risk-assessment แล้ว
 * จึงล้มเหลวได้โดยไม่กระทบผลประเมินความเสี่ยง; ใช้ชุดเกณฑ์ certified เท่านั้น (NFR-04); คำนวณสด ไม่ persist;
 * audit 1 รายการต่อ 1 การเรียก (NFR-05) แยกจากรายการของ operation อื่น
 */
app.get("/patients/:hn/care-gaps", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!(await getFeatureFlags()).showCareGaps) {
      res.status(403).json({ status: "error", message: "ผู้ดูแลระบบปิดการแสดงช่องว่างการดูแล (Care gap)" });
      return;
    }
    const result = await assessPatientCareGaps(req.params.hn);
    if (!result) {
      res.status(404).json({ status: "error", message: `ไม่พบผู้ป่วย HN ${req.params.hn}` });
      return;
    }
    await logPatientAccessSuccess(req.userId!, req.params.hn);
    res.json(result);
  } catch (error) {
    if (error instanceof CriteriaNotCertifiedError) {
      res.status(409).json({ status: "error", message: error.message });
      return;
    }
    internalError(res, error);
  }
});

/**
 * รายการกลุ่มโรค NCDs ทั้ง 6 กลุ่ม (lookup คงที่) — ไม่มีรหัส operation แยกใน api-spec.md
 * (ClinicalCriteria อ้างอิงแค่ ncdGroupId ไม่ denormalize ชื่อ/ICD-10 range เข้าไป) client
 * ที่ต้องแสดงชื่อกลุ่มโรค/ช่วง ICD-10 คู่กับเกณฑ์ (เช่น criteria-review.html) จึงต้องดึงแยก
 */
app.get("/ncd-groups", async (_req, res) => {
  try {
    const groups = await listNcdGroups();
    res.json({ groups });
  } catch (error) {
    internalError(res, error);
  }
});

/**
 * OP-08 ดึงรายการเกณฑ์ทางคลินิกเพื่อทบทวน (clinical-risk-criteria.md) — ทุกสถานะ, กรองได้ผ่าน
 * query string เป็นแค่ตัวกรองผลลัพธ์เท่านั้น ไม่มีเงื่อนไขพิเศษอื่น
 */
app.get("/clinical-criteria", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    let criteria = await listCriteria();
    const { ncdGroupId, status } = req.query;
    if (typeof ncdGroupId === "string") {
      criteria = criteria.filter((c) => c.ncdGroupId === ncdGroupId);
    }
    if (typeof status === "string") {
      criteria = criteria.filter((c) => c.certificationStatus === status);
    }
    res.json({ criteria });
  } catch (error) {
    internalError(res, error);
  }
});

/**
 * OP-09 กำหนดเกณฑ์ทางคลินิกใหม่ — สถานะการรับรองตั้งเป็น "pending" เสมอ
 */
app.post("/clinical-criteria", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const criteria = await upsertCriteria(null, req.body);
    res.status(201).json(criteria);
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(400).json({ status: "error", message: error.message });
      return;
    }
    internalError(res, error);
  }
});

/**
 * OP-09 ปรับปรุงเกณฑ์ทางคลินิกเดิม — รีเซ็ตสถานะการรับรองเป็น "pending" เสมอ ไม่ว่าก่อนหน้าจะเป็น
 * สถานะใด (ไม่มีทางลัดคงสถานะ "certified" ไว้จาก operation นี้)
 */
app.put("/clinical-criteria/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const criteria = await upsertCriteria(req.params.id, req.body);
    res.json(criteria);
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(error.message.startsWith("ไม่พบ") ? 404 : 400).json({
        status: "error",
        message: error.message,
      });
      return;
    }
    internalError(res, error);
  }
});

/**
 * OP-10 รับรองเกณฑ์ทางคลินิก — ผ่าน: certified + ผู้รับรอง + เวลาที่รับรอง;
 * ไม่ผ่าน: สถานะยังคง pending ต้องมี "feedback" เสมอ (ไม่ persist — ส่งกลับให้ client แสดงเท่านั้น)
 */
app.post("/clinical-criteria/:id/review", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { reviewResult, feedback } = req.body;
    if (reviewResult !== "pass" && reviewResult !== "fail") {
      res.status(400).json({ status: "error", message: '"reviewResult" ต้องเป็น "pass" หรือ "fail"' });
      return;
    }
    const result = await reviewCriteria(req.params.id, reviewResult, feedback ?? null, req.userId!);
    res.json(result);
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(error.message.startsWith("ไม่พบ") ? 404 : 400).json({
        status: "error",
        message: error.message,
      });
      return;
    }
    internalError(res, error);
  }
});

/**
 * OP-15 สมัครสมาชิกด้วย Email/Password (ฟีเจอร์ 8, FR-17/NFR-09) — บัญชีใหม่เป็น
 * "pending_approval" เสมอ ไม่มีทางลัดให้ login ได้ทันที
 */
app.post("/auth/register", async (req, res) => {
  try {
    const { email, password } = req.body;
    const account = await registerWithEmailPassword(email, password);
    res.status(201).json(account);
  } catch (error) {
    if (error instanceof AuthValidationError) {
      res.status(400).json({ status: "error", message: error.message });
      return;
    }
    internalError(res, error);
  }
});

/**
 * OP-16 เข้าสู่ระบบด้วย Email/Password (ฟีเจอร์ 8, FR-16/FR-18/NFR-09) — ตรวจ approvalStatus
 * และ brute-force lockout ก่อนตรวจ password เสมอ (ดู emailPasswordAuth.service.ts)
 */
app.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const result = await loginWithEmailPassword(email, password);
    res.json(result);
  } catch (error) {
    if (error instanceof AuthValidationError) {
      res.status(400).json({ status: "error", message: error.message });
      return;
    }
    if (error instanceof AuthError) {
      res.status(401).json({ status: "error", message: error.message });
      return;
    }
    internalError(res, error);
  }
});

/** ขอ ID token ใหม่ด้วย refresh token (ไม่ต้องแนบ Authorization — ID token เดิมอาจหมดอายุแล้ว) */
app.post("/auth/refresh", async (req, res) => {
  try {
    res.json(await refreshIdToken(req.body?.refreshToken));
  } catch (error) {
    if (error instanceof AuthError) {
      res.status(401).json({ status: "error", message: error.message });
      return;
    }
    console.error("token refresh error:", error instanceof Error ? error.message : error);
    res.status(500).json({ status: "error", message: "ต่ออายุ session ไม่สำเร็จ" });
  }
});

/**
 * OP-01/OP-02 เข้าสู่ระบบด้วย Provider ID กระทรวงสาธารณสุข (ฟีเจอร์ 7, FR-11) ผ่าน Health ID OAuth —
 * ค่า client_id/secret ตั้งได้ที่หน้า "ตั้งค่าระบบ" (เฉพาะ admin)
 */
app.get("/auth/providerid/status", async (_req, res) => {
  try {
    res.json(await getProviderLoginStatus());
  } catch {
    res.json({ enabled: false });
  }
});

app.post("/auth/providerid/start", async (_req, res) => {
  try {
    res.json(await startProviderLogin());
  } catch (error) {
    if (error instanceof ProviderError) {
      res.status(400).json({ status: "error", message: error.message });
      return;
    }
    internalError(res, error);
  }
});

app.post("/auth/providerid/callback", async (req, res) => {
  try {
    res.json(await completeProviderLogin(req.body?.code, req.body?.state));
  } catch (error) {
    if (error instanceof ProviderError) {
      res.status(400).json({ status: "error", message: error.message });
      return;
    }
    if (error instanceof AuthError) {
      res.status(401).json({ status: "error", message: error.message });
      return;
    }
    console.error("provider login error:", error instanceof Error ? error.message : error);
    res.status(500).json({ status: "error", message: "เข้าสู่ระบบด้วย Provider ID ไม่สำเร็จ" });
  }
});

/** OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP (ฟีเจอร์ 7, FR-12) — ตรวจกับตาราง opduser แบบ read-only */
app.post("/auth/hosxp/login", async (req, res) => {
  try {
    res.json(await loginWithHosxp(req.body?.username, req.body?.password));
  } catch (error) {
    if (error instanceof HosxpUnavailableError) {
      res.status(503).json({ status: "error", message: error.message }); // NFR-08
      return;
    }
    if (error instanceof AuthValidationError) {
      res.status(400).json({ status: "error", message: error.message });
      return;
    }
    if (error instanceof AuthError) {
      res.status(401).json({ status: "error", message: error.message });
      return;
    }
    internalError(res, error);
  }
});

/** ตั้งค่าระบบ (เฉพาะ admin) — ไม่ส่งค่าลับกลับ มีแค่ secretSet บอกว่าตั้งไว้แล้วหรือยัง */
/** สวิตช์การแสดงผลบนหน้าผู้ป่วย — ผู้ใช้ที่ login แล้วทุกคนอ่านได้ (ตั้งค่าได้เฉพาะ admin ที่ PUT /admin/settings) */
app.get("/settings/features", requireAuth, async (_req, res) => {
  try {
    res.json(await getFeatureFlags());
  } catch (error) {
    internalError(res, error);
  }
});

app.get("/admin/settings", requireAuth, requireAdmin, async (_req, res) => {
  try {
    res.json(await getSettingsView());
  } catch (error) {
    internalError(res, error);
  }
});

app.put("/admin/settings", requireAuth, requireAdmin, async (req, res) => {
  try {
    res.json(await updateSettings(req.body ?? {}));
  } catch (error) {
    if (error instanceof SettingsValidationError) {
      res.status(400).json({ status: "error", message: error.message });
      return;
    }
    internalError(res, error);
  }
});

/**
 * OP-17 ดึงรายการบัญชีที่รอการอนุมัติ (ฟีเจอร์ 8, FR-19, บทบาท: ผู้ดูแลระบบเท่านั้น) — บังคับ
 * requireAdmin เมื่อ 2026-09-13 (เดิมเปิดให้เรียกได้โดยไม่ต้อง login เลย ซึ่งขัดกับ api-spec.md
 * ที่ระบุ "บทบาทที่เรียกได้" ไว้ว่าเฉพาะ admin มาตั้งแต่ต้น)
 */
app.get("/admin/accounts/pending", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const accounts = await listPendingAccounts();
    res.json({ accounts });
  } catch (error) {
    internalError(res, error);
  }
});

/**
 * OP-18 พิจารณาบัญชีที่สมัครใหม่ (ฟีเจอร์ 8, FR-19) — 1 operation รวม approve/reject
 * "ผู้พิจารณา" รับเป็น userId ตรงๆ จาก caller (เหมือน OP-10 certifiedByUserId) — บังคับ requireAdmin
 * เมื่อ 2026-09-13 (เดิมเปิดให้เรียกได้โดยไม่ต้อง login เลย)
 *
 * *แก้ไขเมื่อ 2026-09-12/13*: รับ "userRole" เพิ่มเติม (clinician/admin) — มีผลเฉพาะกรณีอนุมัติ
 * เท่านั้น ไม่ระบุ = default "clinician" เสมอ (ดู accountApproval.service.ts)
 */
app.post("/admin/accounts/:userId/decision", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { decision, rejectionReason, reviewedByUserId, userRole } = req.body;
    if (decision !== "approved" && decision !== "rejected") {
      res.status(400).json({
        status: "error",
        message: '"decision" ต้องเป็น "approved" หรือ "rejected"',
      });
      return;
    }
    const account = await decideAccount(
      req.params.userId,
      decision,
      rejectionReason ?? null,
      reviewedByUserId ?? null,
      userRole ?? null
    );
    res.json(account);
  } catch (error) {
    if (error instanceof ApprovalValidationError) {
      res.status(error.message.startsWith("ไม่พบ") ? 404 : 400).json({
        status: "error",
        message: error.message,
      });
      return;
    }
    internalError(res, error);
  }
});

// export app ไว้ให้ automated test เรียกผ่าน HTTP ได้โดยไม่เปิดพอร์ตจริง — เปิดพอร์ตเฉพาะเมื่อรันเป็นโปรแกรมหลัก
export { app };

if (require.main === module) {
  app.listen(port, () => {
    console.log(`track-ncd backend listening on port ${port}`);
  });
}
