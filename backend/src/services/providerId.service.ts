import { loadStored, resolve, StoredSettings } from "./settings.service";

/**
 * เข้าสู่ระบบด้วย Provider ID ผ่าน Health ID (OAuth2 authorization code ตามคู่มือ MOPH)
 *   1) ส่งผู้ใช้ไป Health ID  2) แลก code -> Health ID token (form-urlencoded)
 *   3) Health ID token -> Provider ID token (JSON)  4) ดึงโปรไฟล์ (มี provider_id)
 * ค่า client_id/secret อ่านจากหน้า "ตั้งค่าระบบ" (settings.service.ts) ไม่ hard-code
 */

/** error ที่ข้อความแสดงให้ผู้ใช้เห็นได้ */
export class ProviderError extends Error {}

export interface ProviderConfig {
  enabled: boolean;
  configured: boolean;
  env: "uat" | "prd";
  hidUrl: string;
  prvUrl: string;
  redirectUri: string;
  hidClientId: string;
  hidClientSecret: string;
  pidClientId: string;
  pidSecretKey: string;
}

const trim = (s: StoredSettings, k: Parameters<typeof resolve>[1]) => resolve(s, k).trim();

export function buildConfig(stored: StoredSettings): ProviderConfig {
  const prd = trim(stored, "pid_env") === "prd";
  const hidClientId = trim(stored, "hid_client_id");
  const hidClientSecret = trim(stored, "hid_client_secret");
  const pidClientId = trim(stored, "pid_client_id");
  const pidSecretKey = trim(stored, "pid_secret_key");
  const enabled = trim(stored, "pid_enabled") === "1";
  return {
    enabled,
    configured: enabled && !!(hidClientId && hidClientSecret && pidClientId && pidSecretKey),
    env: prd ? "prd" : "uat",
    hidUrl: prd ? "https://moph.id.th" : "https://uat-moph.id.th",
    prvUrl: prd ? "https://provider.id.th" : "https://uat-provider.id.th",
    redirectUri: defaultRedirectUri(stored),
    hidClientId,
    hidClientSecret,
    pidClientId,
    pidSecretKey,
  };
}

/** Redirect URI ที่ลงทะเบียนกับ Health ID — เว้นว่าง = {base_url}/auth/providerid/callback (หน้าของ frontend) */
export function defaultRedirectUri(stored: StoredSettings): string {
  return (
    trim(stored, "pid_redirect_uri") ||
    `${trim(stored, "base_url").replace(/\/$/, "")}/auth/providerid/callback`
  );
}

export async function getProviderConfig(): Promise<ProviderConfig> {
  return buildConfig(await loadStored());
}

export function authorizeUrl(cfg: ProviderConfig, state: string): string {
  const u = new URL(cfg.hidUrl + "/oauth/redirect");
  u.searchParams.set("client_id", cfg.hidClientId);
  u.searchParams.set("redirect_uri", cfg.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("state", state);
  return u.toString();
}

interface CallResult {
  status: number;
  json: { data?: Record<string, unknown> } | null;
}

async function call(
  url: string,
  opts: { headers?: Record<string, string>; body?: string } = {}
): Promise<CallResult> {
  try {
    const res = await fetch(url, {
      method: opts.body === undefined ? "GET" : "POST",
      headers: opts.headers,
      body: opts.body,
      signal: AbortSignal.timeout(20000),
    });
    const json = (await res.json().catch(() => null)) as CallResult["json"];
    return { status: res.status, json };
  } catch (e) {
    console.error("Provider ID request failed:", e instanceof Error ? e.message : e);
    return { status: 0, json: null };
  }
}

export interface ProviderProfile {
  providerId: string;
  name: string;
  org: string;
}

/** คืนโปรไฟล์ Provider หรือ throw ProviderError */
export async function fetchProfile(cfg: ProviderConfig, code: string): Promise<ProviderProfile> {
  const t1 = await call(`${cfg.hidUrl}/api/v1/token`, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: cfg.redirectUri,
      client_id: cfg.hidClientId,
      client_secret: cfg.hidClientSecret,
    }).toString(),
  });
  const hidToken = String(t1.json?.data?.access_token ?? "");
  if (t1.status !== 200 || !hidToken) {
    console.error(`Provider ID: Health ID token HTTP ${t1.status}`);
    throw new ProviderError("เข้าสู่ระบบกับ Health ID ไม่สำเร็จ หรือรหัสหมดอายุ กรุณาลองใหม่");
  }

  const t2 = await call(`${cfg.prvUrl}/api/v1/services/token`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: cfg.pidClientId,
      secret_key: cfg.pidSecretKey,
      token_by: "Health ID",
      token: hidToken,
    }),
  });
  if (t2.status === 400 || t2.status === 404) {
    throw new ProviderError("บัญชี Health ID นี้ยังไม่มี Provider ID");
  }
  const pToken = String(t2.json?.data?.access_token ?? "");
  if (t2.status !== 200 || !pToken) {
    console.error(`Provider ID: provider token HTTP ${t2.status}`);
    throw new ProviderError("ขอ token จาก Provider ID ไม่สำเร็จ กรุณาติดต่อผู้ดูแลระบบ");
  }

  const t3 = await call(`${cfg.prvUrl}/api/v1/services/profile`, {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${pToken}`,
      "client-id": cfg.pidClientId,
      "secret-key": cfg.pidSecretKey,
    },
  });
  const p = t3.json?.data as
    | { provider_id?: unknown; name_th?: unknown; organization?: Array<{ hname_th?: unknown }> }
    | undefined;
  const providerId = String(p?.provider_id ?? "").trim().toUpperCase();
  if (t3.status !== 200 || !p || !providerId) {
    console.error(`Provider ID: profile HTTP ${t3.status}`);
    throw new ProviderError("อ่านข้อมูล Provider ไม่สำเร็จ กรุณาติดต่อผู้ดูแลระบบ");
  }

  const org = p.organization?.[0]?.hname_th;
  return {
    providerId,
    name: String(p.name_th ?? "").trim().slice(0, 150),
    org: org ? String(org) : "",
  };
}
