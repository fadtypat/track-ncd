import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import * as mysql from "mysql2/promise";

/**
 * โหลดเกณฑ์วิเคราะห์ความเสี่ยงโรคแทรกซ้อน NCDs ฉบับร่างลงฐานข้อมูล trackncd
 * (backend/sql/ncd-risk-criteria-schema.sql สร้างตาราง, ncd-risk-criteria-seed.sql ใส่ข้อมูล)
 *
 * - สร้างตารางถ้ายังไม่มี
 * - ถ้าชุดเกณฑ์ draft-2026-12-09 มีอยู่แล้วและสถานะเป็น certified จะ "ไม่เขียนทับ" (ออกด้วย error)
 *   เพราะแปลว่าทีมแพทย์รับรองไปแล้ว; ถ้ายังเป็น draft จะลบและโหลดชุดนี้ใหม่ทั้งชุด
 */
// รหัสชุดเริ่มต้นในไฟล์ seed; ส่งรหัสใหม่เป็นอาร์กิวเมนต์ได้ (npm run ... -- draft-2026-12-14) เพื่อโหลดเป็นชุดใหม่
// โดยไม่แตะชุดเดิมที่ certified แล้ว (ชุดที่ certified ห้ามแก้ — เปลี่ยนค่า = ชุดใหม่ที่ต้องรับรองใหม่)
const SEED_CODE = "draft-2026-12-09";
const SET_CODE = process.argv[2] && /^[A-Za-z0-9._-]+$/.test(process.argv[2]) ? process.argv[2] : SEED_CODE;
const SQL_DIR = path.resolve(__dirname, "../sql");

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.MYSQL_HOST ?? "localhost",
    port: Number(process.env.MYSQL_PORT ?? 3306),
    user: process.env.MYSQL_USER ?? "root",
    password: process.env.MYSQL_PASSWORD ?? "",
    database: process.env.MYSQL_DATABASE ?? "trackncd",
    charset: "utf8mb4",
    multipleStatements: true,
  });
  try {
    await conn.query(fs.readFileSync(path.join(SQL_DIR, "ncd-risk-criteria-schema.sql"), "utf8"));

    const [existing] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT status FROM ncd_criteria_sets WHERE code = ?",
      [SET_CODE]
    );
    if (existing[0] && existing[0].status !== "draft") {
      throw new Error(`ชุดเกณฑ์ ${SET_CODE} มีสถานะ ${existing[0].status} แล้ว — ไม่เขียนทับ`);
    }

    await conn.query("START TRANSACTION");
    try {
      await conn.query(fs.readFileSync(path.join(SQL_DIR, "ncd-risk-criteria-seed.sql"), "utf8").split(`'${SEED_CODE}'`).join(`'${SET_CODE}'`));
      await conn.query("COMMIT");
    } catch (error) {
      await conn.query("ROLLBACK");
      throw error;
    }

    const tables = [
      "ncd_criteria_sets",
      "ncd_traffic_light_bands",
      "ncd_control_targets",
      "ncd_organ_risk_rules",
      "ncd_organ_risk_conditions",
      "ncd_complication_definitions",
      "ncd_complication_icd10_codes",
      "ncd_care_gaps",
      "ncd_care_gap_params",
      "ncd_overall_risk_levels",
      "ncd_overall_risk_conditions",
      "ncd_data_windows",
      "ncd_criteria_notes",
      "ncd_decision_items",
    ];
    for (const table of tables) {
      const [rows] = await conn.query<mysql.RowDataPacket[]>(`SELECT COUNT(*) AS n FROM ${table}`);
      console.log(`${table.padEnd(32)} ${rows[0].n}`);
    }
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error("โหลดเกณฑ์ล้มเหลว:", error instanceof Error ? error.message : error);
  process.exit(1);
});
