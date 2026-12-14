import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "./Icon";

export function AppShell({ children }: { children: ReactNode }) {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const showQuickSearch = pathname !== "/dashboard"; // Dashboard มีช่องค้นหา/กรองของตัวเองอยู่แล้ว
  const [quickSearch, setQuickSearch] = useState("");

  // ค้นหาด่วนจาก navbar ทุกหน้า — ใช้เฉพาะกรอก HN ตรงๆ (FR-01) ไม่ใช่ค้นหาชื่อแบบ full-text
  // (การค้นหาด้วยชื่อ/สกุลอยู่ที่ช่องค้นหาในหน้ารายชื่อผู้ป่วยเอง ซึ่งกรองจากข้อมูลที่โหลดมาแล้วจริง)
  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    const trimmed = quickSearch.trim();
    if (!trimmed) return;
    navigate(`/patients/${encodeURIComponent(trimmed)}`);
    setQuickSearch("");
  }

  return (
    <>
      <header className="nav-v4">
        <Link to="/" className="brand-v4">
          <span className="brand-icon"><Icon name="stethoscope" size={18} /></span>
          <span>
            <div className="brand-name">Track NCD</div>
          </span>
        </Link>

        {auth && (
          <nav className="nav-links">
            <Link to="/">ค้นหาผู้ป่วย</Link>
            <Link to="/dashboard">Dashboard</Link>
            <Link to="/clinical-criteria">เกณฑ์ทางคลินิก</Link>
            <Link to="/ncd-criteria-certification">รับรองชุดเกณฑ์</Link>
            {auth.userRole === "admin" && (
              <>
                <Link to="/admin/accounts">อนุมัติบัญชีผู้สมัคร</Link>
                <Link to="/admin/settings">ตั้งค่าระบบ</Link>
              </>
            )}
          </nav>
        )}

        {auth && showQuickSearch && (
          <div className="nav-search">
            <Icon name="search" size={16} />
            <input
              placeholder="ค้นหาด้วย HN..."
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
            />
            <kbd>Enter ↵</kbd>
          </div>
        )}

        <span className="spacer" />
        {auth && (
          <>
            <span className="user-email">{auth.email}</span>
            <button
              type="button"
              className="btn btn-sm btn-nav-logout"
              onClick={() => {
                logout();
                navigate("/login", { replace: true });
              }}
            >
              ออกจากระบบ
            </button>
          </>
        )}
      </header>
      <div className="container">{children}</div>
      <p className="footer-disclaimer">
        ข้อมูลตัวอย่างจำลองจาก HosXP · Risk Engine อ้างอิงแนวทาง NCDs Thailand, ADA, KDIGO
      </p>
    </>
  );
}
