import "dotenv/config";
import * as mysql from "mysql2/promise";

/**
 * Connection pool ไปยัง MySQL/MariaDB — แยกเป็น 2 pool ตามหน้าที่:
 *
 * 1) `mysqlPool` — ฐานข้อมูลของระบบเอง (ค่าเริ่มต้น localhost, ฐาน trackncd): เก็บตารางที่ระบบนี้เป็นเจ้าของและ
 *    เขียนได้ คือ ClinicalCriteria (`clinical_criteria`) และชุดเกณฑ์ความเสี่ยง `ncd_*`
 *    ค่าอ่านจาก MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE
 * 2) `hosxpPool` — ฐานข้อมูล HOSXP (ตาราง patient, opdscreen, vn_stat, lab, oapp, clinic, opduser ฯลฯ): ระบบนี้ **อ่านอย่างเดียว**
 *    ค่าอ่านจาก HOSXP_MYSQL_HOST, HOSXP_MYSQL_PORT, HOSXP_MYSQL_USER, HOSXP_MYSQL_PASSWORD, HOSXP_MYSQL_DATABASE
 *    ถ้าไม่ได้ตั้ง HOSXP_MYSQL_HOST จะใช้ pool เดียวกับ `mysqlPool` (ฐานเดียวเหมือนเดิม) — ตั้งเมื่อต้องการชี้ไปฐาน
 *    HOSXP จริง/ฐานสำรอง โดยให้ user ของ pool นี้มีสิทธิ์ SELECT อย่างเดียว
 *
 * บัญชีผู้ใช้/สิทธิ์/audit log ยังอยู่ที่ Firestore/Firebase Auth ตามเดิม
 *
 * - charset utf8mb4: คอลัมน์ในฐานข้อมูลเป็น tis620 แต่ MySQL แปลงเป็น utf8mb4 ให้ตอนส่งออก
 * - timezone "Z": DATETIME เก็บ/อ่านเป็นเวลา UTC
 * - dateStrings: คืนค่า DATE เป็นสตริง "YYYY-MM-DD" ตรงกับรูปแบบเดิมที่ API ส่งออก
 */
const commonOptions = {
  charset: "utf8mb4",
  dateStrings: true,
  timezone: "Z",
  connectionLimit: 10,
} as const;

export const mysqlPool = mysql.createPool({
  host: process.env.MYSQL_HOST ?? "localhost",
  port: Number(process.env.MYSQL_PORT ?? 3306),
  user: process.env.MYSQL_USER ?? "root",
  password: process.env.MYSQL_PASSWORD ?? "",
  database: process.env.MYSQL_DATABASE ?? "trackncd",
  ...commonOptions,
});

/** ฐาน HOSXP (อ่านอย่างเดียว) — แยกจาก mysqlPool เฉพาะเมื่อตั้ง HOSXP_MYSQL_HOST ไม่เช่นนั้นเป็น pool เดียวกัน */
export const hosxpPool: mysql.Pool = process.env.HOSXP_MYSQL_HOST
  ? mysql.createPool({
      host: process.env.HOSXP_MYSQL_HOST,
      port: Number(process.env.HOSXP_MYSQL_PORT ?? 3306),
      user: process.env.HOSXP_MYSQL_USER ?? "root",
      password: process.env.HOSXP_MYSQL_PASSWORD ?? "",
      database: process.env.HOSXP_MYSQL_DATABASE ?? "hosxp",
      ...commonOptions,
    })
  : mysqlPool;

/** true เมื่อ HOSXP ถูกตั้งเป็นฐานแยกจากฐานของระบบ (ใช้แสดงในรายงานสุขภาพระบบ) */
export const hosxpIsSeparate = hosxpPool !== mysqlPool;
