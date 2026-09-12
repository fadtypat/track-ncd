import { findActiveGrant } from "../repositories/patientAccessGrants.repository";
import { createAuditLogEntry } from "../repositories/auditLogEntries.repository";

/**
 * OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย (ส่วนที่สอง: ตรวจ PatientAccessGrant ต่อ HN — ส่วนแรก
 * ตรวจ token/บัญชีอยู่ที่ middleware/auth.ts) + OP-11 บันทึก audit log (api-spec.md § OP-04/OP-11)
 *
 * ต้องเรียกก่อนทุกครั้งที่จะไปถึง OP-05/OP-06/OP-07 — ไม่มีสิทธิ์ต้องปฏิเสธทันที ไม่คืนข้อมูลผู้ป่วย
 * แม้แต่บางส่วน และต้องบันทึก audit log ว่าเป็นความพยายามที่ถูกปฏิเสธเสมอ
 */
export async function assertPatientAccess(userId: string, patientHN: string): Promise<boolean> {
  const grant = await findActiveGrant(userId, patientHN);
  if (grant) return true;

  await createAuditLogEntry({
    patientHN,
    accessedByUserId: userId,
    result: "denied",
    reason: "ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ป่วยรายนี้ (ไม่มี PatientAccessGrant ที่มีผลใช้งาน)",
  });
  return false;
}

/** เรียกหลังจากดึงข้อมูลผู้ป่วยสำเร็จจริง (มีข้อมูลคืนกลับ) เท่านั้น ตาม OP-05/OP-11 */
export async function logPatientAccessSuccess(userId: string, patientHN: string): Promise<void> {
  await createAuditLogEntry({
    patientHN,
    accessedByUserId: userId,
    result: "success",
    reason: null,
  });
}
