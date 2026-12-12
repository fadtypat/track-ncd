import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";

/** หน้ารับ redirect กลับจาก Health ID (/auth/providerid/callback?code=...&state=...) — แลก code เป็น session */
export function ProviderCallbackPage() {
  const [params] = useSearchParams();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false); // กัน StrictMode เรียกซ้ำ (code/state ใช้ได้ครั้งเดียว)

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = params.get("code");
    const state = params.get("state");
    if (params.get("error")) {
      setError("ยกเลิกหรือไม่สามารถเข้าสู่ระบบด้วย Health ID ได้");
      return;
    }
    if (!code || !state) {
      setError("ไม่พบรหัสยืนยันจาก Health ID");
      return;
    }
    api
      .completeProviderLogin(code, state)
      .then((r) => {
        login({ idToken: r.idToken, refreshToken: r.refreshToken, userId: r.userId, email: r.email, userRole: r.userRole });
        navigate("/", { replace: true });
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "เข้าสู่ระบบด้วย Provider ID ไม่สำเร็จ"));
  }, [params, login, navigate]);

  return (
    <div className="login-wrap">
      <div className="card">
        <h1 className="text-h1">เข้าสู่ระบบด้วย Provider ID</h1>
        {!error && <p className="section-desc">กำลังตรวจสอบข้อมูลจาก Health ID...</p>}
        {error && (
          <>
            <div className="status-banner error">{error}</div>
            <Link to="/login">← กลับไปหน้าเข้าสู่ระบบ</Link>
          </>
        )}
      </div>
    </div>
  );
}
