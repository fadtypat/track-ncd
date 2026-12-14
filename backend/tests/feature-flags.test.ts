import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { verifyAccessToken } from "../src/services/tokens.service";
import { app } from "../src/index";
import { getUser } from "../src/repositories/users.repository";
import { createAuditLogEntry } from "../src/repositories/auditLogEntries.repository";
import { assessPatientCareGaps } from "../src/services/careGapPatient.service";
import { assessPatientByNcdCriteria } from "../src/services/ncdRiskAssessment.service";
import { getFeatureFlags } from "../src/services/settings.service";

vi.mock("../src/repositories/users.repository", () => ({ getUser: vi.fn() }));
vi.mock("../src/repositories/auditLogEntries.repository", () => ({ createAuditLogEntry: vi.fn() }));
vi.mock("../src/services/careGapPatient.service", () => ({ assessPatientCareGaps: vi.fn() }));
vi.mock("../src/services/ncdRiskAssessment.service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/ncdRiskAssessment.service")>()),
  assessPatientByNcdCriteria: vi.fn(),
}));
vi.mock("../src/services/settings.service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/settings.service")>()),
  getFeatureFlags: vi.fn(),
}));

const AUTH = { Authorization: "Bearer test-token" };
const flags = vi.mocked(getFeatureFlags);
const audit = vi.mocked(createAuditLogEntry);
const ASSESSMENT = { hn: "H1", summary: { status: "composed", text: "x", disclaimer: "y" }, overall: { level: "low" } };

beforeEach(() => {
  vi.clearAllMocks();
  audit.mockResolvedValue("id");
  vi.mocked(verifyAccessToken).mockResolvedValue({ uid: "u1" } as never);
  vi.mocked(getUser).mockResolvedValue({ accountStatus: "active", userRole: "clinician", fullName: "หมอ" } as never);
  vi.mocked(assessPatientByNcdCriteria).mockResolvedValue(structuredClone(ASSESSMENT) as never);
  vi.mocked(assessPatientCareGaps).mockResolvedValue({ hn: "H1", gapCount: 0 } as never);
});

describe("สวิตช์แสดงผลบนหน้าผู้ป่วย (admin ตั้งค่า)", () => {
  it("GET /settings/features คืนค่าสวิตช์ให้ผู้ใช้ที่ login แล้ว", async () => {
    flags.mockResolvedValue({ showPatientSummary: false, showCareGaps: true });
    const res = await request(app).get("/settings/features").set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ showPatientSummary: false, showCareGaps: true });
  });

  it("GET /settings/features ไม่ login → 401", async () => {
    expect((await request(app).get("/settings/features")).status).toBe(401);
  });

  it("เปิดข้อความสรุป → ผลประเมินมี summary", async () => {
    flags.mockResolvedValue({ showPatientSummary: true, showCareGaps: true });
    const res = await request(app).get("/patients/H1/ncd-risk-assessment").set(AUTH);
    expect(res.body.summary.status).toBe("composed");
  });

  it("ปิดข้อความสรุป → ไม่ส่ง summary แต่ผลประเมินและ audit ยังเหมือนเดิม", async () => {
    flags.mockResolvedValue({ showPatientSummary: false, showCareGaps: true });
    const res = await request(app).get("/patients/H1/ncd-risk-assessment").set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.summary).toBeUndefined();
    expect(res.body.overall.level).toBe("low");
    expect(audit).toHaveBeenCalledTimes(1);
  });

  it("ปิด care gap → 403 ไม่ประเมินและไม่บันทึก audit", async () => {
    flags.mockResolvedValue({ showPatientSummary: true, showCareGaps: false });
    const res = await request(app).get("/patients/H1/care-gaps").set(AUTH);
    expect(res.status).toBe(403);
    expect(assessPatientCareGaps).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it("เปิด care gap → 200 ตามปกติ", async () => {
    flags.mockResolvedValue({ showPatientSummary: true, showCareGaps: true });
    expect((await request(app).get("/patients/H1/care-gaps").set(AUTH)).status).toBe(200);
  });
});
