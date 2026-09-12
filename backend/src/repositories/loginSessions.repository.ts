import { db } from "../config/firebase";
import * as admin from "firebase-admin";

/**
 * Subcollection: users/{userId}/loginSessions (db-spec.md § 2.2,
 * firestore-data-model.md § 1) — บันทึกเสริมของ Firebase Authentication เอง
 * (token/session จริงจัดการโดย Firebase Authentication ไม่ใช่ document นี้)
 */
export interface LoginSession {
  loginMethod: "provider_id" | "hosxp" | "email_password";
  loggedInAt: admin.firestore.Timestamp;
  status: "active" | "ended";
}

const subcollection = (userId: string) =>
  db.collection("users").doc(userId).collection("loginSessions");

export async function createLoginSession(
  userId: string,
  loginMethod: LoginSession["loginMethod"]
): Promise<string> {
  const ref = await subcollection(userId).add({
    loginMethod,
    loggedInAt: admin.firestore.FieldValue.serverTimestamp(),
    status: "active",
  });
  return ref.id;
}

export async function listLoginSessions(
  userId: string
): Promise<Array<LoginSession & { id: string }>> {
  const snapshot = await subcollection(userId).orderBy("loggedInAt", "desc").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as LoginSession) }));
}
