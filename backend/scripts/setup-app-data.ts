import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import * as mysql from "mysql2/promise";

/**
 * สร้างตารางข้อมูลของระบบใน MySQL trackncd (backend/sql/app-data-schema.sql): ncd_groups, audit_log_entries,
 * login_sessions, hosxp_login_attempts, users, refresh_tokens, oauth_states, app_settings — รันซ้ำได้ปลอดภัย (CREATE TABLE IF NOT EXISTS) ไม่แตะข้อมูลเดิม
 */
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
    await conn.query(fs.readFileSync(path.resolve(__dirname, "../sql/app-data-schema.sql"), "utf8"));
    console.log("สร้างตารางข้อมูลของระบบเรียบร้อย: ncd_groups, audit_log_entries, login_sessions, hosxp_login_attempts, users, refresh_tokens, oauth_states, app_settings");
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error("สร้างตารางล้มเหลว:", error);
  process.exit(1);
});
