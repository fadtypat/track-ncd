import { AuthError } from "./emailPasswordAuth.service";

const SECURETOKEN_URL = "https://securetoken.googleapis.com/v1/token";

export interface RefreshResult {
  idToken: string;
  /** Firebase อาจออก refresh token ใหม่ให้ — client ต้องเก็บค่าล่าสุดเสมอ */
  refreshToken: string;
}

/**
 * แลก refresh token เป็น ID token ใหม่ (ID token ของ Firebase อายุ ~1 ชั่วโมง) — ทำที่ backend เพื่อให้ Web API key
 * อยู่ฝั่งเซิร์ฟเวอร์ตามเดิม สิทธิ์/สถานะบัญชียังถูกตรวจทุก request ที่ requireAuth อยู่แล้ว
 * refresh token ใช้ไม่ได้ (หมดอายุ/ถูกเพิกถอน/บัญชีถูกลบ) -> AuthError (401) ให้ client พาไป login ใหม่
 */
export async function refreshIdToken(refreshToken: unknown): Promise<RefreshResult> {
  if (typeof refreshToken !== "string" || !refreshToken || refreshToken.length > 4096) {
    throw new AuthError("Session หมดอายุ กรุณาเข้าสู่ระบบใหม่");
  }
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey) throw new Error("FIREBASE_WEB_API_KEY ไม่ได้ตั้งค่า — ดู backend/.env.example");

  const response = await fetch(`${SECURETOKEN_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
    const message = body?.error?.message ?? "";
    if (response.status === 400 || response.status === 401) {
      throw new AuthError("Session หมดอายุ กรุณาเข้าสู่ระบบใหม่");
    }
    throw new Error(`Firebase Authentication ตอบกลับผิดปกติ: ${message || response.status}`);
  }
  const body = (await response.json()) as { id_token: string; refresh_token: string };
  return { idToken: body.id_token, refreshToken: body.refresh_token };
}
