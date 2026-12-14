import "dotenv/config";
import { ensureInitialAdmin } from "../src/services/initialAdmin.service";
import { mysqlPool } from "../src/config/mysql";

/** สร้าง admin คนแรกจาก ADMIN_EMAIL / ADMIN_PASSWORD (ข้ามถ้ามี admin อยู่แล้วหรือไม่ได้ตั้งค่า) — ดู initialAdmin.service.ts */
async function main() {
  const result = await ensureInitialAdmin(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  const messages = {
    created: `สร้างผู้ดูแลระบบ ${process.env.ADMIN_EMAIL} แล้ว`,
    skipped_admin_exists: "ข้าม: มีผู้ดูแลระบบอยู่แล้ว",
    skipped_no_config: "ข้าม: ไม่ได้ตั้ง ADMIN_EMAIL / ADMIN_PASSWORD",
  };
  console.log(messages[result]);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => mysqlPool.end());
