import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "./Icon";

interface NavItem { to: string; label: string; adminOnly?: boolean }
const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "ค้นหาผู้ป่วย" },
  { to: "/dashboard", label: "Dashboard" },
  { to: "/clinical-criteria", label: "เกณฑ์ทางคลินิก" },
  { to: "/ncd-criteria-certification", label: "รับรองชุดเกณฑ์" },
  { to: "/admin/accounts", label: "อนุมัติบัญชีผู้สมัคร", adminOnly: true },
  { to: "/admin/settings", label: "ตั้งค่าระบบ", adminOnly: true },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const showQuickSearch = pathname !== "/dashboard"; // Dashboard มีช่องค้นหา/กรองของตัวเองอยู่แล้ว
  const [quickSearch, setQuickSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false); // เมนูด้านข้าง (หน้าจอเล็ก)
  const navItems = NAV_ITEMS.filter((i) => !i.adminOnly || auth?.userRole === "admin");

  // ปิดเมนูด้านข้างเมื่อเปลี่ยนหน้า หรือกด Esc
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  function doLogout() {
    logout();
    navigate("/login", { replace: true });
  }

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
        {auth && (
          <button
            type="button"
            className="nav-toggle"
            aria-label="เปิดเมนู"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Icon name="menu" size={22} />
          </button>
        )}
        <Link to="/" className="brand-v4">
          <span className="brand-icon"><Icon name="stethoscope" size={18} /></span>
          <span>
            <div className="brand-name">Track NCD</div>
          </span>
        </Link>

        {auth && (
          <nav className="nav-links">
            {navItems.map((i) => (
              <Link key={i.to} to={i.to}>{i.label}</Link>
            ))}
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
            <span className="user-email nav-desktop-only">{auth.email}</span>
            <button type="button" className="btn btn-sm btn-nav-logout nav-desktop-only" onClick={doLogout}>
              ออกจากระบบ
            </button>
          </>
        )}
      </header>
      {auth && (
        <>
          <div className={`side-backdrop${menuOpen ? " open" : ""}`} onClick={() => setMenuOpen(false)} />
          <aside className={`side-drawer${menuOpen ? " open" : ""}`} aria-label="เมนู" aria-hidden={!menuOpen}>
            <div className="side-drawer-head">
              <span>เมนู</span>
              <button type="button" className="nav-toggle" aria-label="ซ่อนเมนู" onClick={() => setMenuOpen(false)}>
                <Icon name="close" size={22} />
              </button>
            </div>
            <div className="side-drawer-user">{auth.email}</div>
            <nav className="side-drawer-links">
              {navItems.map((i) => (
                <Link key={i.to} to={i.to} className={pathname === i.to ? "active" : undefined} tabIndex={menuOpen ? 0 : -1}>
                  {i.label}
                </Link>
              ))}
            </nav>
            <button type="button" className="btn btn-nav-logout side-drawer-logout" onClick={doLogout} tabIndex={menuOpen ? 0 : -1}>
              ออกจากระบบ
            </button>
          </aside>
        </>
      )}
      <div className="container">{children}</div>
      <p className="footer-disclaimer">
        ข้อมูลตัวอย่างจำลองจาก HosXP · Risk Engine อ้างอิงแนวทาง NCDs Thailand, ADA, KDIGO
      </p>
    </>
  );
}
