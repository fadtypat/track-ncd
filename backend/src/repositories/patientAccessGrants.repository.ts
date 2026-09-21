import { db } from "../config/firebase";
import * as admin from "firebase-admin";

/**
 * Collection: patientAccessGrants (db-spec.md § 2.3, firestore-data-model.md § 1, § 3)
 * top-level (ไม่ nest ใต้ users) — ต้อง query ได้ทั้งตาม granteeUserId และ patientHN
 * ต้องมี composite index: (granteeUserId, status), (patientHN, status) — ดู firebase/firestore.indexes.json
 */
export interface PatientAccessGrant {
  granteeUserId: string;
  grantorUserId: string;
  patientHN: string;
  scope: string;
  status: "active" | "revoked";
  grantedAt: admin.firestore.Timestamp;
  revokedByUserId: string | null;
  revokedAt: admin.firestore.Timestamp | null;
}

const collection = () => db.collection("patientAccessGrants");

export async function createGrant(
  data: Omit<PatientAccessGrant, "status" | "grantedAt" | "revokedByUserId" | "revokedAt">
): Promise<string> {
  const ref = await collection().add({
    ...data,
    status: "active",
    grantedAt: admin.firestore.FieldValue.serverTimestamp(),
    revokedByUserId: null,
    revokedAt: null,
  });
  return ref.id;
}

export async function getGrantById(
  grantId: string
): Promise<(PatientAccessGrant & { id: string }) | null> {
  const doc = await collection().doc(grantId).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...(doc.data() as PatientAccessGrant) };
}

export async function updateGrantScope(grantId: string, scope: string): Promise<void> {
  await collection().doc(grantId).update({ scope });
}

/** access-management.html แสดง "รายการสิทธิ์ทั้งหมด" ให้ทุกคนดูได้ (self-service, ไม่มี hierarchy — ดู
 * api-spec.md § 5 สมมติฐานสำคัญ) ไม่ใช่ operation ที่มีรหัสแยกใน api-spec.md (เหมือน GET /ncd-groups) */
export async function listAllGrants(): Promise<Array<PatientAccessGrant & { id: string }>> {
  const snapshot = await collection().orderBy("grantedAt", "desc").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as PatientAccessGrant) }));
}

export async function findActiveGrant(
  granteeUserId: string,
  patientHN: string
): Promise<(PatientAccessGrant & { id: string }) | null> {
  const snapshot = await collection()
    .where("granteeUserId", "==", granteeUserId)
    .where("patientHN", "==", patientHN)
    .where("status", "==", "active")
    .limit(1)
    .get();
  if (snapshot.empty) return null;
  const doc = snapshot.docs[0];
  return { id: doc.id, ...(doc.data() as PatientAccessGrant) };
}

export async function listGrantsForPatient(
  patientHN: string
): Promise<Array<PatientAccessGrant & { id: string }>> {
  const snapshot = await collection()
    .where("patientHN", "==", patientHN)
    .where("status", "==", "active")
    .get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as PatientAccessGrant) }));
}

export async function revokeGrant(grantId: string, revokedByUserId: string): Promise<void> {
  await collection().doc(grantId).update({
    status: "revoked",
    revokedByUserId,
    revokedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
}
