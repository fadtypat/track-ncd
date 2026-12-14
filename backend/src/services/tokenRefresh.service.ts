import { AuthError } from "./emailPasswordAuth.service";
import { rotateRefreshToken, IssuedTokens } from "./tokens.service";
import { getUser } from "../repositories/users.repository";

export type RefreshResult = IssuedTokens;

/**
 * แลก refresh token เป็น access token ใหม่ (+ refresh token ตัวใหม่ — ตัวเดิมใช้ไม่ได้อีก) — ระบบออก token เอง
 * (เลิกใช้ Firebase Authentication 2026-12-14) สิทธิ์/สถานะบัญชียังถูกตรวจทุก request ที่ requireAuth;
 * ที่นี่ตรวจซ้ำว่าบัญชียังใช้งานได้ ใช้ token ไม่ได้ (หมดอายุ/ใช้ซ้ำ/บัญชีถูกระงับ) -> AuthError (401) ให้ client พาไป login ใหม่
 */
export async function refreshIdToken(refreshToken: unknown): Promise<RefreshResult> {
  if (typeof refreshToken !== "string" || !refreshToken || refreshToken.length > 4096) {
    throw new AuthError("Session หมดอายุ กรุณาเข้าสู่ระบบใหม่");
  }
  const rotated = await rotateRefreshToken(refreshToken);
  if (!rotated) throw new AuthError("Session หมดอายุ กรุณาเข้าสู่ระบบใหม่");
  const user = await getUser(rotated.userId);
  if (!user || user.accountStatus !== "active" || user.approvalStatus === "rejected") {
    throw new AuthError("Session หมดอายุ กรุณาเข้าสู่ระบบใหม่");
  }
  return rotated.tokens;
}
