import * as crypto from "crypto";
import {
  User,
  findUserByEmail,
  upsertUser,
  createEmailUser,
  getPasswordHash,
} from "../repositories/users.repository";
import { createLoginSession } from "../repositories/loginSessions.repository";
import { hashPassword, verifyPassword } from "./password.service";
import { issueTokens } from "./tokens.service";

/**
 * OP-15 สมัครสมาชิกด้วย Email/Password + OP-16 เข้าสู่ระบบด้วย Email/Password
 * (docs/02-design/02-technical/detailed-design/login-email-password-self-registration.md,
 * api-spec.md § OP-15/OP-16) — ฟีเจอร์ 8, FR-16–FR-19/NFR-09
 *
 * ยังไม่มี OP-01–OP-04 (authorization) implement จริงในเฟสนี้ เหมือน service อื่นทั้งหมดในโปรเจกต์นี้
 */

export class ValidationError extends Error {}
export class AuthError extends Error {}

/**
 * ค่าตัวเลขของนโยบายรหัสผ่าน/brute-force lock ยังไม่ถูกกำหนดในระดับ requirement (api-spec.md § 4
 * "ประเด็นรอตัดสินใจ" ระบุว่าขึ้นกับความสามารถของระบบยืนยันตัวตน — ตั้งแต่ 2026-12-14 ระบบตรวจรหัสผ่านเองด้วย scrypt ไม่ใช้ Firebase) — ค่าด้านล่าง
 * เป็นค่า default ระดับ implementation เท่านั้น ปรับได้อิสระโดยไม่กระทบ business rule ที่ฟันธงแล้วใน
 * api-spec.md/db-spec.md (ลำดับตรวจสอบ, เงื่อนไข reset counter)
 */
const MIN_PASSWORD_LENGTH = 8;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_DURATION_MINUTES = 15;

function validatePasswordPolicy(password: string): void {
  if (
    password.length < MIN_PASSWORD_LENGTH ||
    !/[A-Za-z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    throw new ValidationError(
      `รหัสผ่านต้องมีความยาวอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร และมีทั้งตัวอักษรและตัวเลขอย่างน้อยอย่างละ 1 ตัว`
    );
  }
}

export interface RegisteredAccount {
  id: string;
  email: string;
  approvalStatus: "pending_approval";
}

/**
 * OP-15 — email ต้องไม่ซ้ำ, password ต้องผ่านนโยบายขั้นต่ำฝั่งเซิร์ฟเวอร์เสมอ, บัญชีใหม่ตั้งเป็น
 * "แพทย์/พยาบาลคลินิก NCD" (userRole: "clinician") + "pending_approval" เสมอ ไม่มีทางลัด
 */
export async function registerWithEmailPassword(
  email: string,
  password: string
): Promise<RegisteredAccount> {
  if (!email || !password) {
    throw new ValidationError('ต้องระบุ "email" และ "password"');
  }
  validatePasswordPolicy(password);

  const existing = await findUserByEmail(email);
  if (existing) {
    throw new ValidationError(`email "${email}" ถูกใช้สมัครบัญชีไปแล้ว`);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const uid = crypto.randomUUID();

  const data: User = {
    fullName: email,
    clinicalRole: "ยังไม่ระบุ",
    providerId: null,
    hosxpUsername: null,
    accountStatus: "active",
    userRole: "clinician",
    email: normalizedEmail,
    approvalStatus: "pending_approval",
    rejectionReason: null,
    reviewedByUserId: null,
    reviewedAt: null,
    failedLoginAttempts: 0,
    lockedUntil: null,
  };
  await createEmailUser(uid, data, await hashPassword(password));

  return { id: uid, email: normalizedEmail, approvalStatus: "pending_approval" };
}

export interface LoginResult {
  sessionId: string;
  userId: string;
  idToken: string;
  /** ใช้ขอ idToken ใหม่เมื่อหมดอายุ (POST /auth/refresh) */
  refreshToken: string;
  /** ใช้ฝั่งหน้าเว็บเพื่อซ่อนเมนูของผู้ดูแลระบบเท่านั้น — การบังคับสิทธิ์จริงยังอยู่ที่ requireAdmin */
  userRole: User["userRole"];
}

/**
 * OP-16 — ลำดับตรวจสอบตาม api-spec.md (ฟันธงแล้วรวมช่องว่าง NFR-09 ที่ปิดเมื่อ 2026-09-12):
 * 1) หา User ด้วย email (ไม่พบ -> error ทั่วไป ป้องกัน account enumeration)
 * 2) ตรวจ approvalStatus (pending/rejected -> ปฏิเสธทันที)
 * 3) ตรวจ lockedUntil **ก่อน**ตรวจ password เสมอ (ยังไม่พ้นเวลา -> ปฏิเสธทันที ไม่นับ attempt ซ้ำ)
 * 4) ตรวจ password กับ hash ที่เก็บในตาราง users (scrypt) — ผิด -> เพิ่ม failedLoginAttempts ต่อจากเดิม,
 *    ครบจำนวนที่กำหนด -> ตั้ง lockedUntil ใหม่; ถูก -> reset ทั้งคู่เป็น 0/null (reset เฉพาะกรณีนี้เท่านั้น)
 */
export async function loginWithEmailPassword(
  email: string,
  password: string
): Promise<LoginResult> {
  if (!email || !password) {
    throw new ValidationError('ต้องระบุ "email" และ "password"');
  }

  const user = await findUserByEmail(email);
  if (!user) {
    throw new AuthError("Email หรือ Password ไม่ถูกต้อง");
  }

  if (user.approvalStatus === "pending_approval") {
    throw new AuthError("บัญชีนี้อยู่ระหว่างรอการอนุมัติจากผู้ดูแลระบบ");
  }
  if (user.approvalStatus === "rejected") {
    throw new AuthError("บัญชีนี้ถูกปฏิเสธโดยผู้ดูแลระบบ ไม่สามารถใช้งาน login ได้อีก");
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
    throw new AuthError("บัญชีนี้ถูกล็อกชั่วคราวจากการพยายาม login ผิดหลายครั้ง กรุณาลองใหม่ภายหลัง");
  }

  if (!(await verifyPassword(password, await getPasswordHash(user.id)))) {
    const attempts = (user.failedLoginAttempts ?? 0) + 1;
    const update: Partial<User> = { failedLoginAttempts: attempts };
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      update.lockedUntil = new Date(now.getTime() + LOCK_DURATION_MINUTES * 60 * 1000);
    }
    await upsertUser(user.id, update);

    if (update.lockedUntil) {
      throw new AuthError(
        "พยายาม login ผิดครบจำนวนครั้งที่กำหนด บัญชีถูกล็อกชั่วคราว กรุณาลองใหม่ภายหลัง"
      );
    }
    throw new AuthError("Email หรือ Password ไม่ถูกต้อง");
  }

  await upsertUser(user.id, { failedLoginAttempts: 0, lockedUntil: null });
  const sessionId = await createLoginSession(user.id, "email_password");
  return { sessionId, userId: user.id, ...(await issueTokens(user.id)), userRole: user.userRole };
}
