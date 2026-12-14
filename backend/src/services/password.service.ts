import * as crypto from "crypto";

/**
 * hash รหัสผ่านของบัญชี email/password ด้วย scrypt (มีใน Node ไม่ต้องติดตั้งไลบรารีเพิ่ม) + salt ต่อผู้ใช้
 * รูปแบบที่เก็บ: scrypt$N$r$p$saltBase64$hashBase64 — ระบบเลิกใช้ Firebase Authentication แล้ว (2026-12-14)
 * จึงเป็นผู้ตรวจรหัสผ่านเอง (NFR-06/NFR-09 ยังบังคับใช้ที่ emailPasswordAuth.service)
 */
const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 64;

function scrypt(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    crypto.scrypt(password, salt, KEY_LEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? reject(e) : resolve(key)))
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [scheme, n, r, p, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), Number(n), Number(r), Number(p));
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
