import { createAuditLogEntry, AuditScope } from "../repositories/auditLogEntries.repository";

/**
 * OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย (api-spec.md § OP-04) — ตรวจสอบ token/บัญชี/บทบาทผู้ใช้
 * ทำโดย middleware/auth.ts (requireAuth) ครบแล้วก่อนถึง route handler เสมอ ผู้ใช้ที่ผ่านมาถึงจุดนี้
 * (บทบาท clinician หรือ admin, บัญชีสถานะ "ใช้งานได้") มีสิทธิ์เข้าถึงข้อมูลผู้ป่วยทุกคนแล้วโดยไม่ต้อง
 * ตรวจสอบเพิ่มเติมอีก — ไม่มีฟังก์ชันแยกสำหรับส่วนนี้อีกต่อไป (เดิมชื่อ `assertPatientAccess`)
 *
 * *แก้ไขเมื่อ 2026-09-13 (NFR-02 ผ่อนคลายจากระดับรายบุคคลผู้ป่วยเป็นระดับรายบทบาทผู้ใช้)*: เลิกตรวจสอบ
 * PatientAccessGrant ต่อ HN แล้ว
 *
 * *แก้ไขเมื่อ 2026-12-10*: ฟีเจอร์มอบ/ปรับปรุง/เพิกถอนสิทธิ์รายผู้ป่วย (OP-12/13/14, PatientAccessGrant)
 * ถูกถอดถาวรแล้ว (ดู db-spec.md § 2.3) — โค้ดและ index ของ collection นี้ถูกลบออกจากโปรเจกต์
 */

/** เรียกหลังจากดึงข้อมูลผู้ป่วยสำเร็จจริง (มีข้อมูลคืนกลับ) เท่านั้น ตาม OP-05/OP-11 — ยังคงต้องบันทึก
 *  audit log ทุกครั้งที่เข้าถึงสำเร็จเหมือนเดิม (NFR-05 ไม่เปลี่ยนแปลง) */
export async function logPatientAccessSuccess(userId: string, patientHN: string): Promise<void> {
  await createAuditLogEntry({
    patientHN,
    scope: "patient",
    accessedByUserId: userId,
    result: "success",
    reason: null,
  });
}

/** เรียกหลังดึงข้อมูลที่ไม่ผูกกับผู้ป่วยรายเดียวสำเร็จ (รายชื่อผู้ป่วย/สรุปภาพรวม dashboard) — บันทึก 1 รายการต่อ 1 การเรียก
 *  โดย patientHN เป็น null (NFR-05: รู้ว่าผู้ใช้ใดเรียกเมื่อใด แต่ไม่ได้ระบุ HN รายตัว) */
export async function logAggregateAccessSuccess(userId: string, scope: Exclude<AuditScope, "patient">): Promise<void> {
  await createAuditLogEntry({
    patientHN: null,
    scope,
    accessedByUserId: userId,
    result: "success",
    reason: null,
  });
}

/** บันทึกความพยายามเข้าถึงข้อมูลผู้ป่วยที่ถูกปฏิเสธ (OP-04 -> OP-11, NFR-05) — ต้องรู้ทั้งผู้ใช้และ HN;
 *  ความล้มเหลวของการบันทึกต้องไม่ทำให้การปฏิเสธเปลี่ยนผล จึงกลืน error ไว้ (แค่ log ฝั่งเซิร์ฟเวอร์) */
export async function logPatientAccessDenied(userId: string, patientHN: string, reason: string): Promise<void> {
  try {
    await createAuditLogEntry({
      patientHN,
      scope: "patient",
      accessedByUserId: userId,
      result: "denied",
      reason,
    });
  } catch (error) {
    console.error("บันทึก audit log (denied) ไม่สำเร็จ:", error);
  }
}
