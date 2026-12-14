import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { verifyAccessToken } from "../src/services/tokens.service";

import { app } from "../src/index";
import { mysqlPool } from "../src/config/mysql";
import { getUser } from "../src/repositories/users.repository";
import { certifyNcdCriteriaSet, listNcdCriteriaSets } from "../src/repositories/ncdCriteriaSets.repository";
import { loadActiveCriteriaSet } from "../src/repositories/ncdRiskCriteria.repository";
import { assessPatientByNcdCriteria, CriteriaNotCertifiedError } from "../src/services/ncdRiskAssessment.service";
import { getPatientRiskInputs } from "../src/repositories/hosxpPatients.repository";

// route-level: mock เฉพาะ repository ที่เข้าถึงข้อมูล (ส่วน SQL ทดสอบแยกด้านล่างโดยใช้ของจริง)
vi.mock("../src/repositories/users.repository", () => ({ getUser: vi.fn() }));
vi.mock("../src/repositories/auditLogEntries.repository", () => ({ createAuditLogEntry: vi.fn() }));
vi.mock("../src/repositories/hosxpPatients.repository", () => ({
  getPatientDetail: vi.fn(),
  listPatientsBasic: vi.fn(),
  getPatientRiskInputs: vi.fn(),
}));

const verifyIdToken = verifyAccessToken as unknown as ReturnType<typeof vi.fn>;
const query = mysqlPool.query as unknown as ReturnType<typeof vi.fn>;
const AUTH = { Authorization: "Bearer test-token" };

function loginAs(uid: string, userRole: "admin" | "clinician") {
  verifyIdToken.mockResolvedValue({ uid });
  vi.mocked(getUser).mockResolvedValue({ accountStatus: "active", userRole, fullName: `ชื่อของ ${uid}` } as never);
}

beforeEach(() => {
  query.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  delete process.env.NCD_ALLOW_DRAFT_CRITERIA;
});

/** ทดสอบการรับรองผ่าน HTTP — repository ของชุดเกณฑ์ถูกแทนด้วยข้อมูลจำลองผ่าน mysqlPool.query */
describe("รับรองชุดเกณฑ์ ncd_* — สิทธิ์และการตรวจ input (POST certify)", () => {
  it("ไม่ได้ login → 401 และไม่แตะฐานข้อมูล", async () => {
    const res = await request(app).post("/ncd-criteria-sets/2/certify").send({ confirm: true });

    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("clinician → 403 รับรองไม่ได้ และไม่แตะฐานข้อมูล", async () => {
    loginAs("u-clin", "clinician");

    const res = await request(app).post("/ncd-criteria-sets/2/certify").set(AUTH).send({ confirm: true });

    expect(res.status).toBe(403);
    expect(query).not.toHaveBeenCalled();
  });

  it.each(["abc", "0", "-1", "1.5"])("admin ส่งรหัสชุดเกณฑ์ไม่ถูกต้อง (%s) → 400", async (badId) => {
    loginAs("u-admin", "admin");

    const res = await request(app).post(`/ncd-criteria-sets/${badId}/certify`).set(AUTH).send({ confirm: true });

    expect(res.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ["ไม่มี body", undefined],
    ["confirm=false", { confirm: false }],
    ["confirm เป็นสตริง 'true'", { confirm: "true" }],
    ["confirm=1", { confirm: 1 }],
  ])("admin ไม่ยืนยันอย่างชัดเจน (%s) → 400 และไม่รับรอง", async (_label, body) => {
    loginAs("u-admin", "admin");

    const res = await request(app)
      .post("/ncd-criteria-sets/2/certify")
      .set(AUTH)
      .send(body as object | undefined);

    expect(res.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
});

describe("รับรองชุดเกณฑ์ ncd_* — ผลการรับรอง", () => {
  beforeEach(() => loginAs("u-admin", "admin"));

  it("admin + confirm=true + ชุดเป็น draft → 200 และบันทึกผู้รับรองจาก token ไม่ใช่จาก body", async () => {
    query.mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await request(app)
      .post("/ncd-criteria-sets/2/certify")
      .set(AUTH)
      .send({ confirm: true, certifiedByUserId: "u-impostor", certified_by: "u-impostor" });

    expect(res.status).toBe(200);
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain("UPDATE ncd_criteria_sets");
    expect(sql).toContain("status = 'draft'"); // เปลี่ยนได้เฉพาะ draft -> certified
    expect(params).toEqual(["u-admin", 2]);
  });

  it("ชุดเกณฑ์ที่รับรองแล้ว → 409 (รับรองซ้ำไม่ได้)", async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]).mockResolvedValueOnce([[{ status: "certified" }]]);

    const res = await request(app).post("/ncd-criteria-sets/2/certify").set(AUTH).send({ confirm: true });

    expect(res.status).toBe(409);
  });

  it("ไม่พบชุดเกณฑ์ → 404", async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]).mockResolvedValueOnce([[]]);

    const res = await request(app).post("/ncd-criteria-sets/99/certify").set(AUTH).send({ confirm: true });

    expect(res.status).toBe(404);
  });

  it("ฐานข้อมูลล้มเหลว → 500 ข้อความกลาง ไม่รั่วรายละเอียดภายใน", async () => {
    query.mockRejectedValueOnce(new Error("ER_ACCESS_DENIED for user 'root'@'10.0.0.5'"));

    const res = await request(app).post("/ncd-criteria-sets/2/certify").set(AUTH).send({ confirm: true });

    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("root");
    expect(JSON.stringify(res.body)).not.toContain("10.0.0.5");
  });
});

