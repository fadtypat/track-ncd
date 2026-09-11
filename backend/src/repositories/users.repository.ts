import { db } from "../config/firebase";

/**
 * Collection: users (db-spec.md § 2.1, firestore-data-model.md § 1)
 * Document ID = Firebase Authentication UID
 */
export interface User {
  fullName: string;
  clinicalRole: string;
  providerId: string | null;
  hosxpUsername: string | null;
  accountStatus: "active" | "suspended";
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
