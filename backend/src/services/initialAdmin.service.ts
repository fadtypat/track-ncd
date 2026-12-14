import crypto from "crypto";
import { mysqlPool } from "../config/mysql";
import { User, findUserByEmail, createEmailUser } from "../repositories/users.repository";
import { hashPassword } from "./password.service";

/**
 * สร้างผู้ดูแลระบบคนแรก (ใช้ตอน deploy ฐานข้อมูลใหม่ที่ยังไม่มีบัญชีใดเลย — ไม่งั้น login/อนุมัติใครไม่ได้)
 * สร้างเฉพาะเมื่อ "ยังไม่มี admin คนใดเลย" เท่านั้น มีแล้วข้ามไม่แตะอะไร จึงรันซ้ำได้ปลอดภัย
 * รหัสผ่านต้องผ่านนโยบายเดียวกับการสมัคร (≥ 8 ตัว มีทั้งตัวอักษรและตัวเลข)
 */
export type InitialAdminResult = "created" | "skipped_admin_exists" | "skipped_no_config";

export async function ensureInitialAdmin(email?: string, password?: string): Promise<InitialAdminResult> {
  if (!email?.trim() || !password) return "skipped_no_config";

  const [rows] = await mysqlPool.query<Array<{ n: number }> & import("mysql2").RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM users WHERE user_role = 'admin'"
  );
  if (Number(rows[0]?.n ?? 0) > 0) return "skipped_admin_exists";

  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error("ADMIN_PASSWORD ต้องยาวอย่างน้อย 8 ตัว และมีทั้งตัวอักษรและตัวเลข");
  }
  const normalized = email.trim().toLowerCase();
  if (await findUserByEmail(normalized)) {
    throw new Error(`email ${normalized} มีบัญชีอยู่แล้วแต่ไม่ใช่ admin — ไม่แก้สิทธิ์อัตโนมัติ`);
  }

  const data: User = {
    fullName: "ผู้ดูแลระบบ",
    clinicalRole: "ผู้ดูแลระบบ",
    providerId: null,
    hosxpUsername: null,
    accountStatus: "active",
    userRole: "admin",
    email: normalized,
    approvalStatus: "approved",
    rejectionReason: null,
    reviewedByUserId: null,
    reviewedAt: new Date(),
    failedLoginAttempts: 0,
    lockedUntil: null,
  };
  await createEmailUser(crypto.randomUUID(), data, await hashPassword(password));
  return "created";
}
