import { getVisitForRiskAnalysis } from "../repositories/hosxpPatients.repository";
import { listNcdGroups } from "../repositories/ncdGroups.repository";
import { listCertifiedCriteria, ClinicalCriteria } from "../repositories/clinicalCriteria.repository";
import { isIcd10InRange } from "./icd10";

/**
 * OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit
 * (docs/02-design/02-technical/detailed-design/complication-risk-analysis.md)
 *
 * หมายเหตุ: เอกสารเรียก operation นี้ว่า OP-07 — ในเทรดก่อนหน้าถูกเรียกผิดเป็น "OP-06" ซ้ำๆ
 * (OP-06 คือ [[visit-history-lab-trend]] ที่ implement ไปแล้วก่อนหน้านี้)
 */
export type RiskAssessmentStatus = "at_risk" | "not_at_risk" | "insufficient_data";

export interface RiskAssessmentResult {
  criteriaId: string;
  ncdGroupId: string;
  labParameter: string;
  comparisonOperator: ClinicalCriteria["comparisonOperator"];
  thresholdValue: number;
  unit: string;
  status: RiskAssessmentStatus;
  /** มีค่าเฉพาะเมื่อ status = "at_risk" (FR-09) */
  causingLabValue: number | null;
  /** มีค่าเฉพาะเมื่อ status = "at_risk" (FR-09) */
  relatedComplicationName: string | null;
}

function compare(value: number, operator: ClinicalCriteria["comparisonOperator"], threshold: number): boolean {
  switch (operator) {
    case "gt":
      return value > threshold;
    case "lt":
      return value < threshold;
    case "gte":
      return value >= threshold;
    case "lte":
      return value <= threshold;
  }
}

/**
 * @returns null เมื่อไม่พบ visit ตาม HN/รหัส visit ที่ระบุ (ผู้เรียกควรคืน 404)
 */
export async function analyzeVisitComplicationRisk(
  hn: string,
  vn: string
): Promise<RiskAssessmentResult[] | null> {
  const visit = await getVisitForRiskAnalysis(hn, vn);
  if (!visit) return null;

  const ncdGroups = await listNcdGroups();
  const matchedGroupIds = new Set(
    ncdGroups
      .filter((group) => visit.diagnosisCodes.some((code) => isIcd10InRange(code, group.icd10Range)))
      .map((group) => group.id)
  );

  const certifiedCriteria = await listCertifiedCriteria();
  const relevantCriteria = certifiedCriteria.filter((c) => matchedGroupIds.has(c.ncdGroupId));

  return relevantCriteria.map((criteria): RiskAssessmentResult => {
    const labValue = visit.numericLabResultsByName.get(criteria.labParameter);

    if (labValue === undefined) {
      // FR-15: visit ไม่มีค่าผล lab ที่เกณฑ์นี้ต้องการ — ห้าม default เป็น "ไม่เข้าเกณฑ์"
      return {
        criteriaId: criteria.id,
        ncdGroupId: criteria.ncdGroupId,
        labParameter: criteria.labParameter,
        comparisonOperator: criteria.comparisonOperator,
        thresholdValue: criteria.thresholdValue,
        unit: criteria.unit,
        status: "insufficient_data",
        causingLabValue: null,
        relatedComplicationName: null,
      };
    }

    const atRisk = compare(labValue, criteria.comparisonOperator, criteria.thresholdValue);
    return {
      criteriaId: criteria.id,
      ncdGroupId: criteria.ncdGroupId,
      labParameter: criteria.labParameter,
      comparisonOperator: criteria.comparisonOperator,
      thresholdValue: criteria.thresholdValue,
      unit: criteria.unit,
      status: atRisk ? "at_risk" : "not_at_risk",
      causingLabValue: atRisk ? labValue : null,
      relatedComplicationName: atRisk ? criteria.relatedComplicationName : null,
    };
  });
}
