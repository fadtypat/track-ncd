import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ค่าตั้งค่าระบบที่แก้ได้จากหน้าเว็บ (เฉพาะ admin) — เก็บในตาราง MySQL `app_settings` (key/value)
 * ค่าลับ (client_secret/secret_key) เข้ารหัส AES-256-GCM ก่อนเก็บและไม่ส่งกลับไปแสดงที่หน้าจอ
 * ลำดับความสำคัญ: ค่าในฐานข้อมูล > ตัวแปรใน .env (เฉพาะบางค่า) > ค่าเริ่มต้น
 *
 * กุญแจเข้ารหัส: ตัวแปร APP_KEY หรือไฟล์ backend/storage/app.key (สร้างให้อัตโนมัติ ห้ามทำหาย/ห้าม commit)
 */
export interface SettingField {
  secret?: boolean;
  env?: string;
  def?: string;
}

export const FIELDS = {
  base_url: { env: "FRONTEND_URL", def: "http://localhost:5173" },
  pid_enabled: { def: "0" },
  pid_env: { def: "uat" },
  pid_redirect_uri: {},
  hid_client_id: {},
  hid_client_secret: { secret: true },
  pid_client_id: {},
  pid_secret_key: { secret: true },
  // สวิตช์แสดงผลบนหน้าผู้ป่วย (เฉพาะ admin ตั้งได้) — "1" = แสดง (ค่าเริ่มต้น), "0" = ซ่อน
  show_patient_summary: { def: "1" },
  show_care_gaps: { def: "1" },
} satisfies Record<string, SettingField>;

export type SettingKey = keyof typeof FIELDS;

const KEY_FILE = path.join(__dirname, "..", "..", "storage", "app.key");

let keyBuf: Buffer | null = null;
function appKey(): Buffer {
  if (keyBuf) return keyBuf;
  let seed = process.env.APP_KEY;
  if (!seed) {
    if (!fs.existsSync(KEY_FILE)) {
      fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
      fs.writeFileSync(KEY_FILE, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
    }
    seed = fs.readFileSync(KEY_FILE, "utf8").trim();
  }
  keyBuf = crypto.createHash("sha256").update(seed).digest();
  return keyBuf;
}

function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", appKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return "enc:" + Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

function decrypt(stored: string): string {
  if (!stored.startsWith("enc:")) return stored;
  try {
    const raw = Buffer.from(stored.slice(4), "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", appKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return ""; // กุญแจเปลี่ยน/ข้อมูลเสีย — ถือว่าไม่มีค่า ให้ตั้งใหม่
  }
}

/** ค่าที่ผู้ดูแลตั้งไว้เองในฐานข้อมูล (ถอดรหัสแล้ว ไม่รวมค่าเริ่มต้น/.env) */
export type StoredSettings = Partial<Record<SettingKey, string>>;

export async function loadStored(): Promise<StoredSettings> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>("SELECT setting_key, setting_value FROM app_settings");
  const data: Record<string, unknown> = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  const out: StoredSettings = {};
  for (const key of Object.keys(FIELDS) as SettingKey[]) {
    const raw = data[key];
    if (typeof raw !== "string" || raw === "") continue;
    const value = (FIELDS[key] as SettingField).secret ? decrypt(raw) : raw;
    if (value !== "") out[key] = value;
  }
  return out;
}

/** ค่าที่ใช้งานจริง = stored > env > default */
export function resolve(stored: StoredSettings, key: SettingKey): string {
  if (stored[key] !== undefined) return stored[key] as string;
  const field = FIELDS[key] as SettingField;
  if (field.env && process.env[field.env]) return process.env[field.env] as string;
  return field.def ?? "";
}

export async function getSetting(key: SettingKey): Promise<string> {
  return resolve(await loadStored(), key);
}

/** value = null/"" -> ล้างค่า (ใช้ค่าเริ่มต้นแทน) */
export async function saveSettings(updates: Partial<Record<SettingKey, string | null>>): Promise<void> {
  for (const [key, value] of Object.entries(updates) as [SettingKey, string | null][]) {
    if (!(key in FIELDS)) throw new Error(`unknown setting ${key}`);
    if (value === null || value === "") {
      await mysqlPool.query("DELETE FROM app_settings WHERE setting_key = ?", [key]);
    } else {
      const stored = (FIELDS[key] as SettingField).secret ? encrypt(value) : value;
      await mysqlPool.query(
        "INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [key, stored]
      );
    }
  }
}

/** สวิตช์เปิด/ปิดการแสดงผลบนหน้าผู้ป่วย (ข้อความสรุป FR-24–26 และช่องว่างการดูแล FR-21–23) */
export interface FeatureFlags {
  showPatientSummary: boolean;
  showCareGaps: boolean;
}

/** อ่านไม่สำเร็จ = ใช้ค่าเริ่มต้น (แสดง) ไม่ throw — เป็นแค่สวิตช์การแสดงผล ไม่ใช่การควบคุมสิทธิ์ */
export async function getFeatureFlags(): Promise<FeatureFlags> {
  try {
    const stored = await loadStored();
    return {
      showPatientSummary: resolve(stored, "show_patient_summary") !== "0",
      showCareGaps: resolve(stored, "show_care_gaps") !== "0",
    };
  } catch (error) {
    console.error("อ่านสวิตช์การแสดงผลไม่สำเร็จ ใช้ค่าเริ่มต้น:", error instanceof Error ? error.message : error);
    return { showPatientSummary: true, showCareGaps: true };
  }
}
