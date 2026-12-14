import { describe, it, expect, vi, beforeEach } from "vitest";
import { mysqlPool } from "../src/config/mysql";
import { createAuditLogEntry } from "../src/repositories/auditLogEntries.repository";
import { listNcdGroups, upsertNcdGroup } from "../src/repositories/ncdGroups.repository";
import { createLoginSession } from "../src/repositories/loginSessions.repository";
import { getActiveLock, recordFailure } from "../src/repositories/hosxpLoginAttempts.repository";

/** ข้อมูลของระบบย้ายจาก Firestore มา MySQL trackncd (2026-12-14) — ตรวจ SQL/พารามิเตอร์ของ repository โดย mock pool */
const query = vi.mocked(mysqlPool.query);
const getConnection = vi.mocked(mysqlPool.getConnection);

beforeEach(() => {
  query.mockReset();
  getConnection.mockReset();
});

describe("audit_log_entries", () => {
  it("INSERT 1 แถวต่อ 1 รายการ, scope ค่าเริ่มต้น patient, คืน id เป็นสตริง", async () => {
    query.mockResolvedValueOnce([{ insertId: 42 }, undefined] as never);
    const id = await createAuditLogEntry({ patientHN: "HN1", accessedByUserId: "u1", result: "success", reason: null });
    expect(id).toBe("42");
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toMatch(/INSERT INTO audit_log_entries/);
    expect(sql).not.toMatch(/UPDATE|DELETE/);
    expect(params).toEqual(["HN1", "patient", "u1", "success", null]);
  });

  it("scope patient_list ไม่มี HN (null)", async () => {
    query.mockResolvedValueOnce([{ insertId: 1 }, undefined] as never);
    await createAuditLogEntry({ patientHN: null, scope: "patient_list", accessedByUserId: "u1", result: "success", reason: null });
    expect((query.mock.calls[0][1] as unknown[]).slice(0, 2)).toEqual([null, "patient_list"]);
  });
});

describe("ncd_groups", () => {
  it("listNcdGroups แปลง icd10_range เป็น icd10Range", async () => {
    query.mockResolvedValueOnce([[{ id: "hypertension", name: "โรคความดันโลหิตสูง", icd10_range: "I10-I15" }], undefined] as never);
    expect(await listNcdGroups()).toEqual([{ id: "hypertension", name: "โรคความดันโลหิตสูง", icd10Range: "I10-I15" }]);
  });

  it("upsertNcdGroup ใช้ ON DUPLICATE KEY UPDATE (seed รันซ้ำได้)", async () => {
    query.mockResolvedValueOnce([{}, undefined] as never);
    await upsertNcdGroup("copd", { name: "โรคถุงลมโป่งพอง", icd10Range: "J44" });
    expect(query.mock.calls[0][0]).toMatch(/ON DUPLICATE KEY UPDATE/);
  });
});

describe("login_sessions", () => {
  it("createLoginSession เก็บ user_id และวิธีล็อกอิน", async () => {
    query.mockResolvedValueOnce([{ insertId: 7 }, undefined] as never);
    expect(await createLoginSession("u1", "hosxp")).toBe("7");
    expect(query.mock.calls[0][1]).toEqual(["u1", "hosxp"]);
  });
});

describe("hosxp_login_attempts", () => {
  function fakeConn(existing: { failed_attempts: number; expired: number } | null) {
    const conn = {
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
      query: vi.fn().mockResolvedValueOnce([existing ? [existing] : [], undefined]).mockResolvedValueOnce([{}, undefined]),
    };
    getConnection.mockResolvedValueOnce(conn as never);
    return conn;
  }

  it("ครั้งที่ยังไม่ถึงเพดาน = ไม่ล็อก (locked_until NULL)", async () => {
    const conn = fakeConn({ failed_attempts: 1, expired: 0 });
    expect(await recordFailure("User1", 5, 15)).toBe(false);
    const [sql, params] = conn.query.mock.calls[1] as [string, unknown[]];
    expect(sql).toMatch(/NULL/);
    expect(params).toEqual(["user1", 2]);
    expect(conn.commit).toHaveBeenCalled();
    expect(conn.release).toHaveBeenCalled();
  });

  it("ครั้งที่ถึงเพดาน = ล็อกตามนาทีที่กำหนด", async () => {
    const conn = fakeConn({ failed_attempts: 4, expired: 0 });
    expect(await recordFailure("user1", 5, 15)).toBe(true);
    expect(conn.query.mock.calls[1][1]).toEqual(["user1", 5, 15]);
  });

  it("การล็อกเดิมหมดอายุแล้ว = เริ่มนับใหม่จาก 1", async () => {
    const conn = fakeConn({ failed_attempts: 5, expired: 1 });
    expect(await recordFailure("user1", 5, 15)).toBe(false);
    expect(conn.query.mock.calls[1][1]).toEqual(["user1", 1]);
  });

  it("ผิดพลาดกลางทาง = rollback และคืน connection", async () => {
    const conn = { beginTransaction: vi.fn(), commit: vi.fn(), rollback: vi.fn(), release: vi.fn(), query: vi.fn().mockRejectedValue(new Error("db")) };
    getConnection.mockResolvedValueOnce(conn as never);
    await expect(recordFailure("user1", 5, 15)).rejects.toThrow("db");
    expect(conn.rollback).toHaveBeenCalled();
    expect(conn.release).toHaveBeenCalled();
  });

  it("getActiveLock คืน null เมื่อไม่ถูกล็อก และคืนเวลาเมื่อยังล็อก", async () => {
    query.mockResolvedValueOnce([[], undefined] as never);
    expect(await getActiveLock("x")).toBeNull();
    query.mockResolvedValueOnce([[{ locked_until: "2026-12-14 10:15:00.000" }], undefined] as never);
    expect((await getActiveLock("x"))?.toISOString()).toBe("2026-12-14T10:15:00.000Z");
  });
});
