import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/** ตาราง oauth_states — state ของ OAuth (กัน CSRF) ใช้ได้ครั้งเดียว */
export async function createOauthState(state: string): Promise<void> {
  await mysqlPool.query("INSERT INTO oauth_states (state) VALUES (?)", [state]);
}

/** ใช้แล้วลบทันที; คืน true เมื่อมี state นี้และอายุไม่เกิน ttlMs */
export async function consumeOauthState(state: string, ttlMs: number): Promise<boolean> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT created_at > DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? MICROSECOND) AS fresh FROM oauth_states WHERE state = ?",
    [ttlMs * 1000, state]
  );
  const [res] = await mysqlPool.query<ResultSetHeader>("DELETE FROM oauth_states WHERE state = ?", [state]);
  return Boolean(rows[0]?.fresh) && res.affectedRows === 1;
}
