// พอร์ตตรงจาก backend/src/services/icd10.ts (isIcd10InRange) — ใช้ฝั่ง frontend เพื่อแสดง badge
// กลุ่มโรค NCDs (feature-list.md § 2) จาก diagnosisCodes ที่ GET /patients/:hn คืนมา โดยไม่ต้องให้
// backend denormalize ncdGroupIds เพิ่ม (สอดคล้องกับที่ api-spec.md ระบุว่า client ที่ต้องแสดงชื่อ
// กลุ่มโรคดึง GET /ncd-groups แยกเอง)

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

export function matchNcdGroups<T extends { icd10Range: string }>(
  diagnosisCodes: string[],
  groups: T[]
): T[] {
  return groups.filter((group) => diagnosisCodes.some((code) => isIcd10InRange(code, group.icd10Range)));
}
