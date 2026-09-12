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
 */
export async function decideAccount(
  userId: string,
  decision: ReviewDecision,
  rejectionReason: string | null,
  reviewedByUserId: string | null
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

  const update: Partial<User> = {
    approvalStatus: decision,
    rejectionReason: decision === "rejected" ? rejectionReason : null,
    reviewedByUserId: reviewedByUserId ?? null,
    reviewedAt: admin.firestore.Timestamp.now(),
  };
  await upsertUser(userId, update);
  return { ...user, ...update, id: userId };
}
