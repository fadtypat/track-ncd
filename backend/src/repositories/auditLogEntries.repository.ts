import type { ResultSetHeader } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ตาราง audit_log_entries ใน MySQL trackncd (backend/sql/app-data-schema.sql, db-spec.md § 2.6) — append-only:
 * แอปทำแค่ INSERT (patient_hn เป็น NULL ได้เมื่อ scope ไม่ใช่ "patient") มี index (patient_hn, accessed_at)
 * และ (accessed_by_user_id, accessed_at)
 * ย้ายจาก Firestore มา MySQL เมื่อ 2026-12-14 (Firestore เหลือเก็บเฉพาะผู้ใช้)
 */
/**
 * ขอบเขตของการเข้าถึงที่บันทึก: "patient" = ข้อมูลผู้ป่วยรายหนึ่ง (patientHN มีค่า, เป็นค่าเริ่มต้นของรายการเก่าที่ไม่มี field นี้),
 * "patient_list" = เรียกรายชื่อผู้ป่วยทั้งหมด, "dashboard" = เรียกข้อมูลสรุปภาพรวมของ dashboard
 * สองค่าหลังบันทึกเป็น 1 รายการต่อ 1 การเรียก โดย patientHN เป็น null (ไม่ผูกกับผู้ป่วยรายใดรายหนึ่ง)
 */
export type AuditScope = "patient" | "patient_list" | "dashboard";

export interface AuditLogEntry {
  patientHN: string | null;
  scope?: AuditScope;
  accessedByUserId: string;
  accessedAt: Date;
  result: "success" | "denied";
  reason: string | null;
}

export async function createAuditLogEntry(
  data: Omit<AuditLogEntry, "accessedAt">
): Promise<string> {
  const [res] = await mysqlPool.query<ResultSetHeader>(
    `INSERT INTO audit_log_entries (patient_hn, scope, accessed_by_user_id, result, reason)
     VALUES (?, ?, ?, ?, ?)`,
    [data.patientHN, data.scope ?? "patient", data.accessedByUserId, data.result, data.reason]
  );
  return String(res.insertId);
}
