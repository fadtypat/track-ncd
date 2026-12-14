import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ตาราง login_sessions ใน MySQL trackncd (backend/sql/app-data-schema.sql, db-spec.md § 2.2) — บันทึกเสริมของ
 * ระบบ token (access/refresh token ที่ backend ออกเอง — tokens.service; refresh token อยู่ตาราง refresh_tokens ไม่ใช่ตารางนี้)
 * ย้ายจาก subcollection users/{userId}/loginSessions ของ Firestore มา MySQL เมื่อ 2026-12-14
 */
export interface LoginSession {
  loginMethod: "provider_id" | "hosxp" | "email_password";
  loggedInAt: Date;
  status: "active" | "ended";
}

export async function createLoginSession(
  userId: string,
  loginMethod: LoginSession["loginMethod"]
): Promise<string> {
  const [res] = await mysqlPool.query<ResultSetHeader>(
    "INSERT INTO login_sessions (user_id, login_method) VALUES (?, ?)",
    [userId, loginMethod]
  );
  return String(res.insertId);
}

export async function listLoginSessions(
  userId: string
): Promise<Array<LoginSession & { id: string }>> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT id, login_method, logged_in_at, status FROM login_sessions
     WHERE user_id = ? ORDER BY logged_in_at DESC`,
    [userId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    loginMethod: r.login_method,
    loggedInAt: new Date(`${String(r.logged_in_at).replace(" ", "T")}Z`),
    status: r.status,
  }));
}
