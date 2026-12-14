import { describe, it, expect, vi, beforeEach } from "vitest";
import { mysqlPool } from "../src/config/mysql";
import { createEmailUser, findUserByEmail } from "../src/repositories/users.repository";
import { ensureInitialAdmin } from "../src/services/initialAdmin.service";

vi.mock("../src/repositories/users.repository", () => ({ createEmailUser: vi.fn(), findUserByEmail: vi.fn() }));

const countAdmins = (n: number) => vi.mocked(mysqlPool.query).mockResolvedValue([[{ n }], []] as never);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(findUserByEmail).mockResolvedValue(null as never);
});

describe("ensureInitialAdmin", () => {
  it("ไม่ตั้งค่า → ข้าม ไม่แตะฐานข้อมูล", async () => {
    expect(await ensureInitialAdmin(undefined, undefined)).toBe("skipped_no_config");
    expect(await ensureInitialAdmin("a@b.c", "")).toBe("skipped_no_config");
    expect(mysqlPool.query).not.toHaveBeenCalled();
  });
  it("มี admin อยู่แล้ว → ข้าม ไม่สร้างซ้ำ", async () => {
    countAdmins(1);
    expect(await ensureInitialAdmin("a@b.c", "Passw0rdXX")).toBe("skipped_admin_exists");
    expect(createEmailUser).not.toHaveBeenCalled();
  });
  it("ยังไม่มี admin → สร้าง admin ที่ approved/active พร้อม hash ไม่ใช่รหัสผ่านตรงๆ", async () => {
    countAdmins(0);
    expect(await ensureInitialAdmin(" Admin@Example.com ", "Passw0rdXX")).toBe("created");
    const [, data, hash] = vi.mocked(createEmailUser).mock.calls[0];
    expect(data).toMatchObject({ userRole: "admin", approvalStatus: "approved", accountStatus: "active", email: "admin@example.com" });
    expect(hash).not.toBe("Passw0rdXX");
  });
  it("รหัสผ่านไม่ผ่านนโยบาย → error และไม่สร้าง", async () => {
    countAdmins(0);
    await expect(ensureInitialAdmin("a@b.c", "short1")).rejects.toThrow();
    await expect(ensureInitialAdmin("a@b.c", "onlyletters")).rejects.toThrow();
    expect(createEmailUser).not.toHaveBeenCalled();
  });
  it("email นี้มีบัญชี (ไม่ใช่ admin) → error ไม่แก้สิทธิ์อัตโนมัติ", async () => {
    countAdmins(0);
    vi.mocked(findUserByEmail).mockResolvedValue({ id: "x" } as never);
    await expect(ensureInitialAdmin("a@b.c", "Passw0rdXX")).rejects.toThrow();
    expect(createEmailUser).not.toHaveBeenCalled();
  });
});
