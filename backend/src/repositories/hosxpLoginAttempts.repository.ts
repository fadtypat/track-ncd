import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ตัวนับการ login HOSXP ผิดต่อ username (NFR-09 ขยายมาใช้กับ OP-03) — แยกจากข้อมูลผู้ใช้ เพราะผู้ใช้ HOSXP
 * ที่ยังไม่เคย login สำเร็จยังไม่มีเอกสารใน `users` และต้องนับ/ล็อกได้เหมือนกันไม่ว่า username จะมีอยู่จริงหรือไม่
 * (ไม่เปิดเผยว่า username มีอยู่)
 * ตาราง hosxp_login_attempts ใน MySQL trackncd (backend/sql/app-data-schema.sql) key = username ตัวพิมพ์เล็ก ตัดที่ 100 ตัวอักษร
 * ย้ายจาก Firestore มา MySQL เมื่อ 2026-12-14
 */
const keyOf = (loginname: string) => loginname.toLowerCase().slice(0, 100);

/** คืนเวลาที่ล็อกถึง ถ้ายังล็อกอยู่ ไม่เช่นนั้นคืน null */
export async function getActiveLock(loginname: string): Promise<Date | null> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT locked_until FROM hosxp_login_attempts WHERE loginname = ? AND locked_until > UTC_TIMESTAMP(3)",
    [keyOf(loginname)]
  );
  return rows[0] ? new Date(`${String(rows[0].locked_until).replace(" ", "T")}Z`) : null;
}

/** บันทึกการ login ผิด 1 ครั้ง (ใน transaction + SELECT ... FOR UPDATE กันนับพลาดเมื่อยิงพร้อมกัน) คืน true ถ้าครั้งนี้ทำให้ถูกล็อก */
export async function recordFailure(
  loginname: string,
  maxAttempts: number,
  lockMinutes: number
): Promise<boolean> {
  const conn = await mysqlPool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT failed_attempts, (locked_until IS NOT NULL AND locked_until <= UTC_TIMESTAMP(3)) AS expired
       FROM hosxp_login_attempts WHERE loginname = ? FOR UPDATE`,
      [keyOf(loginname)]
    );
    // การล็อกก่อนหน้าหมดอายุแล้ว -> เริ่มนับใหม่
    const attempts = (rows[0] && !rows[0].expired ? Number(rows[0].failed_attempts) : 0) + 1;
    const locked = attempts >= maxAttempts;
    await conn.query(
      `INSERT INTO hosxp_login_attempts (loginname, failed_attempts, locked_until)
       VALUES (?, ?, ${locked ? "DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? MINUTE)" : "NULL"})
       ON DUPLICATE KEY UPDATE failed_attempts = VALUES(failed_attempts), locked_until = VALUES(locked_until)`,
      locked ? [keyOf(loginname), attempts, lockMinutes] : [keyOf(loginname), attempts]
    );
    await conn.commit();
    return locked;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

/** login สำเร็จ -> ล้างตัวนับ */
export async function clearAttempts(loginname: string): Promise<void> {
  await mysqlPool.query("DELETE FROM hosxp_login_attempts WHERE loginname = ?", [keyOf(loginname)]);
}
