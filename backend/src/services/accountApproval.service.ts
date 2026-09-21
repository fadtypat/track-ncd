import * as admin from "firebase-admin";
import {
  User,
  getUser,
  listPendingApprovalUsers,
  upsertUser,
} from "../repositories/users.repository";

/**
 * OP-17 ดึงรายการบัญชีที่รอการอนุมัติ + OP-18 พิจารณาบัญชีที่สมัครใหม่
 * (api-spec.md § OP-17/OP-18) — ฟีเจอร์ 8, FR-19
 *
 * ยังไม่มี OP-01–OP-04 (authorization) implement จริงในเฟสนี้ — "ผู้พิจารณา" จึงรับเป็น userId
 * แบบ string ตรงๆ จาก caller ไม่ได้ตรวจสอบสิทธิ์ผู้ดูแลระบบเพิ่มเติม (เหมือน OP-10 certifiedByUserId)
 */

export class ValidationError extends Error {}

export type ReviewDecision = "approved" | "rejected";

/** OP-17 — ไม่มีบัญชีรออนุมัติเลยถือเป็นรายการว่างเปล่า ไม่ใช่ error state */
export async function listPendingAccounts(): Promise<Array<User & { id: string }>> {
  return listPendingApprovalUsers();
}

/**
 * OP-18 — ใช้ได้เฉพาะบัญชีที่ approvalStatus ปัจจุบัน = "pending_approval" เท่านั้น
 * (ห้ามพิจารณาซ้ำ), เหตุผลการปฏิเสธจำเป็นเมื่อ decision = "rejected" เท่านั้น
 *
 * *แก้ไขเมื่อ 2026-09-12/13 (FR-19)*: รับ "บทบาทผู้ใช้ที่จะอนุมัติเป็น" (userRole) เพิ่มเติม —
 * มีผลเฉพาะเมื่อ decision = "approved" เท่านั้น (ไม่ระบุ = default "clinician" เสมอ ไม่ elevate
 * เป็น admin โดยไม่ตั้งใจ) กรณีปฏิเสธไม่แตะ attribute นี้เลยไม่ว่าจะส่งค่าอะไรมาก็ตาม
 */
export async function decideAccount(
  userId: string,
  decision: ReviewDecision,
  rejectionReason: string | null,
  reviewedByUserId: string | null,
  userRole: User["userRole"] | null
): Promise<User & { id: string }> {
  const user = await getUser(userId);
  if (!user) {
    throw new ValidationError(`ไม่พบบัญชีรหัส "${userId}"`);
  }
  if (user.approvalStatus !== "pending_approval") {
    throw new ValidationError(
      `บัญชีนี้ถูกพิจารณาไปแล้ว (สถานะปัจจุบัน: ${user.approvalStatus ?? "-"})`
    );
  }
  if (decision === "rejected" && !rejectionReason) {
    throw new ValidationError('ต้องระบุ "เหตุผลการปฏิเสธ" เมื่อผลการพิจารณาคือปฏิเสธ');
  }
  if (userRole !== null && userRole !== "clinician" && userRole !== "admin") {
    throw new ValidationError('"บทบาทผู้ใช้ที่จะอนุมัติเป็น" ต้องเป็น "clinician" หรือ "admin"');
  }

  const update: Partial<User> = {
    approvalStatus: decision,
    rejectionReason: decision === "rejected" ? rejectionReason : null,
    reviewedByUserId: reviewedByUserId ?? null,
    reviewedAt: admin.firestore.Timestamp.now(),
  };
  if (decision === "approved") {
    update.userRole = userRole ?? "clinician";
  }
  await upsertUser(userId, update);
  return { ...user, ...update, id: userId };
}
