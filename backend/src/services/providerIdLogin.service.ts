import * as crypto from "crypto";
import { User, upsertUser, findUserByProviderId } from "../repositories/users.repository";
import { createLoginSession } from "../repositories/loginSessions.repository";
import { createOauthState, consumeOauthState } from "../repositories/oauthStates.repository";
import { issueTokens } from "./tokens.service";
import {
  ProviderError,
  authorizeUrl,
  fetchProfile,
  getProviderConfig,
} from "./providerId.service";
import { AuthError } from "./emailPasswordAuth.service";

/**
 * OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID + OP-02 ยืนยันผลการเข้าสู่ระบบด้วย Provider ID
 * (ฟีเจอร์ 7, FR-11/NFR-06) — แปลงจากโปรเจกต์ตัวอย่าง (recommend) ให้เข้ากับ SPA:
 *  - state (กัน CSRF) เก็บในตาราง MySQL `oauth_states` ใช้ได้ครั้งเดียว อายุ 10 นาที
 *    (ไม่มี server session)
 *  - ผู้ใช้ที่ยังไม่เคยเข้าระบบ จะถูกสร้างเป็น "pending_approval" ให้ admin อนุมัติผ่านหน้าเดิม (FR-19)
 *  - ออก session ด้วย token ที่ backend ออกเอง (tokens.service) ได้ผลลัพธ์รูปแบบเดียวกับ OP-16 (LoginResult)
 */

const STATE_TTL_MS = 10 * 60 * 1000;

export async function getProviderLoginStatus(): Promise<{ enabled: boolean }> {
  return { enabled: (await getProviderConfig()).configured };
}

/** OP-01 — คืน URL ของ Health ID ที่ client ต้อง redirect ไป */
export async function startProviderLogin(): Promise<{ authorizeUrl: string }> {
  const cfg = await getProviderConfig();
  if (!cfg.configured) {
    throw new ProviderError("ยังไม่ได้เปิดใช้การเข้าสู่ระบบด้วย Provider ID");
  }
  const state = crypto.randomBytes(16).toString("hex");
  await createOauthState(state);
  return { authorizeUrl: authorizeUrl(cfg, state) };
}

async function consumeState(state: unknown): Promise<boolean> {
  if (typeof state !== "string" || !/^[a-f0-9]{32}$/.test(state)) return false;
  return consumeOauthState(state, STATE_TTL_MS);
}

export interface ProviderLoginResult {
  sessionId: string;
  userId: string;
  idToken: string;
  refreshToken: string;
  email: string;
  userRole: User["userRole"];
}

/** OP-02 — ตรวจ state + แลก code + ผูก/สร้างบัญชี + ออก session */
export async function completeProviderLogin(code: unknown, state: unknown): Promise<ProviderLoginResult> {
  const cfg = await getProviderConfig();
  if (!cfg.configured) {
    throw new ProviderError("ยังไม่ได้เปิดใช้การเข้าสู่ระบบด้วย Provider ID");
  }
  if (!(await consumeState(state))) {
    throw new ProviderError("การยืนยันตัวตนไม่ถูกต้องหรือหมดอายุ กรุณากดเข้าสู่ระบบด้วย Provider ID ใหม่");
  }
  if (typeof code !== "string" || !code || code.length > 2000 || /[^\x21-\x7e]/.test(code)) {
    throw new ProviderError("ไม่พบรหัสยืนยันจาก Health ID");
  }

  const profile = await fetchProfile(cfg, code);

  let user = await findUserByProviderId(profile.providerId);
  if (!user) {
    // ผู้ใช้ใหม่ — สร้างเป็น pending_approval รอ admin อนุมัติ (ไม่มีทางลัดเข้าได้ทันที)
    const uid = `pid_${profile.providerId}`;
    const data: User = {
      fullName: profile.name || `Provider ${profile.providerId}`,
      clinicalRole: profile.org || "ยังไม่ระบุ",
      providerId: profile.providerId,
      hosxpUsername: null,
      accountStatus: "active",
      userRole: "clinician",
      email: null,
      approvalStatus: "pending_approval",
      rejectionReason: null,
      reviewedByUserId: null,
      reviewedAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
    };
    await upsertUser(uid, data);
    user = { id: uid, ...data };
  }

  if (user.approvalStatus === "pending_approval") {
    throw new AuthError(
      `บัญชี Provider ID ของ ${user.fullName} อยู่ระหว่างรอการอนุมัติจากผู้ดูแลระบบ กรุณาแจ้งผู้ดูแลระบบ`
    );
  }
  if (user.approvalStatus === "rejected") {
    throw new AuthError("บัญชีนี้ถูกปฏิเสธโดยผู้ดูแลระบบ ไม่สามารถเข้าสู่ระบบได้");
  }
  if (user.accountStatus !== "active") {
    throw new AuthError("บัญชีนี้ถูกระงับการใช้งาน");
  }

  const tokens = await issueTokens(user.id);
  const sessionId = await createLoginSession(user.id, "provider_id");
  return { sessionId, userId: user.id, ...tokens, email: user.email ?? user.fullName, userRole: user.userRole };
}
