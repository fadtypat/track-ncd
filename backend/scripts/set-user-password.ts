import "dotenv/config";
import { findUserByEmail, setPasswordHash } from "../src/repositories/users.repository";
import { hashPassword } from "../src/services/password.service";
import { mysqlPool } from "../src/config/mysql";

/**
 * ตั้ง/รีเซ็ตรหัสผ่านของบัญชี email/password ด้วยมือ (ผู้ดูแลระบบเครื่องเซิร์ฟเวอร์) — ใช้หลังย้ายข้อมูลจาก Firestore
 * (ไม่ได้ย้ายรหัสผ่านมาด้วย) หรือเมื่อผู้ใช้ลืมรหัสผ่าน (ระบบยังไม่มีหน้ารีเซ็ตรหัสผ่านด้วยตนเอง)
 * ใช้: npm run set-user-password -- <email> <รหัสผ่านใหม่>   (ตัวอักษร+ตัวเลข ≥ 8 ตัว ตามนโยบาย FR-16)
 */
async function main() {
  const [email, password] = process.argv.slice(2);
  if (!email || !password) throw new Error("ใช้: npm run set-user-password -- <email> <รหัสผ่านใหม่>");
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error("รหัสผ่านต้องยาวอย่างน้อย 8 ตัว และมีทั้งตัวอักษรและตัวเลข");
  }
  const user = await findUserByEmail(email);
  if (!user) throw new Error(`ไม่พบบัญชี ${email}`);
  await setPasswordHash(user.id, await hashPassword(password));
  console.log(`ตั้งรหัสผ่านใหม่ให้ ${email} แล้ว`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => mysqlPool.end());
