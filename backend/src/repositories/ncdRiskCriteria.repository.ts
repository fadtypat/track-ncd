import { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

export interface TrafficLightBand {
  bandCode: string;
  nameTh: string;
  severityRank: number;
  sysFrom: number | null; sysTo: number | null;
  diaFrom: number | null; diaTo: number | null;
  hba1cFrom: number | null; hba1cTo: number | null;
  fbsFrom: number | null; fbsTo: number | null;
}

export interface ComplicationDefinition {
  code: string;
  nameTh: string;
  sourceType: "icd10" | "lab" | "screening";
  makesBlack: boolean;
  icd10Prefixes: string[];
}

export interface OverallLevel {
  riskLevel: "very_high" | "high" | "moderate" | "low";
  proposedActionTh: string;
}

/** นิยาม care gap 1 รายการ (ncd_care_gaps) — ตัวเงื่อนไขเชิงตรรกะอยู่ใน careGapAssessment.service.ts ตามรหัส */
export interface CareGapDefinition {
  code: string;
  nameTh: string;
  missingConditionTh: string;
  appliesTo: "all" | "diabetes";
  lookbackMonths: number | null;
  ageMin: number | null;
}

export interface NcdCriteriaSet {
  id: number;
  code: string;
  name: string;
  status: "draft" | "certified";
  careGaps: CareGapDefinition[];
  bands: TrafficLightBand[];
  complications: ComplicationDefinition[];
  overallLevels: OverallLevel[];
  /** ค่า threshold ของเงื่อนไขรายระบบ key = "organ:risk_level:metric" */
  thresholds: Map<string, { threshold: number; durationDays: number | null }>;
}

const n = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

/**
 * โหลดชุดเกณฑ์ ncd_* ที่ใช้งานได้ — NFR-04: ใช้เฉพาะชุดที่ certified เท่านั้น
 * ยกเว้นตั้ง NCD_ALLOW_DRAFT_CRITERIA=true (ใช้ชุด draft ล่าสุดได้ ผลลัพธ์จะติดป้าย draft เสมอ)
 */
export async function loadActiveCriteriaSet(): Promise<NcdCriteriaSet | null> {
  const allowDraft = process.env.NCD_ALLOW_DRAFT_CRITERIA === "true";
  const [setRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT id, code, name, status FROM ncd_criteria_sets
      WHERE status = 'certified' ${allowDraft ? "OR status = 'draft'" : ""}
      ORDER BY (status = 'certified') DESC, id DESC LIMIT 1`
  );
  const set = setRows[0];
  if (!set) return null;

  const [bandRows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT * FROM ncd_traffic_light_bands WHERE set_id = ? ORDER BY severity_rank",
    [set.id]
  );
  const [compRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT d.code, d.name_th, d.source_type, d.makes_black, c.icd10_prefix
       FROM ncd_complication_definitions d
       LEFT JOIN ncd_complication_icd10_codes c ON c.definition_id = d.id
      WHERE d.set_id = ? ORDER BY d.id`,
    [set.id]
  );
  const [levelRows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT risk_level, proposed_action_th FROM ncd_overall_risk_levels WHERE set_id = ? ORDER BY eval_order",
    [set.id]
  );

  const [thRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT r.organ, r.risk_level, c.metric, c.threshold, c.duration_days
       FROM ncd_organ_risk_rules r JOIN ncd_organ_risk_conditions c ON c.rule_id = r.id
      WHERE r.set_id = ? AND c.metric IS NOT NULL AND c.threshold IS NOT NULL`,
    [set.id]
  );
  const [gapRows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT code, name_th, missing_condition_th, applies_to, lookback_months, age_min FROM ncd_care_gaps WHERE set_id = ? ORDER BY id",
    [set.id]
  );
  const thresholds = new Map<string, { threshold: number; durationDays: number | null }>();
  thRows.forEach((r) =>
    thresholds.set(`${r.organ}:${r.risk_level}:${r.metric}`, {
      threshold: Number(r.threshold),
      durationDays: n(r.duration_days),
    })
  );

  const complications = new Map<string, ComplicationDefinition>();
  compRows.forEach((r) => {
    const def: ComplicationDefinition = complications.get(r.code) ?? {
      code: r.code,
      nameTh: r.name_th,
      sourceType: r.source_type,
      makesBlack: !!r.makes_black,
      icd10Prefixes: [],
    };
    if (r.icd10_prefix) def.icd10Prefixes.push(String(r.icd10_prefix).toUpperCase());
    complications.set(r.code, def);
  });

  return {
    id: set.id,
    code: set.code,
    name: set.name,
    status: set.status,
    careGaps: gapRows.map((g) => ({
      code: g.code,
      nameTh: g.name_th,
      missingConditionTh: g.missing_condition_th,
      appliesTo: g.applies_to,
      lookbackMonths: n(g.lookback_months),
      ageMin: n(g.age_min),
    })),
    bands: bandRows.map((b) => ({
      bandCode: b.band_code, nameTh: b.name_th, severityRank: b.severity_rank,
      sysFrom: n(b.sys_from), sysTo: n(b.sys_to), diaFrom: n(b.dia_from), diaTo: n(b.dia_to),
      hba1cFrom: n(b.hba1c_from), hba1cTo: n(b.hba1c_to), fbsFrom: n(b.fbs_from), fbsTo: n(b.fbs_to),
    })),
    complications: [...complications.values()],
    thresholds,
    overallLevels: levelRows.map((l) => ({ riskLevel: l.risk_level, proposedActionTh: l.proposed_action_th })),
  };
}
