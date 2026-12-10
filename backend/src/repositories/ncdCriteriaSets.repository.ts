import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

export interface NcdCriteriaSetSummary {
  id: number;
  code: string;
  name: string;
  status: "draft" | "certified";
  sourceUrl: string | null;
  sourceNote: string | null;
  createdAt: string | null;
  certifiedByUserId: string | null;
  certifiedAt: string | null;
  counts: {
    trafficLightBands: number;
    complications: number;
    organRiskRules: number;
    overallRiskLevels: number;
    controlTargets: number;
    careGaps: number;
  };
  notes: { topic: string; noteTh: string }[];
}

const COUNT_TABLES: [keyof NcdCriteriaSetSummary["counts"], string][] = [
  ["trafficLightBands", "ncd_traffic_light_bands"],
  ["complications", "ncd_complication_definitions"],
  ["organRiskRules", "ncd_organ_risk_rules"],
  ["overallRiskLevels", "ncd_overall_risk_levels"],
  ["controlTargets", "ncd_control_targets"],
  ["careGaps", "ncd_care_gaps"],
];

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** ชุดเกณฑ์ ncd_* ทั้งหมด (ใหม่สุดก่อน) พร้อมจำนวนรายการเกณฑ์และหมายเหตุของแต่ละชุด */
export async function listNcdCriteriaSets(): Promise<NcdCriteriaSetSummary[]> {
  const [sets] = await mysqlPool.query<RowDataPacket[]>("SELECT * FROM ncd_criteria_sets ORDER BY id DESC");
  const [notes] = await mysqlPool.query<RowDataPacket[]>("SELECT set_id, topic, note_th FROM ncd_criteria_notes ORDER BY id");

  const result: NcdCriteriaSetSummary[] = [];
  for (const s of sets) {
    const counts = {} as NcdCriteriaSetSummary["counts"];
    for (const [key, table] of COUNT_TABLES) {
      const [[row]] = await mysqlPool.query<RowDataPacket[]>(`SELECT COUNT(*) AS n FROM \`${table}\` WHERE set_id = ?`, [s.id]);
      counts[key] = Number(row.n);
    }
    result.push({
      id: s.id,
      code: s.code,
      name: s.name,
      status: s.status,
      sourceUrl: str(s.source_url),
      sourceNote: str(s.source_note),
      createdAt: str(s.created_at),
      certifiedByUserId: str(s.certified_by),
      certifiedAt: str(s.certified_at),
      counts,
      notes: notes.filter((n) => n.set_id === s.id).map((n) => ({ topic: n.topic, noteTh: n.note_th })),
    });
  }
  return result;
}

export type CertifyOutcome = "certified" | "not_found" | "already_certified";

/** รับรองชุดเกณฑ์ที่เป็น draft — บันทึกผู้รับรองและเวลา (UPDATE มีเงื่อนไข status='draft' กันรับรองซ้ำ/แข่งกัน) */
export async function certifyNcdCriteriaSet(id: number, certifiedByUserId: string): Promise<CertifyOutcome> {
  const [res] = await mysqlPool.query<import("mysql2").ResultSetHeader>(
    "UPDATE ncd_criteria_sets SET status = 'certified', certified_by = ?, certified_at = NOW() WHERE id = ? AND status = 'draft'",
    [certifiedByUserId, id]
  );
  if (res.affectedRows === 1) return "certified";
  const [rows] = await mysqlPool.query<RowDataPacket[]>("SELECT status FROM ncd_criteria_sets WHERE id = ?", [id]);
  return rows.length === 0 ? "not_found" : "already_certified";
}
