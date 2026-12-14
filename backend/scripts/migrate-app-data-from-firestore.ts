import "dotenv/config";
import { db } from "./legacy-firebase";
import { mysqlPool } from "../src/config/mysql";

/**
 * คัดลอกข้อมูลเดิมจาก Firestore ไป MySQL trackncd (ครั้งเดียวหลังรัน `npm run setup:app-data`):
 * - auditLogEntries  -> audit_log_entries  (ต้องเก็บไว้ครบ — NFR-05)
 * - users/{id}/loginSessions -> login_sessions
 * - ncdGroups -> ncd_groups
 * - users -> users (ไม่ย้ายรหัสผ่าน — บัญชี email/password ต้องตั้งรหัสใหม่ด้วย `npm run set-user-password`)
 * - settings/app -> app_settings (ค่าลับยังเข้ารหัสด้วย APP_KEY เดิม ต้องใช้ APP_KEY/ไฟล์ storage/app.key เดิม)
 * ไม่คัดลอก hosxpLoginAttempts (ตัวนับชั่วคราวของการล็อก) และไม่ลบข้อมูลใน Firestore
 * ใช้ `--apply` เพื่อเขียนจริง ไม่ใส่ = แค่นับจำนวน (dry run) ; ถ้าตารางปลายทางมีข้อมูลอยู่แล้วจะไม่เขียนซ้ำ
 */
const APPLY = process.argv.includes("--apply");

const toDate = (v: unknown): Date => (v && typeof (v as { toDate?: unknown }).toDate === "function" ? (v as { toDate: () => Date }).toDate() : new Date());

async function tableCount(table: string): Promise<number> {
  const [rows] = await mysqlPool.query<any[]>(`SELECT COUNT(*) AS n FROM ${table}`);
  return Number(rows[0].n);
}

async function main() {
  const audit = await db.collection("auditLogEntries").get();
  const groups = await db.collection("ncdGroups").get();
  const users = await db.collection("users").get();
  const sessions = (await Promise.all(users.docs.map((u) => u.ref.collection("loginSessions").get()))).flatMap((s, i) =>
    s.docs.map((d) => ({ userId: users.docs[i].id, data: d.data() }))
  );
  const settingsDoc = await db.collection("settings").doc("app").get();
  console.log(`Firestore: auditLogEntries=${audit.size}, loginSessions=${sessions.length}, ncdGroups=${groups.size}, users=${users.size}, settings=${settingsDoc.exists ? 1 : 0}`);
  if (!APPLY) {
    console.log("dry run — ใส่ --apply เพื่อคัดลอกจริง");
    return;
  }
  if ((await tableCount("audit_log_entries")) > 0 || (await tableCount("login_sessions")) > 0 || (await tableCount("users")) > 0) {
    throw new Error("ตาราง audit_log_entries/login_sessions/users มีข้อมูลอยู่แล้ว — ไม่คัดลอกซ้ำเพื่อกันรายการซ้ำ");
  }
  for (const d of audit.docs) {
    const a = d.data();
    await mysqlPool.query(
      `INSERT INTO audit_log_entries (patient_hn, scope, accessed_by_user_id, accessed_at, result, reason) VALUES (?, ?, ?, ?, ?, ?)`,
      [a.patientHN ?? null, a.scope ?? "patient", a.accessedByUserId, toDate(a.accessedAt), a.result, a.reason ?? null]
    );
  }
  for (const s of sessions) {
    await mysqlPool.query(
      `INSERT INTO login_sessions (user_id, login_method, logged_in_at, status) VALUES (?, ?, ?, ?)`,
      [s.userId, s.data.loginMethod, toDate(s.data.loggedInAt), s.data.status ?? "active"]
    );
  }
  for (const g of groups.docs) {
    await mysqlPool.query(
      `INSERT INTO ncd_groups (id, name, icd10_range) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), icd10_range = VALUES(icd10_range)`,
      [g.id, g.data().name, g.data().icd10Range]
    );
  }
  for (const u of users.docs) {
    const d = u.data();
    await mysqlPool.query(
      `INSERT INTO users (id, full_name, clinical_role, provider_id, hosxp_username, account_status, user_role, email,
         approval_status, rejection_reason, reviewed_by_user_id, reviewed_at, failed_login_attempts, locked_until)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        u.id, d.fullName ?? "", d.clinicalRole ?? "ยังไม่ระบุ", d.providerId ?? null, d.hosxpUsername ?? null,
        d.accountStatus ?? "active", d.userRole ?? "clinician", d.email ? String(d.email).toLowerCase() : null,
        d.approvalStatus ?? null, d.rejectionReason ?? null, d.reviewedByUserId ?? null,
        d.reviewedAt ? toDate(d.reviewedAt) : null, d.failedLoginAttempts ?? null, d.lockedUntil ? toDate(d.lockedUntil) : null,
      ]
    );
  }
  if (settingsDoc.exists) {
    for (const [key, value] of Object.entries(settingsDoc.data() ?? {})) {
      if (typeof value !== "string" || !value) continue;
      await mysqlPool.query(
        "INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [key, value]
      );
    }
  }
  console.log("คัดลอกเรียบร้อย (Firestore ยังไม่ถูกลบ ตรวจจำนวนใน MySQL แล้วค่อยล้างเอง)");
}

main()
  .catch((error) => {
    console.error("migrate ล้มเหลว:", error);
    process.exitCode = 1;
  })
  .finally(() => mysqlPool.end());
