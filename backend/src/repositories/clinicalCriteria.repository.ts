import { randomUUID } from "crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ตาราง clinical_criteria ใน MySQL ฐานข้อมูล trackncd (db-spec.md § 2.5)
 *
 * รูปแบบเวลาใน API คงเดิมเหมือนตอนอยู่ Firestore ({ _seconds, _nanoseconds }) เพื่อไม่ต้องแก้ frontend
 * ส่วนใน MySQL เก็บเป็น DATETIME(3) เวลา UTC (pool ตั้ง timezone "Z" ไว้ใน config/mysql.ts)
 */
export interface CriteriaTimestamp {
  _seconds: number;
  _nanoseconds: number;
}

export function nowTimestamp(): CriteriaTimestamp {
  const ms = Date.now();
  return { _seconds: Math.floor(ms / 1000), _nanoseconds: (ms % 1000) * 1_000_000 };
}

export interface ClinicalCriteria {
  ncdGroupId: string;
  labParameter: string;
  comparisonOperator: "gt" | "lt" | "gte" | "lte";
  thresholdValue: number;
  unit: string;
  relatedComplicationName: string;
  certificationStatus: "pending" | "certified";
  certifiedByUserId: string | null;
  certifiedAt: CriteriaTimestamp | null;
  lastUpdatedAt: CriteriaTimestamp;
}

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS clinical_criteria (
    id                         VARCHAR(36)  NOT NULL PRIMARY KEY,
    ncd_group_id               VARCHAR(50)  NOT NULL,
    lab_parameter              VARCHAR(250) NOT NULL,
    comparison_operator        ENUM('gt','lt','gte','lte') NOT NULL,
    threshold_value            DOUBLE       NOT NULL,
    unit                       VARCHAR(50)  NOT NULL,
    related_complication_name  VARCHAR(250) NOT NULL,
    certification_status       ENUM('pending','certified') NOT NULL DEFAULT 'pending',
    certified_by_user_id       VARCHAR(128) NULL,
    certified_at               DATETIME(3)  NULL,
    last_updated_at            DATETIME(3)  NOT NULL,
    KEY idx_clinical_criteria_group (ncd_group_id),
    KEY idx_clinical_criteria_status (certification_status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
`;

let tableReady: Promise<unknown> | null = null;
/** สร้างตารางถ้ายังไม่มี (รันครั้งเดียวต่อ process) */
export function ensureClinicalCriteriaTable(): Promise<unknown> {
  if (!tableReady) {
    tableReady = mysqlPool.query(CREATE_TABLE_SQL).catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  return tableReady;
}

type CriteriaWithId = ClinicalCriteria & { id: string };

function toDate(ts: CriteriaTimestamp): Date {
  return new Date(ts._seconds * 1000 + Math.floor(ts._nanoseconds / 1_000_000));
}

function toTimestamp(value: unknown): CriteriaTimestamp | null {
  if (typeof value !== "string" || value.length === 0) return null;
  const ms = new Date(value.replace(" ", "T") + "Z").getTime();
  if (Number.isNaN(ms)) return null;
  return { _seconds: Math.floor(ms / 1000), _nanoseconds: (ms % 1000) * 1_000_000 };
}

function fromRow(r: RowDataPacket): CriteriaWithId {
  return {
    id: r.id,
    ncdGroupId: r.ncd_group_id,
    labParameter: r.lab_parameter,
    comparisonOperator: r.comparison_operator,
    thresholdValue: Number(r.threshold_value),
    unit: r.unit,
    relatedComplicationName: r.related_complication_name,
    certificationStatus: r.certification_status,
    certifiedByUserId: r.certified_by_user_id ?? null,
    certifiedAt: toTimestamp(r.certified_at),
    lastUpdatedAt: toTimestamp(r.last_updated_at) ?? nowTimestamp(),
  };
}

export async function listCriteria(): Promise<CriteriaWithId[]> {
  await ensureClinicalCriteriaTable();
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT * FROM clinical_criteria ORDER BY last_updated_at DESC, id"
  );
  return rows.map(fromRow);
}

export async function listCertifiedCriteria(): Promise<CriteriaWithId[]> {
  await ensureClinicalCriteriaTable();
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT * FROM clinical_criteria WHERE certification_status = 'certified'"
  );
  return rows.map(fromRow);
}

/** @param id ระบุเมื่อต้องการคงรหัสเดิม (เช่นตอนย้ายข้อมูลจาก Firestore); ไม่ระบุ = สร้าง UUID ใหม่ */
export async function createCriteria(data: ClinicalCriteria, id: string = randomUUID()): Promise<string> {
  await ensureClinicalCriteriaTable();
  await mysqlPool.query(
    `INSERT INTO clinical_criteria
       (id, ncd_group_id, lab_parameter, comparison_operator, threshold_value, unit,
        related_complication_name, certification_status, certified_by_user_id, certified_at, last_updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      data.ncdGroupId,
      data.labParameter,
      data.comparisonOperator,
      data.thresholdValue,
      data.unit,
      data.relatedComplicationName,
      data.certificationStatus,
      data.certifiedByUserId,
      data.certifiedAt ? toDate(data.certifiedAt) : null,
      toDate(data.lastUpdatedAt),
    ]
  );
  return id;
}

export async function getCriteriaById(id: string): Promise<CriteriaWithId | null> {
  await ensureClinicalCriteriaTable();
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT * FROM clinical_criteria WHERE id = ? LIMIT 1",
    [id]
  );
  return rows[0] ? fromRow(rows[0]) : null;
}

const COLUMN_BY_FIELD: Record<keyof ClinicalCriteria, string> = {
  ncdGroupId: "ncd_group_id",
  labParameter: "lab_parameter",
  comparisonOperator: "comparison_operator",
  thresholdValue: "threshold_value",
  unit: "unit",
  relatedComplicationName: "related_complication_name",
  certificationStatus: "certification_status",
  certifiedByUserId: "certified_by_user_id",
  certifiedAt: "certified_at",
  lastUpdatedAt: "last_updated_at",
};

export async function updateCriteria(id: string, data: Partial<ClinicalCriteria>): Promise<void> {
  await ensureClinicalCriteriaTable();
  const assignments: string[] = [];
  const values: unknown[] = [];
  (Object.keys(data) as Array<keyof ClinicalCriteria>).forEach((field) => {
    const value = data[field];
    if (value === undefined) return;
    assignments.push(`${COLUMN_BY_FIELD[field]} = ?`);
    values.push(
      field === "certifiedAt" || field === "lastUpdatedAt"
        ? value
          ? toDate(value as CriteriaTimestamp)
          : null
        : value
    );
  });
  if (assignments.length === 0) return;
  await mysqlPool.query<ResultSetHeader>(
    `UPDATE clinical_criteria SET ${assignments.join(", ")} WHERE id = ?`,
    [...values, id]
  );
}
