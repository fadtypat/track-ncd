import { Request, Response, NextFunction } from "express";
import { getUser } from "../repositories/users.repository";
import { verifyAccessToken } from "../services/tokens.service";
import { logPatientAccessDenied } from "../services/patientAccessControl.service";

/**
 * OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย (api-spec.md § OP-04) — ระบุ "ผู้ใช้ปัจจุบัน" จาก session
 * token (JWT ที่ backend ออกเอง — tokens.service) แล้วตรวจว่า token ยังใช้งานได้, บัญชียัง "ใช้งานได้" (ไม่ถูก
 * ระงับ), และแนบ userRole ไปกับ request (ผ่าน requireAdmin ด้านล่างสำหรับ operation ที่จำกัดเฉพาะ
 * ผู้ดูแลระบบ)
 *
 * *แก้ไขเมื่อ 2026-09-13 (NFR-02 ผ่อนคลาย)*: OP-04 เลิกตรวจสอบ PatientAccessGrant ต่อ HN แล้ว —
 * บทบาทผู้ใช้ (clinician/admin) + สถานะบัญชี (อนุมัติแล้ว) ที่ตรวจในนี้เพียงพอต่อการอนุญาตเข้าถึงข้อมูล
 * ผู้ป่วยทุกคนแล้ว (ดู services/patientAccessControl.service.ts)
 */
export interface AuthenticatedRequest extends Request {
  userId?: string;
  userRole?: "clinician" | "admin";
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
    const decoded = await verifyAccessToken(match[1]);
    const user = await getUser(decoded.uid);
    if (!user || user.accountStatus !== "active") {
      // NFR-05: token ถูกต้องแต่บัญชีใช้งานไม่ได้ และกำลังเรียกข้อมูลของผู้ป่วยรายหนึ่ง -> บันทึกว่าถูกปฏิเสธ
      // (ไม่ทราบตัวผู้ใช้เมื่อ token ใช้ไม่ได้/ไม่มี header จึงบันทึกไม่ได้ ตาม schema ที่ต้องมี accessedByUserId)
      const hn = req.params?.hn;
      if (hn) {
        await logPatientAccessDenied(
          decoded.uid,
          hn,
          user ? "บัญชีไม่อยู่ในสถานะใช้งานได้ (ถูกระงับหรือรออนุมัติ)" : "ไม่พบบัญชีผู้ใช้"
        );
      }
      res.status(401).json({
        status: "error",
        message: "บัญชีนี้ไม่สามารถใช้งานได้ (ไม่พบบัญชี หรือถูกระงับใช้งาน)",
      });
      return;
    }
    req.userId = decoded.uid;
    req.userRole = user.userRole;
    next();
  } catch (error) {
    res.status(401).json({
      status: "error",
      message: "Session หมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่",
    });
  }
}

/**
 * OP-17/OP-18 บังคับว่าต้องเป็นบทบาท "ผู้ดูแลระบบ (admin)" เท่านั้น (api-spec.md § OP-17/OP-18) —
 * เรียกต่อจาก requireAuth เสมอ (ต้องรู้ req.userRole มาก่อนแล้ว)
 */
export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (req.userRole !== "admin") {
    res.status(403).json({
      status: "error",
      message: "เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่เรียกใช้งานนี้ได้",
    });
    return;
  }
  next();
}
