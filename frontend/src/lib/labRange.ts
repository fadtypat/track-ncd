// ตีความ VisitLabResult.normalRange (ข้อความอิสระที่ HOSXP บันทึกไว้ ณ เวลาสั่ง lab เช่น "70-110",
// "< 200") เพื่อเลือกสี lab chip (safe/critical) — เมื่อตีความไม่ได้ ให้ถือเป็น "neutral" (ไม่สื่อสี
// ความหมายที่ไม่มีมูล ตาม DESIGN.md §6.4 ห้ามสื่อความหมายทางคลินิกที่ไม่ได้รับรอง)

export type LabTone = "safe" | "critical" | "neutral";

export function classifyLabValue(rawValue: string, normalRange: string | null): LabTone {
  if (!normalRange) return "neutral";
  const value = Number(rawValue.replace(/,/g, ""));
  if (Number.isNaN(value)) return "neutral";

  const rangeMatch = /(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)/.exec(normalRange);
  if (rangeMatch) {
    const lo = Number(rangeMatch[1]);
    const hi = Number(rangeMatch[2]);
    return value >= lo && value <= hi ? "safe" : "critical";
  }

  const ltMatch = /^[<≤]\s*=?\s*(-?\d+(?:\.\d+)?)/.exec(normalRange.trim());
  if (ltMatch) {
    const max = Number(ltMatch[1]);
    return value <= max ? "safe" : "critical";
  }

  const gtMatch = /^[>≥]\s*=?\s*(-?\d+(?:\.\d+)?)/.exec(normalRange.trim());
  if (gtMatch) {
    const min = Number(gtMatch[1]);
    return value >= min ? "safe" : "critical";
  }

  return "neutral";
}

/**
 * ไม่มี ClinicalCriteria ที่รับรองแล้วสำหรับ "ความดันโลหิต" โดยตรง (เกณฑ์ทางคลินิกในระบบนี้ผูกกับผล lab
 * เท่านั้น) จึงใช้ค่ามาตรฐานทั่วไป (≥140/90 mmHg) เพียงเพื่อเลือกสี mini-stat บนการ์ดรายชื่อผู้ป่วยเท่านั้น
 * — ไม่ใช่การวินิจฉัย ไม่เกี่ยวข้องกับ FR-07/NFR-04 (การวิเคราะห์ความเสี่ยงจริงยังคงใช้เฉพาะ OP-07)
 */
export function classifyBp(systolic: number | null, diastolic: number | null): LabTone {
  if (systolic === null || diastolic === null) return "neutral";
  return systolic >= 140 || diastolic >= 90 ? "critical" : "safe";
}

/** ช่วงอ้างอิงทั่วไปสำหรับแสดงสีบน vital tile เท่านั้น (ไม่ใช่การวินิจฉัย) — BMI 18.5–24.9 kg/m² */
export function classifyBmi(bmi: number | null): LabTone {
  if (bmi === null || Number.isNaN(bmi)) return "neutral";
  return bmi >= 18.5 && bmi < 25 ? "safe" : "critical";
}

/** ชีพจรขณะพัก 60–100 bpm */
export function classifyHeartRate(bpm: number | null): LabTone {
  if (bpm === null || Number.isNaN(bpm)) return "neutral";
  return bpm >= 60 && bpm <= 100 ? "safe" : "critical";
}

/** อัตราการหายใจขณะพัก 12–20 ครั้ง/นาที */
export function classifyRespRate(rr: number | null): LabTone {
  if (rr === null || Number.isNaN(rr)) return "neutral";
  return rr >= 12 && rr <= 20 ? "safe" : "critical";
}
