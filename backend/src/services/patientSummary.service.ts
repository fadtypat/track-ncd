import type { Level, NcdRiskAssessment } from "./ncdRiskAssessment.service";

/**
 * ข้อความสรุประดับผู้ป่วยจากแม่แบบข้อความคงที่ (FR-24–FR-26, NFR-10)
 * docs/02-design/02-technical/detailed-design/template-based-patient-summary.md
 *
 * - ไม่ใช้ AI/โมเดล ไม่เรียกเครือข่ายภายนอก ไม่เก็บลงฐานข้อมูล (NFR-10 ก)
 * - แทนค่าจาก NcdRiskAssessment ที่คำนวณแล้วเท่านั้น ไม่กำหนดหรือเปลี่ยนสี/ระดับเอง (FR-25 ก, ง)
 * - รายการที่ข้อมูลไม่พอระบุ "ข้อมูลไม่เพียงพอสำหรับประเมิน" ไม่สรุปว่าไม่เสี่ยง/ปกติ (FR-25 ข)
 * - ไม่ระบุการคัดแยก ("ควรพบแพทย์"/"พยาบาลตรวจแทน") และมีคำเตือนตัวช่วยเสมอ (FR-26)
 * - ถ้อยคำเป็นร่าง ยังไม่ผ่านการตรวจจากทีมแพทย์ (ดู spec § ประเด็นที่ยังไม่ได้ยืนยัน)
 */
export type SummaryStatus =
  | "composed"
  | "not_composed_out_of_scope"
  | "not_composed_failed";

export interface PatientSummary {
  status: SummaryStatus;
  /** มีค่าเมื่อ status = composed เท่านั้น (คู่กับ disclaimer เสมอ) */
  text: string | null;
  disclaimer: string | null;
}

/** ร่างที่ 1 ของเอกสารตรวจถ้อยคำ (docs/03-testing/02-test-result/20261214-02-summary-template-clinical-review.md § 6) */
export const SUMMARY_DISCLAIMER =
  "เป็นเพียงตัวช่วยจากข้อมูลที่ระบบมี พยาบาลและแพทย์เป็นผู้ตัดสินใจเสมอ ควรพิจารณาร่วมกับการซักประวัติและการตรวจผู้ป่วย";

const INSUFFICIENT = "ข้อมูลไม่เพียงพอสำหรับประเมิน";

const LEVEL_TH: Record<Exclude<Level, "unknown">, string> = {
  very_high: "สูงมาก",
  high: "สูง",
  moderate: "ปานกลาง",
  low: "ต่ำ",
};

const ORGAN_TH: Record<string, string> = {
  kidney: "ไต",
  cardio: "หัวใจและหลอดเลือดสมอง",
  eye: "ตา",
  foot: "เท้า",
  hypoglycemia: "น้ำตาลต่ำรุนแรง",
};

const DIABETES_PREFIXES = ["E10", "E11", "E12", "E13", "E14"];
const HYPERTENSION_PREFIXES = ["I10", "I11", "I12", "I13", "I14", "I15"];

function groupsOf(diagnosisCodes: string[]): string[] {
  const has = (prefixes: string[]) =>
    diagnosisCodes.some((c) => prefixes.some((p) => c.startsWith(p)));
  const groups: string[] = [];
  if (has(DIABETES_PREFIXES)) groups.push("เบาหวาน");
  if (has(HYPERTENSION_PREFIXES)) groups.push("ความดันโลหิตสูง");
  return groups;
}

/** ประกอบข้อความตามแม่แบบร่างที่ 1 (ส่วน A–D) — pure function, throw ได้ (ผู้เรียกจับแล้วคืน not_composed_failed) */
export function composePatientSummaryText(a: NcdRiskAssessment): string {
  const lines: string[] = ["สรุปผลประเมินความเสี่ยงโรคแทรกซ้อน (ประเมินจากชุดเกณฑ์ที่รับรองแล้ว)"];

  // B. ภาพรวม — สี/ระดับมาจากผลประเมินเท่านั้น (FR-25 ก)
  const band = a.trafficLight.bandNameTh ?? INSUFFICIENT;
  const overall =
    a.overall.level === "unknown"
      ? INSUFFICIENT
      : a.overall.level === "low"
        ? `ต่ำ ตามเกณฑ์ที่ระบบใช้${a.overall.incomplete ? " (บางเงื่อนไขยังประเมินไม่ได้)" : ""}`
        : LEVEL_TH[a.overall.level];
  lines.push(`ปิงปองจราจร: ${band} · ระดับความเสี่ยงรวม: ${overall}`);

  // C. รายระบบ 1 บรรทัดต่อระบบ — ข้อมูลไม่พอของระบบหนึ่งไม่ทำให้ระบบอื่นหาย (FR-25 ข)
  for (const o of a.organRisks) {
    const name = ORGAN_TH[o.organ] ?? o.organ;
    if (o.level === "unknown") {
      lines.push(`- ${name}: ${INSUFFICIENT}${o.unevaluable.length ? ` (${o.unevaluable.join(", ")})` : ""}`);
    } else if (o.matched.length) {
      lines.push(`- ${name}: ความเสี่ยง${LEVEL_TH[o.level]} — ${o.matched.join(", ")}`);
    } else {
      lines.push(`- ${name}: ความเสี่ยง${LEVEL_TH[o.level]} ตามเกณฑ์ที่ระบบใช้`);
    }
  }

  // D. ปิดท้าย
  lines.push("", "ข้อความนี้ประกอบจากผลประเมินของระบบโดยอัตโนมัติ");
  return lines.join("\n");
}

/** FR-24: ไม่ throw — ประกอบไม่สำเร็จ = สถานะ not_composed_failed แต่ผลประเมินยังคืนตามปกติ */
export function buildPatientSummary(a: NcdRiskAssessment, diagnosisCodes: string[]): PatientSummary {
  const groups = groupsOf(diagnosisCodes);
  if (groups.length === 0) {
    return { status: "not_composed_out_of_scope", text: null, disclaimer: null };
  }
  try {
    return { status: "composed", text: composePatientSummaryText(a), disclaimer: SUMMARY_DISCLAIMER };
  } catch (error) {
    console.error("ประกอบข้อความสรุปผู้ป่วยไม่สำเร็จ:", error instanceof Error ? error.message : error);
    return { status: "not_composed_failed", text: null, disclaimer: null };
  }
}
