import { Request, Response, NextFunction } from "express";
import * as admin from "firebase-admin";
import { getUser } from "../repositories/users.repository";

/**
 * OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย (api-spec.md § OP-04) — ส่วนแรก: ระบุ "ผู้ใช้ปัจจุบัน"
 * จาก session token ที่ออกโดย Firebase Authentication แล้วตรวจว่า token ยังใช้งานได้และบัญชียัง
 * "ใช้งานได้" (ไม่ถูกระงับ) ก่อน — ส่วนที่สอง (ตรวจ PatientAccessGrant ต่อ HN ที่ร้องขอ) อยู่ที่
 * services/patientAccessControl.service.ts เพราะต้องรู้ HN จาก route param ซึ่ง middleware นี้ยังไม่รู้
 */
export interface AuthenticatedRequest extends Request {
  userId?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.header("Authorization") ?? "";
  const match = /^Bearer (.+)$/.exec(header);
  if (!match) {
    res.status(401).json({
      status: "error",
      message: "ต้องเข้าสู่ระบบก่อนใช้งาน (ไม่พบ Authorization header)",
    });
    return;
  }

  try {
    const decoded = await admin.auth().verifyIdToken(match[1]);
    const user = await getUser(decoded.uid);
    if (!user || user.accountStatus !== "active") {
      res.status(401).json({
        status: "error",
        message: "บัญชีนี้ไม่สามารถใช้งานได้ (ไม่พบบัญชี หรือถูกระงับใช้งาน)",
      });
      return;
    }
    req.userId = decoded.uid;
    next();
  } catch (error) {
    res.status(401).json({
      status: "error",
      message: "Session หมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่",
    });
  }
}
