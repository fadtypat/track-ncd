import {
  FIELDS,
  SettingField,
  SettingKey,
  loadStored,
  resolve,
  saveSettings,
} from "./settings.service";
import { defaultRedirectUri } from "./providerId.service";

/** หน้า "ตั้งค่าระบบ" (เฉพาะ admin) — ตั้งค่าการเข้าสู่ระบบด้วย Provider ID (Health ID OAuth) */

export class ValidationError extends Error {}

// ตัดอักขระที่ไม่ใช่ ASCII ซึ่งมักติดมาตอนคัดลอก/วาง (ทำให้ key ไม่ตรง)
const ascii = (v: unknown) => String(v ?? "").replace(/[^\x20-\x7e]/g, "").trim();
const HTTP_URL = /^https?:\/\/\S+$/i;
const REDIRECT_URL = /^(https:\/\/\S+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/\S*)$/;

const SECRET_KEYS = (Object.keys(FIELDS) as SettingKey[]).filter((k) => (FIELDS[k] as SettingField).secret);
const PLAIN_TEXT_KEYS: SettingKey[] = ["hid_client_id", "pid_client_id"];

export interface SettingsView {
  values: {
    base_url: string;
    pid_enabled: boolean;
    pid_env: "uat" | "prd";
    pid_redirect_uri: string;
    hid_client_id: string;
    pid_client_id: string;
    show_patient_summary: boolean;
    show_care_gaps: boolean;
  };
  /** true = มีค่าลับเก็บไว้แล้ว (ไม่ส่งค่าจริงกลับ) */
  secretSet: Record<string, boolean>;
  defaults: { redirectUri: string };
}

export async function getSettingsView(): Promise<SettingsView> {
  const stored = await loadStored();
  const secretSet: Record<string, boolean> = {};
  for (const k of SECRET_KEYS) secretSet[k] = !!stored[k];
  return {
    values: {
      base_url: stored.base_url ?? "",
      pid_enabled: resolve(stored, "pid_enabled") === "1",
      pid_env: resolve(stored, "pid_env") === "prd" ? "prd" : "uat",
      pid_redirect_uri: stored.pid_redirect_uri ?? "",
      hid_client_id: stored.hid_client_id ?? "",
      pid_client_id: stored.pid_client_id ?? "",
      show_patient_summary: resolve(stored, "show_patient_summary") !== "0",
      show_care_gaps: resolve(stored, "show_care_gaps") !== "0",
    },
    secretSet,
    defaults: { redirectUri: defaultRedirectUri(stored) },
  };
}

export interface SettingsInput {
  base_url?: string;
  pid_enabled?: boolean;
  pid_env?: string;
  pid_redirect_uri?: string;
  hid_client_id?: string;
  pid_client_id?: string;
  hid_client_secret?: string;
  pid_secret_key?: string;
  show_patient_summary?: boolean;
  show_care_gaps?: boolean;
}

export async function updateSettings(input: SettingsInput): Promise<SettingsView> {
  const updates: Partial<Record<SettingKey, string | null>> = {};

  updates.pid_enabled = input.pid_enabled ? "1" : "0";
  updates.pid_env = input.pid_env === "prd" ? "prd" : "uat";

  const baseUrl = ascii(input.base_url).replace(/\/$/, "");
  if (baseUrl && !HTTP_URL.test(baseUrl)) {
    throw new ValidationError('"URL เว็บระบบ" ต้องขึ้นต้นด้วย http:// หรือ https://');
  }
  updates.base_url = baseUrl || null;

  // Redirect URI ที่ส่ง code ไปให้ ต้องเป็น https (ยกเว้น localhost ตอนพัฒนา)
  const redirect = ascii(input.pid_redirect_uri);
  if (redirect && !REDIRECT_URL.test(redirect)) {
    throw new ValidationError('"Redirect URI" ต้องเป็น https:// (หรือ http://localhost ระหว่างพัฒนา)');
  }
  updates.pid_redirect_uri = redirect || null;

  for (const k of PLAIN_TEXT_KEYS) updates[k] = ascii(input[k as keyof SettingsInput]) || null;

  // ค่าลับ: เว้นว่าง = ไม่เปลี่ยน
  for (const k of SECRET_KEYS) {
    const v = ascii(input[k as keyof SettingsInput]);
    if (v) updates[k] = v;
  }

  // สวิตช์การแสดงผล: เปลี่ยนเฉพาะเมื่อส่งมาเป็น boolean (client เก่าที่ไม่ส่ง = ไม่เปลี่ยน)
  if (typeof input.show_patient_summary === "boolean") updates.show_patient_summary = input.show_patient_summary ? "1" : "0";
  if (typeof input.show_care_gaps === "boolean") updates.show_care_gaps = input.show_care_gaps ? "1" : "0";

  await saveSettings(updates);
  return getSettingsView();
}
