import * as admin from "firebase-admin";
import * as path from "path";

/**
 * (legacy) เชื่อมต่อ Cloud Firestore ผ่าน Firebase Admin SDK — ใช้เฉพาะสคริปต์ย้ายข้อมูลครั้งเดียวใน scripts/
 * (migrate-*.ts, import-*.ts) ตัวระบบหลักเลิกใช้ Firebase แล้ว (2026-12-14) ไม่ import ไฟล์นี้จาก src/
 * ใช้ service account key — คนละ credential กับ firebaseConfig ฝั่ง client
 * (docs/02-design/02-technical/technology-stack.md § 2.4, § 2.7)
 */
function initFirebaseAdmin(): admin.app.App {
  if (admin.apps.length > 0) {
    return admin.app();
  }

  const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credentialPath) {
    throw new Error(
      "GOOGLE_APPLICATION_CREDENTIALS ไม่ได้ตั้งค่า — ดู backend/.env.example"
    );
  }

  return admin.initializeApp({
    credential: admin.credential.cert(path.resolve(credentialPath)),
    projectId: process.env.FIREBASE_PROJECT_ID,
  });
}

export const firebaseApp = initFirebaseAdmin();
export const db = firebaseApp.firestore();