describe("รายการชุดเกณฑ์ ncd_* (GET) — canCertify ตามบทบาท", () => {
  const setRow = {
    id: 2, code: "ncd_v1", name: "ชุดเกณฑ์", status: "certified", source_url: null, source_note: null,
    created_at: "2026-12-10 00:00:00", certified_by: "u-admin", certified_at: "2026-12-10 10:00:00",
  };

  function mockListQueries() {
    // sets, notes, แล้วนับจำนวนรายการเกณฑ์อีก 6 ตาราง
    query
      .mockResolvedValueOnce([[setRow]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValue([[{ n: 3 }]]);
  }

  it("clinician ดูรายการได้ แต่ canCertify = false", async () => {
    loginAs("u-clin", "clinician");
    mockListQueries();

    const res = await request(app).get("/ncd-criteria-sets").set(AUTH);

    expect(res.status).toBe(200);
    expect(res.body.canCertify).toBe(false);
    expect(res.body.sets).toHaveLength(1);
    expect(res.body.sets[0]).toMatchObject({ id: 2, status: "certified", certifiedByUserId: "u-admin" });
  });

  it("admin → canCertify = true และแสดงชื่อผู้รับรอง", async () => {
    loginAs("u-admin", "admin");
    mockListQueries();

    const res = await request(app).get("/ncd-criteria-sets").set(AUTH);

    expect(res.status).toBe(200);
    expect(res.body.canCertify).toBe(true);
    expect(res.body.sets[0].certifiedByName).toBe("ชื่อของ u-admin");
  });

  it("ไม่ได้ login → 401", async () => {
    expect((await request(app).get("/ncd-criteria-sets")).status).toBe(401);
  });
});

describe("NFR-04 — ใช้เฉพาะชุดเกณฑ์ที่รับรองแล้วในการประเมินผู้ป่วย", () => {
  it("SQL เลือกชุดโหลดเฉพาะ certified เมื่อไม่ได้เปิดสวิตช์ draft", async () => {
    query.mockResolvedValueOnce([[]]);

    const set = await loadActiveCriteriaSet();

    expect(set).toBeNull();
    const sql: string = query.mock.calls[0][0];
    expect(sql).toContain("status = 'certified'");
    expect(sql).not.toContain("'draft'");
  });

  it("ค่า NCD_ALLOW_DRAFT_CRITERIA อื่นที่ไม่ใช่ 'true' (เช่น '1', 'TRUE') ไม่เปิดให้ใช้ชุด draft", async () => {
    for (const value of ["1", "TRUE", "yes", ""]) {
      process.env.NCD_ALLOW_DRAFT_CRITERIA = value;
      query.mockResolvedValueOnce([[]]);
      await loadActiveCriteriaSet();
    }
    for (const call of query.mock.calls) expect(call[0]).not.toContain("'draft'");
  });

  it("เปิดสวิตช์ NCD_ALLOW_DRAFT_CRITERIA=true → โหลดชุด draft ได้ แต่เรียงชุด certified ก่อนเสมอ", async () => {
    process.env.NCD_ALLOW_DRAFT_CRITERIA = "true";
    query.mockResolvedValueOnce([[]]);

    await loadActiveCriteriaSet();

    const sql: string = query.mock.calls[0][0];
    expect(sql).toContain("OR status = 'draft'");
    expect(sql).toContain("ORDER BY (status = 'certified') DESC");
  });

  it("ไม่มีชุดที่รับรอง → ประเมินผู้ป่วยไม่ได้ (CriteriaNotCertifiedError) ไม่ถอยไปใช้ผลต่ำ/ชุด draft", async () => {
    vi.mocked(getPatientRiskInputs).mockResolvedValue({ hn: "000123" } as never);
    query.mockResolvedValueOnce([[]]); // ไม่มีชุดที่ใช้งานได้

    await expect(assessPatientByNcdCriteria("000123")).rejects.toBeInstanceOf(CriteriaNotCertifiedError);
  });

  it("GET /patients/:hn/ncd-risk-assessment เมื่อไม่มีชุดที่รับรอง → 409 (ไม่ใช่ผลความเสี่ยงต่ำ)", async () => {
    loginAs("u-clin", "clinician");
    vi.mocked(getPatientRiskInputs).mockResolvedValue({ hn: "000123" } as never);
    query.mockResolvedValueOnce([[]]);

    const res = await request(app).get("/patients/000123/ncd-risk-assessment").set(AUTH);

    expect(res.status).toBe(409);
    expect(res.body.message).toContain("ยังไม่มีชุดเกณฑ์");
    expect(res.body.overall).toBeUndefined();
  });
});

describe("repository — certifyNcdCriteriaSet", () => {
  it("UPDATE สำเร็จ 1 แถว → 'certified'", async () => {
    query.mockResolvedValueOnce([{ affectedRows: 1 }]);
    await expect(certifyNcdCriteriaSet(2, "u-admin")).resolves.toBe("certified");
  });

  it("UPDATE ไม่กระทบแถวและมีชุดอยู่ → 'already_certified'", async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]).mockResolvedValueOnce([[{ status: "certified" }]]);
    await expect(certifyNcdCriteriaSet(2, "u-admin")).resolves.toBe("already_certified");
  });

  it("UPDATE ไม่กระทบแถวและไม่มีชุด → 'not_found'", async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]).mockResolvedValueOnce([[]]);
    await expect(certifyNcdCriteriaSet(99, "u-admin")).resolves.toBe("not_found");
  });

  it("listNcdCriteriaSets คืนชุดว่างเมื่อไม่มีข้อมูล", async () => {
    query.mockResolvedValueOnce([[]]).mockResolvedValueOnce([[]]);
    await expect(listNcdCriteriaSets()).resolves.toEqual([]);
  });
});
