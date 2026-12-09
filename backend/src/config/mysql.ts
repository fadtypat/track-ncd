import "dotenv/config";
import * as mysql from "mysql2/promise";

/**
 * Connection pool ไปยัง MySQL/MariaDB ในเครื่อง (ฐานข้อมูล trackncd) — ใช้เก็บข้อมูลผู้ป่วย HOSXP
 * (patient/opdscreen/vn_stat/lab_*) และ ClinicalCriteria; บัญชีผู้ใช้/สิทธิ์/audit log ยังอยู่ที่
 * Firestore/Firebase Auth ตามเดิม
 *
 * ค่าอ่านจาก backend/.env: MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE
 * (ค่าเริ่มต้น localhost:3306, root, ไม่มีรหัสผ่าน, trackncd)
 *
 * - charset utf8mb4: คอลัมน์ในฐานข้อมูลเป็น tis620 แต่ MySQL แปลงเป็น utf8mb4 ให้ตอนส่งออก
 * - timezone "Z": DATETIME เก็บ/อ่านเป็นเวลา UTC
 * - dateStrings: คืนค่า DATE เป็นสตริง "YYYY-MM-DD" ตรงกับรูปแบบเดิมที่ API ส่งออก
 */
export const mysqlPool = mysql.createPool({
  host: process.env.MYSQL_HOST ?? "localhost",
  port: Number(process.env.MYSQL_PORT ?? 3306),
  user: process.env.MYSQL_USER ?? "root",
  password: process.env.MYSQL_PASSWORD ?? "",
  database: process.env.MYSQL_DATABASE ?? "trackncd",
  charset: "utf8mb4",
  dateStrings: true,
  timezone: "Z",
  connectionLimit: 10,
});
