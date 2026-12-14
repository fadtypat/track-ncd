import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { verifyAccessToken } from "../src/services/tokens.service";

import { app } from "../src/index";
import { HosxpUnavailableError } from "../src/config/mysql";
import { getUser } from "../src/repositories/users.repository";
import { createAuditLogEntry } from "../src/repositories/auditLogEntries.repository";
import { assessPatientCareGaps } from "../src/services/careGapPatient.service";
import { CriteriaNotCertifiedError } from "../src/services/ncdRiskAssessment.service";

vi.mock("../src/repositories/users.repository", () => ({ getUser: vi.fn() }));
vi.mock("../src/repositories/auditLogEntries.repository", () => ({ createAuditLogEntry: vi.fn() }));
vi.mock("../src/services/careGapPatient.service", () => ({ assessPatientCareGaps: vi.fn() }));

const verifyIdToken = verifyAccessToken as unknown as ReturnType<typeof vi.fn>;
const audit = vi.mocked(createAuditLogEntry);
const AUTH = { Authorization: "Bearer test-token" };

function loginAs(uid: string, user: Record<string, unknown> | null) {
  verifyIdToken.mockResolvedValue({ uid });
  vi.mocked(getUser).mockResolvedValue(user as never);
}

const RESULT = { hn: "HN-TEST-CG01", gapCount: 1, items: [], upcrWarning: true };

beforeEach(() => {
  vi.clearAllMocks();
  audit.mockResolvedValue("entry-id");
  loginAs("u-clinician", { accountStatus: "active", userRole: "clinician", fullName: "หมอ ทดสอบ" });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("OP-22 GET /patients/:hn/care-gaps", () => {
  it("สำเร็จ → 200 พร้อมผล และบันทึก audit 1 รายการต่อ 1 การเรียก (NFR-05)", async () => {
    vi.mocked(assessPatientCareGaps).mockResolvedValue(RESULT as never);
    const res = await request(app).get("/patients/HN-TEST-CG01/care-gaps").set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.gapCount).toBe(1);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ patientHN: "HN-TEST-CG01", scope: "patient", result: "success" }));
  });

  it("เรียกสองครั้ง → audit สองรายการ (หนึ่งรายการต่อหนึ่งการเรียก)", async () => {
    vi.mocked(assessPatientCareGaps).mockResolvedValue(RESULT as never);
    await request(app).get("/patients/HN-TEST-CG01/care-gaps").set(AUTH);
    await request(app).get("/patients/HN-TEST-CG01/care-gaps").set(AUTH);
    expect(audit).toHaveBeenCalledTimes(2);
  });

  it("ไม่ได้ login → 401 และไม่เรียกการประเมิน", async () => {
    const res = await request(app).get("/patients/HN-TEST-CG01/care-gaps");
    expect(res.status).toBe(401);
    expect(assessPatientCareGaps).not.toHaveBeenCalled();
  });

  it("ไม่พบผู้ป่วย → 404 และไม่บันทึกว่าเข้าถึงสำเร็จ", async () => {
    vi.mocked(assessPatientCareGaps).mockResolvedValue(null);
    const res = await request(app).get("/patients/HN-NONE/care-gaps").set(AUTH);
    expect(res.status).toBe(404);
    expect(audit).not.toHaveBeenCalled();
  });

  it("ไม่มีชุดเกณฑ์ที่รับรอง → 409 (NFR-04) ไม่ใช่ผลว่าง", async () => {
    vi.mocked(assessPatientCareGaps).mockRejectedValue(new CriteriaNotCertifiedError());
    const res = await request(app).get("/patients/HN-TEST-CG01/care-gaps").set(AUTH);
    expect(res.status).toBe(409);
    expect(audit).not.toHaveBeenCalled();
  });

  it("HOSXP เชื่อมต่อไม่ได้ → 503 (NFR-08)", async () => {
    vi.mocked(assessPatientCareGaps).mockRejectedValue(new HosxpUnavailableError("down"));
    const res = await request(app).get("/patients/HN-TEST-CG01/care-gaps").set(AUTH);
    expect(res.status).toBe(503);
    expect(audit).not.toHaveBeenCalled();
  });

  it("บันทึก audit ไม่สำเร็จ → 500 (ไม่คืนผลโดยไม่มีหลักฐานการเข้าถึง)", async () => {
    vi.mocked(assessPatientCareGaps).mockResolvedValue(RESULT as never);
    audit.mockRejectedValue(new Error("firestore down"));
    const res = await request(app).get("/patients/HN-TEST-CG01/care-gaps").set(AUTH);
    expect(res.status).toBe(500);
    expect(res.body.gapCount).toBeUndefined();
  });
});
