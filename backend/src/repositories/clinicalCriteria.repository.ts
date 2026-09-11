import { db } from "../config/firebase";
import * as admin from "firebase-admin";

/**
 * Collection: clinicalCriteria (db-spec.md § 2.5, firestore-data-model.md § 1)
 */
export interface ClinicalCriteria {
  ncdGroupId: string;
  labParameter: string;
  comparisonOperator: "gt" | "lt" | "gte" | "lte";
  thresholdValue: number;
  unit: string;
  relatedComplicationName: string;
  certificationStatus: "pending" | "certified";
  certifiedByUserId: string | null;
  certifiedAt: admin.firestore.Timestamp | null;
  lastUpdatedAt: admin.firestore.Timestamp;
}

const collection = () => db.collection("clinicalCriteria");

export async function listCriteria(): Promise<Array<ClinicalCriteria & { id: string }>> {
  const snapshot = await collection().get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as ClinicalCriteria) }));
}

export async function listCertifiedCriteria(): Promise<
  Array<ClinicalCriteria & { id: string }>
> {
  const snapshot = await collection().where("certificationStatus", "==", "certified").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as ClinicalCriteria) }));
}

export async function createCriteria(data: ClinicalCriteria): Promise<string> {
  const ref = await collection().add(data);
  return ref.id;
}

export async function getCriteriaById(
  id: string
): Promise<(ClinicalCriteria & { id: string }) | null> {
  const doc = await collection().doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...(doc.data() as ClinicalCriteria) };
}

export async function updateCriteria(
  id: string,
  data: Partial<ClinicalCriteria>
): Promise<void> {
  await collection().doc(id).update(data);
}
