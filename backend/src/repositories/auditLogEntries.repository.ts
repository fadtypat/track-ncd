import { db } from "../config/firebase";
import * as admin from "firebase-admin";

/**
 * Collection: auditLogEntries (db-spec.md § 2.6, firestore-data-model.md § 1, § 3)
 * top-level, append-only — ต้องมี composite index (patientHN, accessedAt desc)
 * และ (accessedByUserId, accessedAt desc) — ดู firebase/firestore.indexes.json
 */
export interface AuditLogEntry {
  patientHN: string;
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
