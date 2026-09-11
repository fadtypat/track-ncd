import { db } from "../config/firebase";

/**
 * Collection: ncdGroups (docs/02-design/02-technical/db-spec.md § 2.4,
 * detailed-design/firestore-data-model.md § 1) — lookup คงที่ 6 กลุ่มโรค NCDs
 */
export interface NcdGroup {
  name: string;
  icd10Range: string;
}

const collection = () => db.collection("ncdGroups");

export async function upsertNcdGroup(id: string, data: NcdGroup): Promise<void> {
  await collection().doc(id).set(data, { merge: true });
}

export async function listNcdGroups(): Promise<Array<NcdGroup & { id: string }>> {
  const snapshot = await collection().get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as NcdGroup) }));
}

export async function countNcdGroups(): Promise<number> {
  const snapshot = await collection().count().get();
  return snapshot.data().count;
}
