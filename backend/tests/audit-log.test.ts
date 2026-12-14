import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { verifyAccessToken } from "../src/services/tokens.service";

import { app } from "../src/index";
import { getUser } from "../src/repositories/users.repository";
import { createAuditLogEntry } from "../src/repositories/auditLogEntries.repository";
import { getPatientDetail, listPatientsBasic } from "../src/repositories/hosxpPatients.repository";
import { getDashboardSummary } from "../src/repositories/dashboardAppointments.repository";
import { assessPatientByNcdCriteria, CriteriaNotCertifiedError } from "../src/services/ncdRiskAssessment.service";

vi.mock("../src/repositories/users.repository", () => ({ getUser: vi.fn() }));
vi.mock("../src/repositories/auditLogEntries.repository", () => ({ createAuditLogEntry: vi.fn() }));
vi.mock("../src/repositories/hosxpPatients.repository", () => ({
  getPatientDetail: vi.fn(),
  listPatientsBasic: vi.fn(),
  getPatientRiskInputs: vi.fn(),
}));
vi.mock("../src/repositories/dashboardAppointments.repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/repositories/dashboardAppointments.repository")>()),
  getDashboardSummary: vi.fn(),
  listPatientAppointments: vi.fn(),
}));
vi.mock("../src/services/ncdRiskAssessment.service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/ncdRiskAssessment.service")>()),
  assessPatientByNcdCriteria: vi.fn(),
}));

const verifyIdToken = verifyAccessToken as unknown as ReturnType<typeof vi.fn>;
const audit = vi.mocked(createAuditLogEntry);

const AUTH = { Authorization: "Bearer test-token" };

function loginAs(uid: string, user: Record<string, unknown> | null) {
  verifyIdToken.mockResolvedValue({ uid });
  vi.mocked(getUser).mockResolvedValue(user as never);
}

const activeClinician = { accountStatus: "active", userRole: "clinician", fullName: "หมอ ทดสอบ" };

