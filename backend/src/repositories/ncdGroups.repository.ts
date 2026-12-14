import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ตาราง ncd_groups ใน MySQL trackncd (backend/sql/app-data-schema.sql, db-spec.md § 2.4) — lookup คงที่ 6 กลุ่มโรค NCDs
 * ย้ายจาก Firestore collection ncdGroups มา MySQL เมื่อ 2026-12-14
 */
export interface NcdGroup {
  name: string;
  icd10Range: string;
}

export async function upsertNcdGroup(id: string, data: NcdGroup): Promise<void> {
  await mysqlPool.query(
    `INSERT INTO ncd_groups (id, name, icd10_range) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE name = VALUES(name), icd10_range = VALUES(icd10_range)`,
    [id, data.name, data.icd10Range]
  );
}

export async function listNcdGroups(): Promise<Array<NcdGroup & { id: string }>> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT id, name, icd10_range FROM ncd_groups ORDER BY id"
  );
  return rows.map((r) => ({ id: r.id, name: r.name, icd10Range: r.icd10_range }));
}

export async function countNcdGroups(): Promise<number> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM ncd_groups");
  return Number(rows[0].n);
}
