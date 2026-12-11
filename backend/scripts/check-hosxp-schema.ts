import "dotenv/config";
import { hosxpPool, hosxpIsSeparate, mysqlPool } from "../src/config/mysql";

/**
 * ตรวจ (อ่านอย่างเดียว) ว่าฐาน HOSXP ที่ตั้งไว้ใน backend/.env มีตารางและคอลัมน์ที่โค้ดใช้ครบหรือไม่
 *
 * ใช้การเชื่อมต่อ `hosxpPool` (HOSXP_MYSQL_* ถ้าตั้งไว้ ไม่เช่นนั้น MYSQL_*) และสั่งเฉพาะ SELECT/SHOW
 * ไปที่ information_schema — ไม่เขียน ไม่แก้ ไม่สร้างอะไร และไม่พิมพ์ค่าข้อมูลหรือรหัสผ่านออกมา
 *
 * รัน:  npm run check:hosxp-schema
 * exit code: 0 = ตารางจำเป็นครบ, 1 = ขาดตาราง/คอลัมน์จำเป็น, 2 = เชื่อมต่อไม่ได้
 *
 * รายการด้านล่างต้องตรงกับ SQL ใน repositories/{hosxpUsers,hosxpPatients,dashboardActivity,
 * dashboardAppointments}.repository.ts — ถ้าเพิ่ม/แก้ query ที่ใช้ตาราง HOSXP ให้มาอัปเดตที่นี่ด้วย
 */

type Req = { table: string; columns: string[]; note?: string };

/** ตารางที่ระบบขาดไม่ได้ — ขาดแล้วฟีเจอร์ที่ระบุจะพัง */
const REQUIRED: Req[] = [
  { table: "opduser", columns: ["loginname", "passweb", "name", "entryposition", "groupname", "account_disable"], note: "login HOSXP (OP-03)" },
  { table: "patient", columns: ["hn", "pname", "fname", "lname", "birthday", "sex", "drugallergy"], note: "รายชื่อ/รายละเอียดผู้ป่วย" },
  { table: "opdscreen", columns: ["vn", "hn", "vstdate", "bps", "bpd", "bw", "bmi", "waist", "pulse", "rr"], note: "visit/สัญญาณชีพ" },
  { table: "vn_stat", columns: ["vn", "hn", "vstdate", "pdx", "dx0", "dx1", "dx2", "dx3", "dx4", "dx5"], note: "วินิจฉัยและจำนวน visit" },
  { table: "lab_head", columns: ["vn", "hn", "lab_order_number", "order_date"], note: "ผลแล็บ" },
  { table: "lab_order", columns: ["lab_order_number", "lab_items_code", "lab_items_name_ref", "lab_items_normal_value_ref", "lab_order_result"], note: "ผลแล็บ" },
  { table: "lab_items", columns: ["lab_items_code", "lab_items_unit"], note: "หน่วยของผลแล็บ" },
  { table: "opitemrece", columns: ["vn", "icode", "qty"], note: "ยาที่สั่งต่อ visit" },
  { table: "drugitems", columns: ["icode", "name", "strength", "units"], note: "ชื่อยา" },
  { table: "oapp", columns: ["oapp_id", "hn", "vstdate", "nextdate"], note: "นัดหมาย/Dashboard" },
  { table: "clinic", columns: ["clinic", "name"], note: "คลินิก/Dashboard" },
  { table: "clinic_member", columns: ["hn", "clinic", "clinic_member_status_id"], note: "สมาชิกคลินิก" },
  { table: "clinic_member_status", columns: ["clinic_member_status_id", "name"], note: "สถานะสมาชิกคลินิก" },
  { table: "screen_staff_visit", columns: ["staff", "depcode", "vstdate"], note: "กิจกรรมเจ้าหน้าที่ Dashboard" },
  { table: "lab_checkup_form", columns: ["vn", "order_date", "form_name"], note: "ตรวจสุขภาพประจำปี Dashboard" },
];

/** ตารางผลคัดกรองตา/เท้า — โค้ดทนได้ถ้าไม่มี (คืนรายการว่าง) จึงรายงานเป็นคำเตือน ไม่ใช่ error */
const SCREENING_LOOKUPS = [
  "dmht_eye_screen_type", "dmht_eye_screen_result", "dmht_eye_screen_macular", "dmht_eye_screen_cataract",
  "dmht_eye_screen_laser", "dmht_eye_screen_surgery", "dmht_eye_screen_blindness",
  "dmht_foot_screen_result", "dmht_foot_screen_ulcer", "dmht_foot_screen_history_ulcer",
  "dmht_foot_screen_amputation", "dmht_foot_screen_sensory", "dmht_foot_screen_dorsalis_pedis",
];
const OPTIONAL: Req[] = [
  { table: "clinicmember_cormobidity_screen", columns: ["clinicmember_cormobidity_screen_id", "hn", "vn", "screen_date"], note: "ผลคัดกรองตา/เท้า" },
  {
    table: "clinicmember_cormobidity_eye_screen",
    columns: ["clinicmember_cormobidity_screen_id", "dmht_eye_screen_type_id", "dmht_eye_screen_result_left_id", "dmht_eye_screen_result_right_id"],
    note: "ผลคัดกรองตา",
  },
  { table: "clinicmember_cormobidity_foot_screen", columns: ["clinicmember_cormobidity_screen_id"], note: "ผลคัดกรองเท้า" },
  ...SCREENING_LOOKUPS.map((t) => ({ table: t, columns: [`${t}_id`, `${t}_name`], note: "ตาราง lookup ของผลคัดกรอง" })),
];

