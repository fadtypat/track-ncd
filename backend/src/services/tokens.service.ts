import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import { consumeRefreshToken, saveRefreshToken } from "../repositories/refreshTokens.repository";

/**
 * session token ที่ backend ออกเอง (แทน Firebase Authentication — 2026-12-14):
 *  - access token = JWT แบบ HS256 (sub = userId, iat, exp) อายุสั้น ตรวจลายเซ็น+หมดอายุทุก request ที่ requireAuth;
 *    สิทธิ์/สถานะบัญชียังถูกอ่านจากตาราง users ทุก request (ระงับบัญชี = มีผลทันที)
 *  - refresh token = สตริงสุ่มทึบ เก็บเฉพาะ SHA-256 ในตาราง refresh_tokens ใช้ได้ครั้งเดียวแล้วหมุนเป็นตัวใหม่
 * กุญแจลงลายเซ็น: ตัวแปร JWT_SECRET หรือไฟล์ backend/storage/jwt.key (สร้างให้อัตโนมัติ ห้ามทำหาย/ห้าม commit)
 * อายุ: ACCESS_TOKEN_TTL_SECONDS (ค่าเริ่มต้น 3600), REFRESH_TOKEN_TTL_DAYS (ค่าเริ่มต้น 30) — ค่าระดับ implementation
 */
const KEY_FILE = path.join(__dirname, "..", "..", "storage", "jwt.key");

export class InvalidTokenError extends Error {}

let secret: Buffer | null = null;
function signingKey(): Buffer {
  if (secret) return secret;
  let seed = process.env.JWT_SECRET;
  if (!seed) {
    if (!fs.existsSync(KEY_FILE)) {
      fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
      fs.writeFileSync(KEY_FILE, crypto.randomBytes(48).toString("hex"), { mode: 0o600 });
    }
    seed = fs.readFileSync(KEY_FILE, "utf8").trim();
  }
  secret = crypto.createHash("sha256").update(seed).digest();
  return secret;
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (data: string) => crypto.createHmac("sha256", signingKey()).update(data).digest("base64url");

const accessTtlSeconds = () => Number(process.env.ACCESS_TOKEN_TTL_SECONDS) || 3600;
const refreshTtlMs = () => (Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 30) * 24 * 60 * 60 * 1000;

export function signAccessToken(userId: string, nowMs = Date.now()): string {
  const header = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const iat = Math.floor(nowMs / 1000);
  const body = b64u(JSON.stringify({ sub: userId, iat, exp: iat + accessTtlSeconds() }));
  return `${header}.${body}.${sign(`${header}.${body}`)}`;
}

/** ตรวจลายเซ็น/อัลกอริทึม/หมดอายุ — ไม่ผ่านโยน InvalidTokenError; ผ่านคืน { uid } */
export async function verifyAccessToken(token: string, nowMs = Date.now()): Promise<{ uid: string }> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new InvalidTokenError("รูปแบบ token ไม่ถูกต้อง");
  const [header, body, signature] = parts;
  const expected = sign(`${header}.${body}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new InvalidTokenError("ลายเซ็นไม่ถูกต้อง");
  let head: { alg?: string };
  let claims: { sub?: unknown; exp?: unknown };
  try {
    head = JSON.parse(Buffer.from(header, "base64url").toString("utf8"));
    claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    throw new InvalidTokenError("รูปแบบ token ไม่ถูกต้อง");
  }
  if (head.alg !== "HS256") throw new InvalidTokenError("อัลกอริทึมไม่ถูกต้อง");
  if (typeof claims.sub !== "string" || !claims.sub || typeof claims.exp !== "number") {
    throw new InvalidTokenError("token ไม่สมบูรณ์");
  }
  if (claims.exp * 1000 <= nowMs) throw new InvalidTokenError("token หมดอายุ");
  return { uid: claims.sub };
}

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export interface IssuedTokens {
  /** ชื่อ field คงเดิมเพื่อไม่ให้ API เปลี่ยน — คือ access token (JWT) ที่ backend ออกเอง */
  idToken: string;
  refreshToken: string;
}

/** ออก access + refresh token ชุดใหม่ให้ผู้ใช้ (ใช้หลัง login สำเร็จและหลัง refresh) */
export async function issueTokens(userId: string): Promise<IssuedTokens> {
  const refreshToken = crypto.randomBytes(48).toString("base64url");
  await saveRefreshToken(sha256(refreshToken), userId, new Date(Date.now() + refreshTtlMs()));
  return { idToken: signAccessToken(userId), refreshToken };
}

/** แลก refresh token (ใช้ได้ครั้งเดียว) เป็นชุดใหม่ — ใช้ไม่ได้/หมดอายุ/ใช้ซ้ำ -> null */
export async function rotateRefreshToken(refreshToken: string): Promise<{ userId: string; tokens: IssuedTokens } | null> {
  const userId = await consumeRefreshToken(sha256(refreshToken));
  if (!userId) return null;
  return { userId, tokens: await issueTokens(userId) };
}
