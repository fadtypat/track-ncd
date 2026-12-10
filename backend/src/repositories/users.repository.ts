import { db } from "../config/firebase";
import * as admin from "firebase-admin";

/**
 * Collection: users (db-spec.md § 2.1, firestore-data-model.md § 1)
 * Document ID = Firebase Authentication UID
 *
 * ฟีเจอร์ 8 (2026-09-11/12, FR-16–FR-19/NFR-09): เพิ่ม userRole/email/approvalStatus/
 * rejectionReason/reviewedByUserId/reviewedAt/failedLoginAttempts/lockedUntil — ทุก field
 * เป็น null สำหรับบัญชี Provider ID/HOSXP เดิม (มีค่าเฉพาะบัญชี email/password เท่านั้น
 * ยกเว้น userRole ที่มีค่าเสมอทุกบัญชี) ไม่มี field "credentialHash" ที่นี่: Firebase
 * Authentication built-in provider เป็นเจ้าของ credential ทั้งหมดโดยตรง (keyed ด้วย uid
 * เดียวกับ document ID นี้) — technology-stack.md § 2.7 ตัดสินใจแล้วว่า email/password ไม่ต้อง
 * เขียน custom credential storage เพิ่ม (ต่างจาก Provider ID/HOSXP ที่ต้องมี custom provider)
 */
export interface User {
  fullName: string;
  clinicalRole: string;
  providerId: string | null;
  hosxpUsername: string | null;
  accountStatus: "active" | "suspended";
  userRole: "clinician" | "admin";
  email: string | null;
  approvalStatus: "pending_approval" | "approved" | "rejected" | null;
  rejectionReason: string | null;
  reviewedByUserId: string | null;
  reviewedAt: admin.firestore.Timestamp | null;
  failedLoginAttempts: number | null;
  lockedUntil: admin.firestore.Timestamp | null;
}

const collection = () => db.collection("users");

export async function getUser(userId: string): Promise<(User & { id: string }) | null> {
  const doc = await collection().doc(userId).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...(doc.data() as User) };
}

export async function upsertUser(userId: string, data: Partial<User>): Promise<void> {
  await collection().doc(userId).set(data, { merge: true });
}

/**
 * OP-16 ใช้ค้นหาบัญชีด้วย email (natural key เฉพาะบัญชี email/password, db-spec.md § 2.1) —
 * single-field equality query ไม่ต้องมี composite index (firestore-data-model.md § 3)
 */
export async function findUserByEmail(email: string): Promise<(User & { id: string }) | null> {
  const snapshot = await collection().where("email", "==", email).limit(1).get();
  if (snapshot.empty) return null;
  const doc = snapshot.docs[0];
  return { id: doc.id, ...(doc.data() as User) };
}

/** OP-03 ค้นหาบัญชีด้วยชื่อผู้ใช้ HOSXP ที่ผูกไว้ */
export async function findUserByHosxpUsername(name: string): Promise<(User & { id: string }) | null> {
  const snapshot = await collection().where("hosxpUsername", "==", name).limit(1).get();
  if (snapshot.empty) return null;
  const doc = snapshot.docs[0];
  return { id: doc.id, ...(doc.data() as User) };
}

/** OP-02 ค้นหาบัญชีด้วย Provider ID ที่ผูกไว้ (single-field equality ไม่ต้องมี composite index) */
export async function findUserByProviderId(providerId: string): Promise<(User & { id: string }) | null> {
  const snapshot = await collection().where("providerId", "==", providerId).limit(1).get();
  if (snapshot.empty) return null;
  const doc = snapshot.docs[0];
  return { id: doc.id, ...(doc.data() as User) };
}

/**
 * OP-17 ดึงรายการบัญชีที่รอการอนุมัติ (db-spec.md § 2.1: approvalStatus = "pending_approval")
 */
export async function listPendingApprovalUsers(): Promise<Array<User & { id: string }>> {
  const snapshot = await collection().where("approvalStatus", "==", "pending_approval").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as User) }));
}
