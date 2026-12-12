import * as admin from "firebase-admin";
import {
  User,
  findUserByEmail,
  upsertUser,
} from "../repositories/users.repository";
import { createLoginSession } from "../repositories/loginSessions.repository";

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
 * "ประเด็นรอตัดสินใจ" ระบุว่าขึ้นกับความสามารถที่ Firebase Authentication รองรับได้จริง) — ค่าด้านล่าง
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

  let uid: string;
  try {
    const authUser = await admin.auth().createUser({ email, password });
    uid = authUser.uid;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "auth/email-already-exists") {
      throw new ValidationError(`email "${email}" ถูกใช้สมัครบัญชีไปแล้ว`);
    }
    if (code === "auth/invalid-password") {
      throw new ValidationError(
        "รหัสผ่านไม่ผ่านนโยบายรหัสผ่านขั้นต่ำของ Firebase Authentication"
      );
    }
    throw error;
  }

  const data: User = {
    fullName: email,
    clinicalRole: "ยังไม่ระบุ",
    providerId: null,
    hosxpUsername: null,
    accountStatus: "active",
    userRole: "clinician",
    email,
    approvalStatus: "pending_approval",
    rejectionReason: null,
    reviewedByUserId: null,
    reviewedAt: null,
    failedLoginAttempts: 0,
    lockedUntil: null,
  };
  await upsertUser(uid, data);

  return { id: uid, email, approvalStatus: "pending_approval" };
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

const IDENTITY_TOOLKIT_SIGNIN_URL =
  "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword";

/**
 * Admin SDK ไม่รองรับการตรวจสอบ password โดยตรง (ออกแบบมาให้ verify ID token ที่ client
 * sign-in มาแล้วเท่านั้น) — เมื่อไม่มี client app ในเฟสนี้ จึงเรียก Identity Toolkit REST API
 * (บัญชีเดียวกับที่ admin.auth().createUser สร้างไว้) ด้วย Web API key แทน
 */
/**
 * คืน idToken จริงเมื่อ password ถูกต้อง (ผู้เรียกส่งต่อให้ client ใช้เป็น Authorization: Bearer
 * ในการเรียก endpoint ที่ต้อง login ต่อไป — OP-04 ตรวจสอบด้วย admin.auth().verifyIdToken() ค่านี้)
 * คืน null เมื่อ email/password ไม่ถูกต้อง
 */
async function verifyPasswordWithFirebaseAuth(
  email: string,
  password: string
): Promise<{ idToken: string; refreshToken: string } | null> {
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey) {
    throw new Error("FIREBASE_WEB_API_KEY ไม่ได้ตั้งค่า — ดู backend/.env.example");
  }

  const response = await fetch(`${IDENTITY_TOOLKIT_SIGNIN_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  if (response.ok) {
    const body = (await response.json()) as { idToken: string; refreshToken: string };
    return { idToken: body.idToken, refreshToken: body.refreshToken };
  }

  const body = (await response.json().catch(() => null)) as
    | { error?: { message?: string } }
    | null;
  const message = body?.error?.message ?? "";
  if (
    message === "INVALID_PASSWORD" ||
    message === "EMAIL_NOT_FOUND" ||
    message.startsWith("INVALID_LOGIN_CREDENTIALS")
  ) {
    return null;
  }
  throw new Error(`Firebase Authentication ตอบกลับผิดปกติ: ${message || response.status}`);
}

/**
 * OP-16 — ลำดับตรวจสอบตาม api-spec.md (ฟันธงแล้วรวมช่องว่าง NFR-09 ที่ปิดเมื่อ 2026-09-12):
 * 1) หา User ด้วย email (ไม่พบ -> error ทั่วไป ป้องกัน account enumeration)
 * 2) ตรวจ approvalStatus (pending/rejected -> ปฏิเสธทันที)
 * 3) ตรวจ lockedUntil **ก่อน**ตรวจ password เสมอ (ยังไม่พ้นเวลา -> ปฏิเสธทันที ไม่นับ attempt ซ้ำ)
 * 4) ตรวจ password ผ่าน Firebase Authentication — ผิด -> เพิ่ม failedLoginAttempts ต่อจากเดิม,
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

  const now = admin.firestore.Timestamp.now();
  if (user.lockedUntil && user.lockedUntil.toMillis() > now.toMillis()) {
    throw new AuthError("บัญชีนี้ถูกล็อกชั่วคราวจากการพยายาม login ผิดหลายครั้ง กรุณาลองใหม่ภายหลัง");
  }

  const tokens = await verifyPasswordWithFirebaseAuth(email, password);
  if (!tokens) {
    const attempts = (user.failedLoginAttempts ?? 0) + 1;
    const update: Partial<User> = { failedLoginAttempts: attempts };
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      update.lockedUntil = admin.firestore.Timestamp.fromMillis(
        now.toMillis() + LOCK_DURATION_MINUTES * 60 * 1000
      );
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
  return { sessionId, userId: user.id, ...tokens, userRole: user.userRole };
}
