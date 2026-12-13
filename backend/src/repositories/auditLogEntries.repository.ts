import { db } from "../config/firebase";
import * as admin from "firebase-admin";

/**
 * Collection: auditLogEntries (db-spec.md § 2.6, firestore-data-model.md § 1, § 3)
 * top-level, append-only (patientHN เป็น null ได้เมื่อ scope ไม่ใช่ "patient") — ต้องมี composite index (patientHN, accessedAt desc)
 * และ (accessedByUserId, accessedAt desc) — ดู firebase/firestore.indexes.json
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
  accessedAt: admin.firestore.Timestamp;
  result: "success" | "denied";
  reason: string | null;
}

const collection = () => db.collection("auditLogEntries");

export async function createAuditLogEntry(
  data: Omit<AuditLogEntry, "accessedAt">
): Promise<string> {
  const ref = await collection().add({
    ...data,
    accessedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return ref.id;
}
