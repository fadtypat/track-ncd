import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { AppointmentStatus, DashboardSummary, NcdGroup, PatientBasic } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { DonutChart } from "../components/DonutChart";
import { StatCard } from "../components/StatCard";
import { matchNcdGroups } from "../lib/icd10";

const GROUP_COLORS = ["#4F46E5", "#10B981", "#F59E0B", "#F97316", "#8B5CF6", "#F43F5E"];

const TABS: { status: AppointmentStatus; label: string; pill: string }[] = [
  { status: "on_time", label: "ตามนัด", pill: "status-pill approved" },
  { status: "early", label: "มาก่อนนัด", pill: "status-pill pending" },
  { status: "late", label: "มาหลังนัด", pill: "status-pill revoked" },
  { status: "upcoming", label: "ยังไม่ถึงนัด", pill: "status-pill pending" },
  { status: "missed", label: "ขาดนัด", pill: "status-pill revoked" },
];

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function diffLabel(status: AppointmentStatus, daysDiff: number | null): string {
  if (daysDiff === null) return "-";
  if (status === "on_time") return "ตรงนัด";
  return status === "early" ? `ก่อนนัด ${Math.abs(daysDiff)} วัน` : `หลังนัด ${daysDiff} วัน`;
}

export function DashboardPage() {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();
  const todayIso = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(shiftDate(todayIso, -90));
  const [to, setTo] = useState(shiftDate(todayIso, 30));
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [patients, setPatients] = useState<PatientBasic[]>([]);
  const [ncdGroups, setNcdGroups] = useState<NcdGroup[]>([]);
  const [tab, setTab] = useState<AppointmentStatus>("on_time");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!auth) return;
    setLoading(true);
    setError(null);
    try {
      const [sum, { patients: list }, { groups }] = await Promise.all([
        api.getDashboardSummary(auth.idToken, from, to),
        api.listPatients(auth.idToken),
        api.listNcdGroups(),
      ]);
      setSummary(sum);
      setPatients(list);
      setNcdGroups(groups);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        navigate("/login", { replace: true });
        return;
      }
      setError(err instanceof ApiError ? err.message : "โหลดข้อมูล Dashboard ไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // จำนวนผู้ป่วยแยกตามกลุ่มโรค NCDs — คำนวณจาก diagnosisCodes ของ visit ล่าสุดของแต่ละคน (ผู้ป่วย 1 คนอยู่ได้หลายกลุ่ม)
  const groupRows = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of patients) {
      for (const g of matchNcdGroups(p.diagnosisCodes, ncdGroups)) counts.set(g.id, (counts.get(g.id) ?? 0) + 1);
    }
    return ncdGroups.map((g, i) => ({
      label: g.name,
      value: counts.get(g.id) ?? 0,
      color: GROUP_COLORS[i % GROUP_COLORS.length],
    }));
  }, [patients, ncdGroups]);

  const rows = useMemo(() => (summary?.appointments ?? []).filter((a) => a.status === tab), [summary, tab]);
  const activeTab = TABS.find((t) => t.status === tab)!;

  return (
    <div>
      <div className="card-title-row" style={{ marginBottom: "var(--sp-5)" }}>
        <div>
          <h1 className="text-h1" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            📊 Dashboard NCD Clinic
          </h1>
          <p className="section-desc" style={{ margin: 0 }}>
            สรุปจำนวนผู้ป่วยตามกลุ่มโรค และการมารับบริการตามนัด
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={load} disabled={loading}>
          รีเฟรช
        </button>
      </div>

      {error && (
        <div className="status-banner error">
          {error}{" "}
          <button type="button" className="btn btn-sm btn-secondary" onClick={load} style={{ marginLeft: "8px" }}>
            ลองใหม่
          </button>
        </div>
      )}

      <div className="stat-grid-v4" style={{ marginBottom: "var(--sp-5)" }}>
        <StatCard icon="👥" value={summary?.totalPatients ?? "-"} label="ผู้ป่วยทั้งหมด" sublabel="ในระบบขณะนี้" accent="#4F46E5" accentTint="#EEF2FF" />
        <StatCard icon="✅" value={summary?.counts.on_time ?? "-"} label="มาตามนัด" sublabel="ตรงวันนัด" accent="#10B981" accentTint="#ECFDF5" />
        <StatCard icon="⏪" value={summary?.counts.early ?? "-"} label="มาก่อนนัด" sublabel="มาก่อนวันนัด" accent="#F59E0B" accentTint="#FEF3C7" />
        <StatCard icon="⏩" value={summary?.counts.late ?? "-"} label="มาหลังนัด" sublabel="มาหลังวันนัด" accent="#F43F5E" accentTint="#FFE4E6" />
      </div>

      <div className="grid-2" style={{ marginBottom: "var(--sp-5)" }}>
        <div className="card">
          <h2 className="text-h2">ผู้ป่วยแยกตามกลุ่มโรค NCDs</h2>
          {groupRows.some((g) => g.value > 0) ? (
            <DonutChart data={groupRows.filter((g) => g.value > 0)} />
          ) : (
            <p className="text-muted">ยังไม่มีข้อมูล</p>
          )}
        </div>
        <div className="card">
          <h2 className="text-h2">จำนวนผู้ป่วยรายกลุ่มโรค</h2>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>กลุ่มโรค</th>
                  <th style={{ textAlign: "right" }}>จำนวน (คน)</th>
                </tr>
              </thead>
              <tbody>
                {groupRows.map((g) => (
                  <tr key={g.label}>
                    <td>
                      <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: g.color, marginRight: 8 }} />
                      {g.label}
                    </td>
                    <td style={{ textAlign: "right" }}>{g.value}</td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <strong>ผู้ป่วยทั้งหมด</strong>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <strong>{summary?.totalPatients ?? patients.length}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-muted" style={{ marginTop: "var(--sp-2)" }}>
            ผู้ป่วย 1 คนอาจอยู่ได้หลายกลุ่มโรค จึงรวมแล้วอาจมากกว่าจำนวนผู้ป่วยทั้งหมด
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-title-row">
          <p className="section-eyebrow" style={{ margin: 0 }}>
            รายชื่อผู้ป่วยตามการมารับบริการเทียบกับวันนัด
          </p>
        </div>

        <div style={{ display: "flex", gap: "var(--sp-3)", alignItems: "flex-end", flexWrap: "wrap", marginBottom: "var(--sp-4)" }}>
          <div>
            <label className="field-label">วันนัดตั้งแต่</label>
            <input className="input" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="field-label">ถึง</label>
            <input className="input" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={load} disabled={loading || !from || !to}>
            แสดงข้อมูล
          </button>
        </div>

        <div style={{ display: "flex", gap: "var(--sp-2)", flexWrap: "wrap", marginBottom: "var(--sp-4)" }}>
          {TABS.map((t) => (
            <button
              key={t.status}
              type="button"
              className={`btn btn-sm ${t.status === tab ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setTab(t.status)}
            >
              {t.label} ({summary?.counts[t.status] ?? 0})
            </button>
          ))}
        </div>

        {loading && !error && <p className="text-muted">กำลังโหลด...</p>}
        {!loading && !error && rows.length === 0 && <p className="empty-state">ไม่มีผู้ป่วยในกลุ่ม “{activeTab.label}” ในช่วงวันที่เลือก</p>}

        {!loading && rows.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ผู้ป่วย</th>
                  <th>คลินิก</th>
                  <th>วันนัด</th>
                  <th>วันที่มาจริง</th>
                  <th>สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a, i) => (
                  <tr key={`${a.hn}-${a.appointmentDate}-${i}`}>
                    <td>
                      <Link
                        className="view-link"
                        to={`/patients/${encodeURIComponent(a.hn)}${a.actualVn ? `?vn=${encodeURIComponent(a.actualVn)}` : ""}`}
                      >
                        {a.fullName || "(ไม่มีชื่อ)"}
                      </Link>
                      <div className="text-muted">HN {a.hn}</div>
                    </td>
                    <td>{a.clinics.length > 0 ? a.clinics.join(", ") : "-"}</td>
                    <td>{a.appointmentDate}</td>
                    <td>{a.actualDate ?? "-"}</td>
                    <td>
                      <span className={activeTab.pill}>{diffLabel(a.status, a.daysDiff) === "-" ? activeTab.label : diffLabel(a.status, a.daysDiff)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
