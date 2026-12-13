import * as crypto from "crypto";
import * as admin from "firebase-admin";
import { User, upsertUser, findUserByHosxpUsername } from "../repositories/users.repository";
import { createLoginSession } from "../repositories/loginSessions.repository";
import { findHosxpUser } from "../repositories/hosxpUsers.repository";
import {
  AuthError,
  ValidationError,
  MAX_FAILED_ATTEMPTS,
  LOCK_DURATION_MINUTES,
} from "./emailPasswordAuth.service";
import { getActiveLock, recordFailure, clearAttempts } from "../repositories/hosxpLoginAttempts.repository";

/**
 * OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP (ฟีเจอร์ 7, FR-12/NFR-01) — ตรวจ username/password กับตาราง opduser
 * แบบ read-only (ไม่เก็บ password ในระบบนี้) แล้วออก session ด้วย Firebase custom token
 * บัญชี HOSXP ถือว่าผ่านการยืนยันจากโรงพยาบาลแล้ว จึงสร้าง/ใช้บัญชีที่ "approved" ทันที
 * (ไม่ผ่านขั้นอนุมัติ FR-19 ที่ใช้เฉพาะ email/password); กลุ่ม ADMIN -> userRole admin ที่เหลือ clinician
 */
export interface HosxpLoginResult {
  sessionId: string;
  userId: string;
  idToken: string;
  refreshToken: string;
  email: string;
  userRole: User["userRole"];
}

/** ฐาน HOSXP เชื่อมต่อไม่ได้ (NFR-07/NFR-08) — ข้อความนี้ตั้งใจให้ผู้ใช้เห็น (ไม่มีรายละเอียดภายใน) */
export class HosxpUnavailableError extends Error {}

const md5 = (s: string) => crypto.createHash("md5").update(s, "utf8").digest("hex");

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a.toLowerCase());
  const y = Buffer.from(b.toLowerCase());
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

async function exchangeCustomToken(customToken: string): Promise<{ idToken: string; refreshToken: string }> {
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey) throw new Error("FIREBASE_WEB_API_KEY ไม่ได้ตั้งค่า — ดู backend/.env.example");
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    }
  );
  if (!response.ok) throw new Error(`Firebase Authentication ตอบกลับผิดปกติ (${response.status})`);
  const body = (await response.json()) as { idToken: string; refreshToken: string };
  return { idToken: body.idToken, refreshToken: body.refreshToken };
}

export async function loginWithHosxp(username: unknown, password: unknown): Promise<HosxpLoginResult> {
  if (typeof username !== "string" || typeof password !== "string" || !username || !password) {
    throw new ValidationError('ต้องระบุ "username" และ "password"');
  }
  const loginname = username.trim();

  // ตรวจล็อกก่อนแตะฐานข้อมูล HOSXP (ไม่นับ attempt ซ้ำระหว่างล็อก) — ใช้นโยบายเดียวกับ email/password (NFR-09)
  if (await getActiveLock(loginname)) {
    throw new AuthError("บัญชีนี้ถูกล็อกชั่วคราวจากการพยายาม login ผิดหลายครั้ง กรุณาลองใหม่ภายหลัง");
  }

  let row;
  try {
    row = await findHosxpUser(loginname);
  } catch (error) {
    console.error("HOSXP connection failed:", error instanceof Error ? error.message : error);
    throw new HosxpUnavailableError("เชื่อมต่อฐานข้อมูล HOSXP ไม่ได้ กรุณาลองใหม่ หรือเลือกเข้าสู่ระบบด้วย Provider ID แทน");
  }

  if (!row || !safeEqual(row.passweb, md5(password))) {
    if (await recordFailure(loginname, MAX_FAILED_ATTEMPTS, LOCK_DURATION_MINUTES)) {
      throw new AuthError("พยายาม login ผิดครบจำนวนครั้งที่กำหนด บัญชีถูกล็อกชั่วคราว กรุณาลองใหม่ภายหลัง");
    }
    throw new AuthError("Username หรือ Password ของ HOSXP ไม่ถูกต้อง");
  }
  await clearAttempts(loginname);
  if (row.account_disable === "Y") {
    throw new AuthError("บัญชี HOSXP นี้ถูกปิดการใช้งาน");
  }

  const userRole: User["userRole"] = (row.groupname ?? "").toUpperCase() === "ADMIN" ? "admin" : "clinician";
  let user = await findUserByHosxpUsername(row.loginname);
  const uid = user?.id ?? `hosxp_${row.loginname}`;
  if (!user) {
    const data: User = {
      fullName: row.name,
      clinicalRole: row.entryposition ?? "ยังไม่ระบุ",
      providerId: null,
      hosxpUsername: row.loginname,
      accountStatus: "active",
      userRole,
      email: null,
      approvalStatus: "approved",
      rejectionReason: null,
      reviewedByUserId: null,
      reviewedAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
    };
    await upsertUser(uid, data);
    user = { id: uid, ...data };
  } else {
    if (user.accountStatus !== "active") throw new AuthError("บัญชีนี้ถูกระงับการใช้งาน");
    if (user.approvalStatus === "rejected") throw new AuthError("บัญชีนี้ถูกปฏิเสธโดยผู้ดูแลระบบ");
    // ซิงก์ชื่อ/บทบาทจาก HOSXP ทุกครั้งที่เข้าสู่ระบบ
    await upsertUser(uid, { fullName: row.name, userRole, approvalStatus: user.approvalStatus ?? "approved" });
  }

  const tokens = await exchangeCustomToken(await admin.auth().createCustomToken(uid));
  const sessionId = await createLoginSession(uid, "hosxp");
  return { sessionId, userId: uid, ...tokens, email: row.name, userRole };
}
