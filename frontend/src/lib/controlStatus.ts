import type { PatientBasic } from "../api/types";

/**
 * คุณภาพการควบคุมโรค (Control Status) ของผู้ป่วยเบาหวาน/ความดัน จากค่าล่าสุด 3 ตัว: FBS, HbA1c, BP
 * เกณฑ์ที่ผู้ใช้กำหนด (2026-12-14) — เป็นการสรุปเร็วบนหน้า Dashboard เท่านั้น ไม่ใช่ผลประเมินความเสี่ยง
 * โรคแทรกซ้อนตามชุดเกณฑ์ ncd_* ที่แพทย์รับรอง (ผลจริงอยู่ที่หน้ารายละเอียดผู้ป่วย)
 *
 * 🟢 good     FBS 70–130 · HbA1c < 7 · BP ≤ 140/90
 * 🟡 moderate FBS 131–179 · HbA1c 7–7.9 · BP SBP 141–179 หรือ DBP 91–99
 * 🔴 poor     FBS < 70 หรือ ≥ 180 · HbA1c ≥ 8 · BP SBP ≥ 180 หรือ DBP ≥ 100
 *
 * ค่าที่ตกช่องว่างระหว่างช่วงของผู้ใช้ (เช่น FBS 130.5, HbA1c 7.95) จัดตามขอบ: FBS > 130 และ < 180 = เหลือง,
 * HbA1c ≥ 7 และ < 8 = เหลือง
 */
export type ControlStatus = "good" | "moderate" | "poor";

export const CONTROL_STATUS_LABEL: Record<ControlStatus, string> = {
  good: "ควบคุมได้ดี",
  moderate: "ควบคุมได้ปานกลาง",
  poor: "ควบคุมได้ไม่ดี",
};

const ORDER: Record<ControlStatus, number> = { good: 0, moderate: 1, poor: 2 };

function toNumber(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const n = Number(raw.replace(/,/g, ""));
  return Number.isNaN(n) ? null : n;
}

export function classifyFbsControl(raw: string | null | undefined): ControlStatus | null {
  const v = toNumber(raw);
  if (v === null) return null;
  if (v < 70 || v >= 180) return "poor";
  if (v <= 130) return "good";
  return "moderate";
}

export function classifyHba1cControl(raw: string | null | undefined): ControlStatus | null {
  const v = toNumber(raw);
  if (v === null) return null;
  if (v >= 8) return "poor";
  if (v >= 7) return "moderate";
  return "good";
}

/** ต้องมีทั้งตัวบนและตัวล่าง ไม่เดาจากค่าเดียว */
export function classifyBpControl(systolic: number | null, diastolic: number | null): ControlStatus | null {
  if (systolic === null || diastolic === null) return null;
  if (systolic >= 180 || diastolic >= 100) return "poor";
  if (systolic > 140 || diastolic > 90) return "moderate";
  return "good";
}

/**
 * ระดับรวม = ค่าที่แย่ที่สุดในบรรดาค่าที่มี (ไม่เดาค่าที่ไม่มี) — ไม่มีค่าใดให้ประเมินเลย = null (ไม่แสดงป้าย)
 */
export function patientControlStatus(patient: PatientBasic): ControlStatus | null {
  const parts = [
    classifyBpControl(patient.bpSystolic, patient.bpDiastolic),
    classifyHba1cControl(patient.hba1c?.value),
    classifyFbsControl(patient.fbs?.value),
  ].filter((s): s is ControlStatus => s !== null);
  if (parts.length === 0) return null;
  return parts.reduce((worst, s) => (ORDER[s] > ORDER[worst] ? s : worst));
}

/** ชื่อ class ของ val-chip / badge ตามสถานะ (neutral = ไม่มีค่า) */
export function controlTone(status: ControlStatus | null): "safe" | "caution" | "critical" | "neutral" {
  if (status === "good") return "safe";
  if (status === "moderate") return "caution";
  if (status === "poor") return "critical";
  return "neutral";
}

// ---- หน้ารายละเอียดผู้ป่วย: ค่าล่าสุดของผู้ป่วยแต่ละตัว (พร้อมวันที่ของค่านั้น) ----

export interface DatedControlValue {
  /** ข้อความค่าตามที่แสดง (BP เป็น "ตัวบน/ตัวล่าง") */
  display: string;
  date: string | null;
  status: ControlStatus | null;
}

export interface PatientControlSummary {
  overall: ControlStatus | null;
  bp: DatedControlValue | null;
  hba1c: DatedControlValue | null;
  fbs: DatedControlValue | null;
}

const HBA1C_NAME = /a1c/i;
const FBS_NAME = /(fbs|blood gluc)/i;

/**
 * ค่าล่าสุดที่มีของแต่ละตัว (visits / labHistory เรียงใหม่→เก่า) — BP ต้องมีทั้งตัวบนและตัวล่างใน visit เดียวกัน
 * ไม่มีค่าใด = null ของตัวนั้น (ไม่เดา) ระดับรวมใช้ค่าที่แย่ที่สุดเหมือนป้ายบน Dashboard
 */
export function summarizePatientControl(
  visits: { date: string | null; bpSystolic: number | null; bpDiastolic: number | null }[],
  labHistory: { date: string | null; labResults: { name: string; value: string }[] }[]
): PatientControlSummary {
  const bpVisit = visits.find((v) => v.bpSystolic !== null && v.bpDiastolic !== null);
  const bp: DatedControlValue | null = bpVisit
    ? {
        display: `${bpVisit.bpSystolic}/${bpVisit.bpDiastolic}`,
        date: bpVisit.date,
        status: classifyBpControl(bpVisit.bpSystolic, bpVisit.bpDiastolic),
      }
    : null;

  const latestLab = (pattern: RegExp, classify: (raw: string) => ControlStatus | null): DatedControlValue | null => {
    for (const visit of labHistory) {
      const lab = visit.labResults.find((l) => pattern.test(l.name) && toNumber(l.value) !== null);
      if (lab) return { display: lab.value, date: visit.date, status: classify(lab.value) };
    }
    return null;
  };
  const hba1c = latestLab(HBA1C_NAME, classifyHba1cControl);
  const fbs = latestLab(FBS_NAME, classifyFbsControl);

  const parts = [bp?.status, hba1c?.status, fbs?.status].filter((s): s is ControlStatus => !!s);
  const overall = parts.length ? parts.reduce((w, s) => (ORDER[s] > ORDER[w] ? s : w)) : null;
  return { overall, bp, hba1c, fbs };
}
