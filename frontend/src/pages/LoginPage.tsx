import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";

type LoginTab = "provider" | "hosxp" | "email";

/**
 * ฟีเจอร์ 7: Provider ID ทำงานได้จริง (OP-01/OP-02) เมื่อ admin เปิดใช้และตั้งค่า Health ID ที่หน้า
 * "ตั้งค่าระบบ" แล้ว — ถ้ายังไม่เปิดจะแสดงข้อความ "ยังไม่เปิดให้บริการ"; แท็บ HosXP (OP-03) ยังเป็น
 * placeholder เพราะ backend ยังไม่ implement; Email/Password (ฟีเจอร์ 8) ใช้ได้ตามปกติ
 */
export function LoginPage() {
  const [tab, setTab] = useState<LoginTab>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [providerEnabled, setProviderEnabled] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    api.getProviderLoginStatus().then((r) => setProviderEnabled(r.enabled)).catch(() => setProviderEnabled(false));
  }, []);

  async function handleProviderLogin() {
    setError(null);
    setLoading(true);
    try {
      const { authorizeUrl } = await api.startProviderLogin();
      window.location.href = authorizeUrl;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "เริ่มเข้าสู่ระบบด้วย Provider ID ไม่สำเร็จ");
      setLoading(false);
    }
  }

  async function handleEmailLogin(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await api.login(email, password);
      login({ idToken: result.idToken, userId: result.userId, email });
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="card">
        <p className="eyebrow">NCDs Clinic</p>
        <h1 className="text-h1">เข้าสู่ระบบ</h1>
        <p className="section-desc">ระบบแสดงประวัติการรักษา &amp; วิเคราะห์โรคแทรกซ้อน NCDs</p>

        <div className="login-tabs">
          <button type="button" className={`login-tab ${tab === "provider" ? "active" : ""}`} onClick={() => setTab("provider")}>
            Provider ID
          </button>
          <button type="button" className={`login-tab ${tab === "hosxp" ? "active" : ""}`} onClick={() => setTab("hosxp")}>
            HosXP
          </button>
          <button type="button" className={`login-tab ${tab === "email" ? "active" : ""}`} onClick={() => setTab("email")}>
            Email/Password
          </button>
        </div>

        {tab === "provider" && !providerEnabled && (
          <div className="callout callout-note">
            <h3>ยังไม่เปิดให้บริการ</h3>
            <p>
              ช่องทางเข้าสู่ระบบด้วย Provider ID ยังไม่ได้เปิดใช้งาน (ผู้ดูแลระบบตั้งค่าได้ที่เมนู "ตั้งค่าระบบ")
              กรุณาเข้าสู่ระบบด้วย Email/Password แทนในระหว่างนี้
            </p>
          </div>
        )}

        {tab === "provider" && providerEnabled && (
          <div>
            {error && <div className="status-banner error">{error}</div>}
            <p className="section-desc">
              ยืนยันตัวตนผ่าน Health ID ของกระทรวงสาธารณสุข ระบบไม่เก็บรหัสผ่านของคุณ
            </p>
            <button type="button" className="btn btn-primary btn-block" disabled={loading} onClick={handleProviderLogin}>
              {loading ? "กำลังไปยัง Health ID..." : "เข้าสู่ระบบด้วย Provider ID"}
            </button>
          </div>
        )}

        {tab === "hosxp" && (
          <div className="callout callout-note">
            <h3>ยังไม่เปิดให้บริการ</h3>
            <p>
              ช่องทางเข้าสู่ระบบด้วยบัญชี HosXP ยังอยู่ระหว่างพัฒนา กรุณาเข้าสู่ระบบด้วย Email/Password
              แทนในระหว่างนี้
            </p>
          </div>
        )}

        {tab === "email" && (
          <form onSubmit={handleEmailLogin}>
            {error && <div className="status-banner error">{error}</div>}
            <div className="field">
              <label className="field-label" htmlFor="login-email">
                Email
              </label>
              <input
                id="login-email"
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
                className="input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบด้วย Email/Password"}
            </button>
            <p className="section-desc" style={{ marginTop: "var(--sp-4)", textAlign: "center" }}>
              ยังไม่มีบัญชี? <Link to="/register">สมัครสมาชิก →</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
