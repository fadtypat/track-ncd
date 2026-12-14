import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/** ตาราง refresh_tokens (เก็บเฉพาะ SHA-256 ของ token) — ใช้ได้ครั้งเดียว: consume = ลบแล้วคืน user ถ้ายังไม่หมดอายุ */
export async function saveRefreshToken(tokenHash: string, userId: string, expiresAt: Date): Promise<void> {
  await mysqlPool.query("INSERT INTO refresh_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)", [
    tokenHash,
    userId,
    expiresAt,
  ]);
}

export async function consumeRefreshToken(tokenHash: string): Promise<string | null> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT user_id FROM refresh_tokens WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP(3)",
    [tokenHash]
  );
  const [res] = await mysqlPool.query<ResultSetHeader>("DELETE FROM refresh_tokens WHERE token_hash = ?", [tokenHash]);
  // DELETE ได้ 1 แถวเท่านั้นถึงถือว่าใช้ token นี้สำเร็จ (กันสองคำขอพร้อมกันใช้ token เดียวกัน)
  return rows[0] && res.affectedRows === 1 ? rows[0].user_id : null;
}

export async function deleteExpiredRefreshTokens(): Promise<void> {
  await mysqlPool.query("DELETE FROM refresh_tokens WHERE expires_at <= UTC_TIMESTAMP(3)");
}
