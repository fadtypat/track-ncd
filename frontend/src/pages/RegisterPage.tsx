import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api/client";

export function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("ยืนยันรหัสผ่านไม่ตรงกัน");
      return;
    }

    setLoading(true);
    try {
      await api.register(email, password);
      setRegistered(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "สมัครสมาชิกไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setLoading(false);
    }
  }

  if (registered) {
    return (
      <div className="login-wrap">
        <div className="card" style={{ textAlign: "center" }}>
          <h1 className="text-h1">สมัครสมาชิกสำเร็จ</h1>
          <p className="section-desc">
            <span className="status-pill pending">รอการอนุมัติ</span>
          </p>
          <p>บัญชีของคุณอยู่ระหว่างรอผู้ดูแลระบบอนุมัติ จะเข้าสู่ระบบได้หลังได้รับการอนุมัติแล้วเท่านั้น</p>
          <Link to="/login" className="btn btn-primary" style={{ marginTop: "var(--sp-4)" }}>
            กลับไปหน้าเข้าสู่ระบบ
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="login-wrap">
      <div className="card">
        <h1 className="text-h1">สมัครสมาชิก</h1>
        <p className="section-desc">
          สำหรับผู้ที่ยังไม่มี Provider ID หรือบัญชี HosXP — บัญชีที่สมัครใหม่ต้องรอผู้ดูแลระบบอนุมัติก่อนจึงจะเข้าสู่ระบบได้
        </p>
        <form onSubmit={handleSubmit}>
          {error && <div className="status-banner error">{error}</div>}
          <div className="field">
            <label className="field-label" htmlFor="register-email">
              Email
            </label>
            <input
              id="register-email"
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="register-password">
              รหัสผ่าน
            </label>
            <input
              id="register-password"
              className="input"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <p className="text-muted" style={{ marginTop: "4px" }}>
              อย่างน้อย 8 ตัวอักษร มีทั้งตัวอักษรและตัวเลขอย่างละ 1 ตัว
            </p>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="register-confirm">
              ยืนยันรหัสผ่าน
            </label>
            <input
              id="register-confirm"
              className="input"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? "กำลังสมัครสมาชิก..." : "สมัครสมาชิก"}
          </button>
          <p className="section-desc" style={{ marginTop: "var(--sp-4)", textAlign: "center" }}>
            มีบัญชีอยู่แล้ว? <Link to="/login">เข้าสู่ระบบ →</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