async function main() {
  console.log(
    hosxpIsSeparate
      ? "ฐานที่ตรวจ: HOSXP_MYSQL_* (แยกจากฐานของระบบ)"
      : "ฐานที่ตรวจ: MYSQL_* (ยังไม่ได้ตั้ง HOSXP_MYSQL_HOST — ฐานเดียวกับฐานของระบบ)"
  );

  let dbName: string;
  try {
    const [[row]] = (await hosxpPool.query("SELECT DATABASE() AS db, VERSION() AS v")) as any;
    dbName = String(row.db);
    console.log(`เชื่อมต่อสำเร็จ: ฐาน "${dbName}" (เวอร์ชันเซิร์ฟเวอร์ ${row.v})\n`);
  } catch (e) {
    console.error("เชื่อมต่อฐาน HOSXP ไม่ได้:", e instanceof Error ? e.message : String(e));
    process.exitCode = 2;
    return;
  }

  const [cols] = (await hosxpPool.query(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?",
    [dbName]
  )) as any;
  const schema = new Map<string, Set<string>>();
  for (const r of cols as Array<{ t: string; c: string }>) {
    const key = r.t.toLowerCase();
    if (!schema.has(key)) schema.set(key, new Set());
    schema.get(key)!.add(r.c.toLowerCase());
  }

  const check = (reqs: Req[]) =>
    reqs.map((r) => {
      const have = schema.get(r.table.toLowerCase());
      return { ...r, tableMissing: !have, missingCols: have ? r.columns.filter((c) => !have.has(c.toLowerCase())) : [] };
    });

  let failures = 0;
  console.log("== ตารางที่จำเป็น ==");
  for (const r of check(REQUIRED)) {
    const ok = !r.tableMissing && r.missingCols.length === 0;
    if (!ok) failures++;
    console.log(
      `${ok ? "OK     " : "ขาด    "} ${r.table}` +
        (r.tableMissing ? "  — ไม่มีตาราง" : r.missingCols.length ? `  — ขาดคอลัมน์: ${r.missingCols.join(", ")}` : "") +
        (ok ? "" : `  [${r.note}]`)
    );
  }

  console.log("\n== ตารางที่ไม่บังคับ (ไม่มีก็ทำงานได้ แต่ส่วนผลคัดกรองตา/เท้าจะว่าง) ==");
  let optionalGaps = 0;
  for (const r of check(OPTIONAL)) {
    const ok = !r.tableMissing && r.missingCols.length === 0;
    if (!ok) optionalGaps++;
    if (!ok) {
      console.log(`ขาด    ${r.table}` + (r.tableMissing ? "  — ไม่มีตาราง" : `  — ขาดคอลัมน์: ${r.missingCols.join(", ")}`));
    }
  }
  if (optionalGaps === 0) console.log("ครบทุกตาราง");

  // รูปแบบรหัสผ่านของ opduser.passweb — นับจำนวนเท่านั้น ไม่อ่าน/พิมพ์ค่าจริง
  console.log("\n== รูปแบบ opduser.passweb (โค้ดสมมติว่าเป็น MD5 hex 32 ตัวอักษร) ==");
  if (schema.get("opduser")?.has("passweb")) {
    const [[p]] = (await hosxpPool.query(
      "SELECT COUNT(*) AS total, SUM(passweb REGEXP '^[0-9a-fA-F]{32}$') AS md5_like, SUM(passweb IS NULL OR passweb = '') AS empty FROM opduser"
    )) as any;
    const total = Number(p.total), md5 = Number(p.md5_like ?? 0), empty = Number(p.empty ?? 0);
    console.log(`ผู้ใช้ทั้งหมด ${total} · เป็นรูป MD5 hex ${md5} · ว่าง ${empty} · รูปแบบอื่น ${total - md5 - empty}`);
    if (total > 0 && md5 < total - empty) {
      console.log("คำเตือน: มีรหัสผ่านที่ไม่ใช่รูป MD5 hex — ผู้ใช้เหล่านั้นจะ login ด้วยโค้ดปัจจุบันไม่ได้");
    }
  } else {
    console.log("ข้าม (ไม่มีคอลัมน์ passweb)");
  }

  // สิทธิ์ของ user ที่เชื่อมต่อ — ฐาน HOSXP ควรอ่านอย่างเดียว
  console.log("\n== สิทธิ์ของ user ที่เชื่อมต่อ ==");
  try {
    const [grants] = (await hosxpPool.query("SHOW GRANTS")) as any;
    const lines = (grants as Array<Record<string, string>>).map((g) => String(Object.values(g)[0]));
    const writeRe = /\b(ALL PRIVILEGES|INSERT|UPDATE|DELETE|CREATE|DROP|ALTER)\b/i;
    const risky = lines.filter((l) => writeRe.test(l.replace(/\s+TO\s+.*$/i, "")));
    if (risky.length) {
      console.log("คำเตือน: user นี้มีสิทธิ์เขียน/แก้โครงสร้าง ควรใช้ user ที่มี SELECT อย่างเดียวกับฐาน HOSXP:");
      risky.forEach((l) => console.log("  - " + l.replace(/IDENTIFIED BY.*$/i, "…")));
    } else {
      console.log("ไม่พบสิทธิ์เขียน (อ่านอย่างเดียว)");
    }
  } catch (e) {
    console.log("อ่านสิทธิ์ไม่ได้:", e instanceof Error ? e.message : String(e));
  }

  console.log(
    `\nสรุป: ตารางจำเป็น ${failures === 0 ? "ครบ" : `ขาด/ไม่ครบ ${failures} ตาราง`}` +
      (optionalGaps ? ` · ตารางไม่บังคับขาด ${optionalGaps}` : "")
  );
  if (failures > 0) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 2;
  })
  .finally(async () => {
    await hosxpPool.end().catch(() => undefined);
    if (hosxpIsSeparate) await mysqlPool.end().catch(() => undefined);
  });
