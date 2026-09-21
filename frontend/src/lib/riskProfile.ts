import type { NcdGroup, RiskAssessmentResult } from "../api/types";

export interface GroupRiskRatio {
  ncdGroupId: string;
  groupName: string;
  /** 0-100 — สัดส่วนเกณฑ์ certified ของกลุ่มนี้ที่ "at_risk" เทียบกับที่ประเมินได้ทั้งหมด (ไม่นับ insufficient_data) */
  percent: number;
  evaluatedCount: number;
}

/**
 * คำนวณสัดส่วนความเสี่ยงต่อกลุ่มโรค NCDs จากผล OP-07 จริง (ไม่ใช่ข้อมูลตัวอย่าง) — ใช้กับ
 * radar chart ตาม DESIGN.md § 7.6 นับเฉพาะเกณฑ์ที่มีผล at_risk/not_at_risk (ไม่นับ
 * insufficient_data เข้าตัวหาร เพราะยังไม่มีข้อมูลเพียงพอจะสรุปทิศทางใดทิศทางหนึ่ง)
 */
export function computeGroupRiskRatios(
  results: RiskAssessmentResult[],
  ncdGroups: NcdGroup[]
): GroupRiskRatio[] {
  const byGroup = new Map<string, RiskAssessmentResult[]>();
  for (const r of results) {
    if (!byGroup.has(r.ncdGroupId)) byGroup.set(r.ncdGroupId, []);
    byGroup.get(r.ncdGroupId)!.push(r);
  }

  const ratios: GroupRiskRatio[] = [];
  for (const [ncdGroupId, groupResults] of byGroup) {
    const evaluated = groupResults.filter((r) => r.status !== "insufficient_data");
    if (evaluated.length === 0) continue;
    const atRisk = evaluated.filter((r) => r.status === "at_risk").length;
    ratios.push({
      ncdGroupId,
      groupName: ncdGroups.find((g) => g.id === ncdGroupId)?.name ?? ncdGroupId,
      percent: Math.round((atRisk / evaluated.length) * 100),
      evaluatedCount: evaluated.length,
    });
  }
  return ratios;
}

/**
 * สัดส่วนเกณฑ์ at_risk รวมทุกกลุ่มโรคของ visit นี้ (0-100%) — คำนวณจริงจาก OP-07 เช่นกัน
 * (ต่างจาก "คะแนนความเสี่ยง /100" ในภาพอ้างอิงที่ไม่มีสูตรรับรองทางคลินิก — ดู DESIGN.md § 7.8 ข้อ 4)
 * คืนค่า null เมื่อไม่มีเกณฑ์ใดประเมินได้เลย (ข้อมูลไม่เพียงพอทั้งหมด)
 */
export function computeOverallRiskPercent(results: RiskAssessmentResult[]): number | null {
  const evaluated = results.filter((r) => r.status !== "insufficient_data");
  if (evaluated.length === 0) return null;
  const atRisk = evaluated.filter((r) => r.status === "at_risk").length;
  return Math.round((atRisk / evaluated.length) * 100);
}
