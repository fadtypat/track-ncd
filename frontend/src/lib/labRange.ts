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
