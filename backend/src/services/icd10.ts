/**
 * จับคู่รหัส ICD-10 ของผู้ป่วย (ไม่มีจุดทศนิยม เช่น "E119", "N183" ตามรูปแบบที่ HOSXP บันทึกจริงใน
 * trackncd.sql) กับ NCDGroup.icd10Range (มีจุดทศนิยมเมื่อจำเป็น เช่น "N18.3-N18.9" ตาม
 * backend/scripts/seed-ncd-groups.ts) — ใช้เพื่อหากลุ่มโรค NCDs ของผู้ป่วยก่อนเลือก ClinicalCriteria
 * ที่เกี่ยวข้องใน OP-07 (complication-risk-analysis)
 */

interface ParsedIcd10 {
  letter: string;
  major: number;
  minor: number | null;
}

function parseIcd10(raw: string): ParsedIcd10 | null {
  const cleaned = raw.trim().toUpperCase();
  const match = /^([A-Z])(\d{2})\.?(\d+)?$/.exec(cleaned);
  if (!match) return null;
  const [, letter, majorStr, minorStr] = match;
  return {
    letter,
    major: Number(majorStr),
    minor: minorStr === undefined ? null : Number(minorStr),
  };
}

/**
 * true เมื่อ code (เช่น "E119") อยู่ใน range (เช่น "E10-E14" หรือรหัสเดี่ยว "J44") — ถ้า range เป็น
 * รหัสเดี่ยวหรือ major ต้นทาง/ปลายทางต่างกัน จะเทียบแค่ major (ไม่สนใจ minor/subcode) ถ้า major
 * ต้นทาง/ปลายทางเท่ากัน (เช่น "N18.3-N18.9") จะเทียบ minor ด้วย
 */
export function isIcd10InRange(code: string, range: string): boolean {
  const parsedCode = parseIcd10(code);
  if (!parsedCode) return false;

  const [loRaw, hiRaw] = range.includes("-") ? range.split("-") : [range, range];
  const lo = parseIcd10(loRaw);
  const hi = parseIcd10(hiRaw);
  if (!lo || !hi) return false;
  if (parsedCode.letter !== lo.letter || lo.letter !== hi.letter) return false;

  if (lo.major === hi.major && lo.minor !== null && hi.minor !== null) {
    return (
      parsedCode.major === lo.major &&
      parsedCode.minor !== null &&
      parsedCode.minor >= lo.minor &&
      parsedCode.minor <= hi.minor
    );
  }

  return parsedCode.major >= lo.major && parsedCode.major <= hi.major;
}
