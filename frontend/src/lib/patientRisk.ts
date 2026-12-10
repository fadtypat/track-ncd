import type { PatientBasic } from "../api/types";
import { classifyBp, classifyLabValue, type LabTone } from "./labRange";

/**
 * ป้ายเสี่ยงอย่างย่อ — ไม่ใช่ผลจาก OP-07 (เกณฑ์ certified + rule-based เต็มรูปแบบ ดูหน้า
 * รายละเอียดผู้ป่วย) แต่เป็นการสรุปเร็วจาก 3 ค่าที่ backend ส่งมาให้แล้วต่อผู้ป่วย (BP/HbA1c/FBS ของ
 * visit ล่าสุด) ด้วย normalRange เดียวกับที่ใช้กับ lab chip หน้ารายละเอียด — ถ้ามีค่าใดค่าหนึ่งผิดปกติ
 * ถือว่า "เสี่ยงสูงมาก" ถ้าไม่มีเลยและมีอย่างน้อย 1 ค่าให้ตรวจ ถือว่า "เสี่ยงต่ำ" ไม่แสดงป้ายเมื่อไม่มี
 * ข้อมูลใดๆ ให้ประเมิน
 */
export function patientCardRiskTone(patient: PatientBasic): LabTone {
  const tones: LabTone[] = [classifyBp(patient.bpSystolic, patient.bpDiastolic)];
  if (patient.hba1c) tones.push(classifyLabValue(patient.hba1c.value, patient.hba1c.normalRange));
  if (patient.fbs) tones.push(classifyLabValue(patient.fbs.value, patient.fbs.normalRange));
  if (tones.some((t) => t === "critical")) return "critical";
  if (tones.some((t) => t === "safe")) return "safe";
  return "neutral";
}
