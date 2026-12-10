import * as admin from "firebase-admin";
import { db } from "../config/firebase";

/**
 * ตัวนับการ login HOSXP ผิดต่อ username (NFR-09 ขยายมาใช้กับ OP-03) — แยก collection จาก `users` เพราะ
 * ผู้ใช้ HOSXP ที่ยังไม่เคย login สำเร็จยังไม่มีเอกสารใน `users` และต้องนับ/ล็อกได้เหมือนกันไม่ว่า username
 * จะมีอยู่จริงหรือไม่ (ไม่เปิดเผยว่า username มีอยู่)
 * Collection: hosxpLoginAttempts/{username ตัวพิมพ์เล็ก} — เข้าถึงผ่าน backend (Admin SDK) เท่านั้น
 */
export interface HosxpLoginAttempt {
  failedAttempts: number;
  lockedUntil: admin.firestore.Timestamp | null;
}

const docRef = (loginname: string) =>
  db.collection("hosxpLoginAttempts").doc(encodeURIComponent(loginname.toLowerCase().slice(0, 100)));

/** คืนเวลาที่ล็อกถึง ถ้ายังล็อกอยู่ ไม่เช่นนั้นคืน null */
export async function getActiveLock(loginname: string): Promise<admin.firestore.Timestamp | null> {
  const snap = await docRef(loginname).get();
  const lockedUntil = (snap.data() as HosxpLoginAttempt | undefined)?.lockedUntil ?? null;
  return lockedUntil && lockedUntil.toMillis() > Date.now() ? lockedUntil : null;
}

/** บันทึกการ login ผิด 1 ครั้ง (ใน transaction กันนับพลาดเมื่อยิงพร้อมกัน) คืน true ถ้าครั้งนี้ทำให้ถูกล็อก */
export async function recordFailure(
  loginname: string,
  maxAttempts: number,
  lockMinutes: number
): Promise<boolean> {
  const ref = docRef(loginname);
  return db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data() as HosxpLoginAttempt | undefined;
    // การล็อกก่อนหน้าหมดอายุแล้ว -> เริ่มนับใหม่
    const expired = data?.lockedUntil && data.lockedUntil.toMillis() <= Date.now();
    const attempts = (expired ? 0 : data?.failedAttempts ?? 0) + 1;
    const locked = attempts >= maxAttempts;
    tx.set(ref, {
      failedAttempts: attempts,
      lockedUntil: locked
        ? admin.firestore.Timestamp.fromMillis(Date.now() + lockMinutes * 60 * 1000)
        : null,
    });
    return locked;
  });
}

/** login สำเร็จ -> ล้างตัวนับ */
export async function clearAttempts(loginname: string): Promise<void> {
  await docRef(loginname).delete();
}
