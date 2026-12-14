import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import type { SettingsView } from "../api/types";
import { useAuth } from "../auth/AuthContext";

/**
 * ตั้งค่าระบบ (เฉพาะ admin) — ตั้งค่าการเข้าสู่ระบบด้วย Provider ID (Health ID OAuth)
 * ค่าลับ (client_secret/secret_key) เข้ารหัสที่ backend และไม่แสดงกลับ — เว้นว่าง = ไม่เปลี่ยนค่าเดิม
 */
export function SettingsPage() {
  const { auth, logout } = useAuth();
  const [view, setView] = useState<SettingsView | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const [enabled, setEnabled] = useState(false);
  const [env, setEnv] = useState<"uat" | "prd">("uat");
  const [baseUrl, setBaseUrl] = useState("");
  const [redirectUri, setRedirectUri] = useState("");
  const [hidClientId, setHidClientId] = useState("");
  const [hidClientSecret, setHidClientSecret] = useState("");
  const [pidClientId, setPidClientId] = useState("");
  const [pidSecretKey, setPidSecretKey] = useState("");
  const [showSummary, setShowSummary] = useState(true);
  const [showCareGaps, setShowCareGaps] = useState(true);

  function apply(v: SettingsView) {
    setView(v);
    setEnabled(v.values.pid_enabled);
    setEnv(v.values.pid_env);
    setBaseUrl(v.values.base_url);
    setRedirectUri(v.values.pid_redirect_uri);
    setHidClientId(v.values.hid_client_id);
    setPidClientId(v.values.pid_client_id);
    setShowSummary(v.values.show_patient_summary);
    setShowCareGaps(v.values.show_care_gaps);
    setHidClientSecret("");
    setPidSecretKey("");
  }

  useEffect(() => {
    if (!auth) return;
    api
      .getSettings(auth.idToken)
      .then(apply)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) return logout();
        if (err instanceof ApiError && err.status === 403) return setForbidden(true);
        setError(err instanceof ApiError ? err.message : "โหลดการตั้งค่าไม่สำเร็จ");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!auth) return;
    setSaving(true);
    setError(null);
    setOk(null);
    try {
      apply(
        await api.saveSettings(auth.idToken, {
          base_url: baseUrl,
          pid_enabled: enabled,
          pid_env: env,
          pid_redirect_uri: redirectUri,
          hid_client_id: hidClientId,
          pid_client_id: pidClientId,
          hid_client_secret: hidClientSecret,
          pid_secret_key: pidSecretKey,
          show_patient_summary: showSummary,
          show_care_gaps: showCareGaps,
        })
      );
      setOk("บันทึกการตั้งค่าแล้ว มีผลทันที");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "บันทึกการตั้งค่าไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="section-desc">กำลังโหลด...</p>;
  if (forbidden) {
    return (
      <div className="status-banner error">เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่เข้าถึงหน้านี้ได้</div>
    );
  }

  const hint = (set: boolean | undefined, label: string) =>
    set ? "•••••• (ตั้งค่าแล้ว - เว้นว่างถ้าไม่เปลี่ยน)" : `วาง ${label}`;

  return (
    <form className="card" onSubmit={handleSave} autoComplete="off" style={{ maxWidth: 760 }}>
      <h1 className="text-h1">ตั้งค่าระบบ</h1>
      <p className="section-desc">
        ค่าที่บันทึกที่นี่มีผลทันทีโดยไม่ต้องรีสตาร์ท ค่าลับ (Key/Secret) เข้ารหัสก่อนเก็บและไม่แสดงกลับบนหน้าจอ
        — ช่องค่าลับเว้นว่างไว้ = ไม่เปลี่ยนค่าเดิม
      </p>
      {error && <div className="status-banner error">{error}</div>}
      {ok && <div className="status-banner success">{ok}</div>}

      <h2>ข้อมูลทั่วไป</h2>
      <div className="field">
        <label className="field-label" htmlFor="base_url">
          URL เว็บระบบ (เป็นฐานของ Redirect URI)
        </label>
        <input
          id="base_url"
          className="input"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="http://localhost:5173"
        />
      </div>

      <h2>การแสดงผลในหน้าผู้ป่วย</h2>
      <p className="section-desc">เปิด/ปิดส่วนที่แสดงในหน้ารายละเอียดผู้ป่วยของผู้ใช้ทุกคน มีผลทันทีหลังบันทึก</p>
      <div className="field">
        <label>
          <input type="checkbox" checked={showSummary} onChange={(e) => setShowSummary(e.target.checked)} /> แสดง “ข้อความสรุป”
        </label>
      </div>
      <div className="field">
        <label>
          <input type="checkbox" checked={showCareGaps} onChange={(e) => setShowCareGaps(e.target.checked)} /> แสดง “ช่องว่างการดูแล (Care gap)”
        </label>
      </div>

      <h2 style={{ marginTop: "var(--sp-6)" }}>เข้าสู่ระบบด้วย Provider ID (Health ID OAuth)</h2>
      <p className="section-desc">
        ผู้ใช้กดปุ่มที่หน้าเข้าสู่ระบบแล้วยืนยันตัวตนผ่าน Health ID → ตรวจ Provider ID
        ผู้ใช้ใหม่จะอยู่สถานะ "รอการอนุมัติ" จนกว่าผู้ดูแลระบบจะอนุมัติที่เมนู "อนุมัติบัญชีผู้สมัคร"
      </p>
      <div className="field">
        <label>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />{" "}
          เปิดใช้งานการเข้าสู่ระบบด้วย Provider ID
        </label>
      </div>
      <div className="field">
        <label className="field-label" htmlFor="pid_env">
          สภาพแวดล้อม
        </label>
        <select id="pid_env" className="input" value={env} onChange={(e) => setEnv(e.target.value as "uat" | "prd")}>
          <option value="uat">UAT (ทดสอบ)</option>
          <option value="prd">PRD (ใช้งานจริง)</option>
        </select>
      </div>
      <div className="field">
        <label className="field-label" htmlFor="pid_redirect_uri">
          Redirect URI (ต้องตรงกับที่ลงทะเบียนกับ Health ID)
        </label>
        <input
          id="pid_redirect_uri"
          className="input"
          value={redirectUri}
          onChange={(e) => setRedirectUri(e.target.value)}
          placeholder={view?.defaults.redirectUri}
        />
        <div className="section-desc">เว้นว่าง = {view?.defaults.redirectUri}</div>
      </div>
      <div className="field">
        <label className="field-label" htmlFor="hid_client_id">
          Health ID client_id
        </label>
        <input id="hid_client_id" className="input" value={hidClientId} onChange={(e) => setHidClientId(e.target.value)} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="hid_client_secret">
          Health ID client_secret
        </label>
        <input
          id="hid_client_secret"
          className="input"
          type="password"
          autoComplete="new-password"
          value={hidClientSecret}
          onChange={(e) => setHidClientSecret(e.target.value)}
          placeholder={hint(view?.secretSet.hid_client_secret, "client_secret")}
        />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="pid_client_id">
          Provider ID client_id
        </label>
        <input id="pid_client_id" className="input" value={pidClientId} onChange={(e) => setPidClientId(e.target.value)} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="pid_secret_key">
          Provider ID secret_key
        </label>
        <input
          id="pid_secret_key"
          className="input"
          type="password"
          autoComplete="new-password"
          value={pidSecretKey}
          onChange={(e) => setPidSecretKey(e.target.value)}
          placeholder={hint(view?.secretSet.pid_secret_key, "secret_key")}
        />
      </div>

      <button type="submit" className="btn btn-primary" disabled={saving}>
        {saving ? "กำลังบันทึก..." : "บันทึก"}
      </button>
    </form>
  );
}