beforeEach(() => {
  audit.mockResolvedValue("entry-id");
  loginAs("u-clinician", activeClinician);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("NFR-05 audit log — การเข้าถึงรายผู้ป่วยที่สำเร็จ", () => {
  it("GET /patients/:hn สำเร็จ → บันทึก 1 รายการ มี HN, ผู้ใช้, scope=patient, result=success", async () => {
    vi.mocked(getPatientDetail).mockResolvedValue({ hn: "000123" } as never);

    const res = await request(app).get("/patients/000123").set(AUTH);

    expect(res.status).toBe(200);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith({
      patientHN: "000123",
      scope: "patient",
      accessedByUserId: "u-clinician",
      result: "success",
      reason: null,
    });
  });

  it("GET /patients/:hn/ncd-risk-assessment สำเร็จ → บันทึก 1 รายการต่อ 1 การเรียก", async () => {
    vi.mocked(assessPatientByNcdCriteria).mockResolvedValue({ overall: "low" } as never);

    const res = await request(app).get("/patients/000123/ncd-risk-assessment").set(AUTH);

    expect(res.status).toBe(200);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ patientHN: "000123", scope: "patient", result: "success" }));
  });

  it("ไม่พบผู้ป่วย (404) → ไม่บันทึกว่าเข้าถึงสำเร็จ", async () => {
    vi.mocked(getPatientDetail).mockResolvedValue(null as never);

    const res = await request(app).get("/patients/999999").set(AUTH);

    expect(res.status).toBe(404);
    expect(audit).not.toHaveBeenCalled();
  });

  it("ยังไม่มีชุดเกณฑ์ที่รับรอง (409) → ไม่บันทึกว่าเข้าถึงสำเร็จ เพราะไม่ได้ส่งข้อมูลประเมินให้", async () => {
    vi.mocked(assessPatientByNcdCriteria).mockRejectedValue(new CriteriaNotCertifiedError());

    const res = await request(app).get("/patients/000123/ncd-risk-assessment").set(AUTH);

    expect(res.status).toBe(409);
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("NFR-05 audit log — ข้อมูลระดับรวม (ไม่ผูกผู้ป่วยรายเดียว)", () => {
  it("GET /patients (รายชื่อผู้ป่วย) → 1 รายการ HN เป็น null scope=patient_list", async () => {
    vi.mocked(listPatientsBasic).mockResolvedValue([] as never);

    const res = await request(app).get("/patients").set(AUTH);

    expect(res.status).toBe(200);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith({
      patientHN: null,
      scope: "patient_list",
      accessedByUserId: "u-clinician",
      result: "success",
      reason: null,
    });
  });

  it("GET /dashboard/summary → 1 รายการ HN เป็น null scope=dashboard", async () => {
    vi.mocked(getDashboardSummary).mockResolvedValue({} as never);

    const res = await request(app).get("/dashboard/summary").set(AUTH);

    expect(res.status).toBe(200);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ patientHN: null, scope: "dashboard", result: "success" }));
  });

  it("พารามิเตอร์วันที่ผิดรูปแบบ (400) → ไม่บันทึก", async () => {
    const res = await request(app).get("/dashboard/summary?from=not-a-date").set(AUTH);

    expect(res.status).toBe(400);
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("NFR-05 audit log — การถูกปฏิเสธ", () => {
  it("บัญชีถูกระงับ + เรียกข้อมูลรายผู้ป่วย → 401 และบันทึก denied พร้อมเหตุผล", async () => {
    loginAs("u-suspended", { accountStatus: "suspended", userRole: "clinician" });

    const res = await request(app).get("/patients/000123").set(AUTH);

    expect(res.status).toBe(401);
    expect(getPatientDetail).not.toHaveBeenCalled();
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith({
      patientHN: "000123",
      scope: "patient",
      accessedByUserId: "u-suspended",
      result: "denied",
      reason: expect.stringContaining("ไม่อยู่ในสถานะใช้งานได้"),
    });
  });

  it("token ถูกต้องแต่ไม่พบบัญชีผู้ใช้ → 401 และบันทึก denied เหตุผล 'ไม่พบบัญชีผู้ใช้'", async () => {
    loginAs("u-ghost", null);

    const res = await request(app).get("/patients/000123").set(AUTH);

    expect(res.status).toBe(401);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ accessedByUserId: "u-ghost", result: "denied", reason: "ไม่พบบัญชีผู้ใช้" })
    );
  });

  it("การบันทึก denied ล้มเหลว → ยังต้องปฏิเสธ (401) เหมือนเดิม ไม่เปลี่ยนผลเป็น 500", async () => {
    loginAs("u-suspended", { accountStatus: "suspended", userRole: "clinician" });
    audit.mockRejectedValue(new Error("firestore down"));

    const res = await request(app).get("/patients/000123").set(AUTH);

    expect(res.status).toBe(401);
  });

  // ช่องว่างที่ทราบอยู่แล้ว (backlog NFR-05): denied บันทึกเฉพาะการเรียกรายผู้ป่วยด้วยบัญชีที่ไม่ active
  it("บัญชีถูกระงับ + เรียกรายชื่อผู้ป่วย/dashboard → 401 แต่ยังไม่บันทึก denied (พฤติกรรมปัจจุบัน)", async () => {
    loginAs("u-suspended", { accountStatus: "suspended", userRole: "clinician" });

    expect((await request(app).get("/patients").set(AUTH)).status).toBe(401);
    expect((await request(app).get("/dashboard/summary").set(AUTH)).status).toBe(401);
    expect(audit).not.toHaveBeenCalled();
  });

  it("ไม่แนบ token หรือ token ใช้ไม่ได้ → 401 และไม่บันทึก (ไม่ทราบตัวผู้ใช้)", async () => {
    expect((await request(app).get("/patients/000123")).status).toBe(401);

    verifyIdToken.mockRejectedValue(new Error("expired"));
    expect((await request(app).get("/patients/000123").set(AUTH)).status).toBe(401);

    expect(getPatientDetail).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("NFR-05 audit log — ความล้มเหลวของการบันทึกฝั่งสำเร็จ", () => {
  it("บันทึก audit ไม่ได้ → ไม่ส่งข้อมูลผู้ป่วยกลับ (500 ข้อความกลาง ไม่รั่วรายละเอียดภายใน)", async () => {
    vi.mocked(getPatientDetail).mockResolvedValue({ hn: "000123", fullName: "ผู้ป่วยลับ" } as never);
    audit.mockRejectedValue(new Error("firestore down: host=internal"));

    const res = await request(app).get("/patients/000123").set(AUTH);

    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("ผู้ป่วยลับ");
    expect(JSON.stringify(res.body)).not.toContain("internal");
  });
});
