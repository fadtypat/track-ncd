import { describe, it, expect, vi, beforeEach } from "vitest";
import { hashPassword, verifyPassword } from "../src/services/password.service";
import { signAccessToken, verifyAccessToken, InvalidTokenError } from "../src/services/tokens.service";
import { findUserByEmail, getPasswordHash, upsertUser } from "../src/repositories/users.repository";
import { registerWithEmailPassword, loginWithEmailPassword, AuthError } from "../src/services/emailPasswordAuth.service";
import { createLoginSession } from "../src/repositories/loginSessions.repository";
import { saveRefreshToken } from "../src/repositories/refreshTokens.repository";

// setup.ts จำลอง verifyAccessToken ไว้สำหรับ test endpoint — ไฟล์นี้ทดสอบตัวจริง
vi.unmock("../src/services/tokens.service");
vi.mock("../src/repositories/users.repository", () => ({
  findUserByEmail: vi.fn(),
  getPasswordHash: vi.fn(),
  upsertUser: vi.fn(),
  createEmailUser: vi.fn(),
  getUser: vi.fn(),
}));
vi.mock("../src/repositories/loginSessions.repository", () => ({ createLoginSession: vi.fn().mockResolvedValue("s1") }));
vi.mock("../src/repositories/refreshTokens.repository", () => ({
  saveRefreshToken: vi.fn(),
  consumeRefreshToken: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  process.env.JWT_SECRET = "unit-test-secret";
});

describe("password hashing (scrypt)", () => {
  it("รหัสผ่านถูกต้องผ่าน / ผิดไม่ผ่าน / ไม่มี hash ไม่ผ่าน", async () => {
    const h = await hashPassword("abc12345");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("abc12345", h)).toBe(true);
    expect(await verifyPassword("abc12346", h)).toBe(false);
    expect(await verifyPassword("abc12345", null)).toBe(false);
  });
  it("hash ของรหัสเดียวกันไม่ซ้ำกัน (salt ต่อผู้ใช้)", async () => {
    expect(await hashPassword("abc12345")).not.toBe(await hashPassword("abc12345"));
  });
});

describe("access token (JWT HS256)", () => {
  it("ออกแล้วตรวจผ่านได้ uid เดิม", async () => {
    expect(await verifyAccessToken(signAccessToken("u1"))).toEqual({ uid: "u1" });
  });
  it("หมดอายุ -> ปฏิเสธ", async () => {
    const t = signAccessToken("u1", Date.now() - 2 * 3600 * 1000);
    await expect(verifyAccessToken(t)).rejects.toBeInstanceOf(InvalidTokenError);
  });
  it("แก้ payload หรือกุญแจต่าง -> ปฏิเสธ", async () => {
    const [h, , s] = signAccessToken("u1").split(".");
    const forged = `${h}.${Buffer.from(JSON.stringify({ sub: "admin", exp: 9999999999 })).toString("base64url")}.${s}`;
    await expect(verifyAccessToken(forged)).rejects.toBeInstanceOf(InvalidTokenError);
  });
  it("alg=none -> ปฏิเสธ", async () => {
    const h = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
    const b = Buffer.from(JSON.stringify({ sub: "u1", exp: 9999999999 })).toString("base64url");
    await expect(verifyAccessToken(`${h}.${b}.`)).rejects.toBeInstanceOf(InvalidTokenError);
  });
  it("สตริงมั่ว -> ปฏิเสธ", async () => {
    await expect(verifyAccessToken("abc")).rejects.toBeInstanceOf(InvalidTokenError);
  });
});

describe("email/password (local)", () => {
  it("สมัคร: email ซ้ำ -> ValidationError, รหัสผ่านอ่อน -> ValidationError", async () => {
    vi.mocked(findUserByEmail).mockResolvedValue({ id: "x" } as never);
    await expect(registerWithEmailPassword("a@b.c", "abc12345")).rejects.toThrow("ถูกใช้สมัคร");
    await expect(registerWithEmailPassword("a@b.c", "short")).rejects.toThrow("รหัสผ่าน");
  });

  const approved = { id: "u1", approvalStatus: "approved", failedLoginAttempts: 0, lockedUntil: null, userRole: "clinician" };

  it("login สำเร็จ -> ออก token + รีเซ็ตตัวนับ", async () => {
    vi.mocked(findUserByEmail).mockResolvedValue(approved as never);
    vi.mocked(getPasswordHash).mockResolvedValue(await hashPassword("abc12345"));
    const res = await loginWithEmailPassword("a@b.c", "abc12345");
    expect(res.userId).toBe("u1");
    expect(await verifyAccessToken(res.idToken)).toEqual({ uid: "u1" });
    expect(saveRefreshToken).toHaveBeenCalledOnce();
    expect(upsertUser).toHaveBeenCalledWith("u1", { failedLoginAttempts: 0, lockedUntil: null });
    expect(createLoginSession).toHaveBeenCalledWith("u1", "email_password");
  });

  it("รหัสผิด -> นับ attempt, ครบ 5 -> ล็อก", async () => {
    vi.mocked(findUserByEmail).mockResolvedValue({ ...approved, failedLoginAttempts: 4 } as never);
    vi.mocked(getPasswordHash).mockResolvedValue(await hashPassword("abc12345"));
    await expect(loginWithEmailPassword("a@b.c", "wrong123")).rejects.toThrow("ล็อก");
    const arg = vi.mocked(upsertUser).mock.calls[0][1] as { failedLoginAttempts: number; lockedUntil: Date };
    expect(arg.failedLoginAttempts).toBe(5);
    expect(arg.lockedUntil.getTime()).toBeGreaterThan(Date.now());
  });

  it("บัญชีถูกล็อกอยู่ -> ปฏิเสธโดยไม่ตรวจรหัส", async () => {
    vi.mocked(findUserByEmail).mockResolvedValue({ ...approved, lockedUntil: new Date(Date.now() + 60000) } as never);
    await expect(loginWithEmailPassword("a@b.c", "abc12345")).rejects.toBeInstanceOf(AuthError);
    expect(getPasswordHash).not.toHaveBeenCalled();
  });

  it("บัญชีรออนุมัติ -> ปฏิเสธ", async () => {
    vi.mocked(findUserByEmail).mockResolvedValue({ ...approved, approvalStatus: "pending_approval" } as never);
    await expect(loginWithEmailPassword("a@b.c", "abc12345")).rejects.toThrow("รอการอนุมัติ");
  });
});
