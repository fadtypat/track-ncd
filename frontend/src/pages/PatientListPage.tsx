import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { NcdGroup, PatientBasic } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { DiseaseBadges } from "../components/DiseaseBadges";
import { StatCard } from "../components/StatCard";
import { DonutChart } from "../components/DonutChart";
import { MockBadge } from "../components/MockBadge";
import { matchNcdGroups } from "../lib/icd10";
import { classifyBp, classifyLabValue, type LabTone } from "../lib/labRange";
import { mockAppointmentStats, mockTodayAppointments, seededRandom } from "../lib/mockDemo";

/**
 * ป้ายเสี่ยงบนการ์ดรายชื่อ — ไม่ใช่ผลจาก OP-07 (เกณฑ์ certified + rule-based เต็มรูปแบบ ดูหน้า
 * รายละเอียดผู้ป่วย) แต่เป็นการสรุปเร็วจาก 3 ค่าที่ backend ส่งมาให้แล้วต่อผู้ป่วย (BP/HbA1c/FBS ของ
 * visit ล่าสุด) ด้วย normalRange เดียวกับที่ใช้กับ lab chip หน้ารายละเอียด — ถ้ามีค่าใดค่าหนึ่งผิดปกติ
 * ถือว่า "เสี่ยงสูงมาก" ถ้าไม่มีเลยและมีอย่างน้อย 1 ค่าให้ตรวจ ถือว่า "เสี่ยงต่ำ" ไม่แสดงป้ายเมื่อไม่มี
 * ข้อมูลใดๆ ให้ประเมิน
 */
function patientCardRiskTone(patient: PatientBasic): LabTone {
  const tones: LabTone[] = [classifyBp(patient.bpSystolic, patient.bpDiastolic)];
  if (patient.hba1c) tones.push(classifyLabValue(patient.hba1c.value, patient.hba1c.normalRange));
  if (patient.fbs) tones.push(classifyLabValue(patient.fbs.value, patient.fbs.normalRange));
  if (tones.some((t) => t === "critical")) return "critical";
  if (tones.some((t) => t === "safe")) return "safe";
  return "neutral";
}

const GROUP_COLORS = ["#4F46E5", "#10B981", "#F59E0B", "#F97316", "#8B5CF6", "#F43F5E"];
const APPOINTMENT_STATUS_LABEL: Record<string, { label: string; className: string }> = {
  attended: { label: "มารับบริการ", className: "status-pill approved" },
  pending: { label: "รอรับบริการ", className: "status-pill pending" },
  no_show: { label: "ไม่มาตามนัด", className: "status-pill revoked" },
};

export function PatientListPage() {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();
  const [patients, setPatients] = useState<PatientBasic[] | null>(null);
  const [ncdGroups, setNcdGroups] = useState<NcdGroup[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterText, setFilterText] = useState("");

  async function load() {
    if (!auth) return;
    setLoading(true);
    setError(null);
    try {
      const [{ patients: list }, { groups }] = await Promise.all([
        api.listPatients(auth.idToken),
        api.listNcdGroups(),
      ]);
      setPatients(list);
      setNcdGroups(groups);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        navigate("/login", { replace: true });
        return;
      }
      setError(err instanceof ApiError ? err.message : "โหลดรายชื่อผู้ป่วยไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // สัดส่วนผู้ป่วยตามกลุ่มโรค NCDs — คำนวณจริงจาก diagnosisCodes ของรายชื่อผู้ป่วยที่โหลดมาแล้ว
  const groupCounts = useMemo(() => {
    if (!patients) return [];
    const counts = new Map<string, number>();
    for (const p of patients) {
      for (const g of matchNcdGroups(p.diagnosisCodes, ncdGroups)) {
        counts.set(g.id, (counts.get(g.id) ?? 0) + 1);
      }
    }
    return ncdGroups
      .map((g, i) => ({ label: g.name, value: counts.get(g.id) ?? 0, color: GROUP_COLORS[i % GROUP_COLORS.length] }))
      .filter((d) => d.value > 0);
  }, [patients, ncdGroups]);

  // สัดส่วนเพศ — real เช่นกัน (PatientBasic.sex มาจากข้อมูลจริง)
  const sexCounts = useMemo(() => {
    if (!patients) return [];
    const counts = new Map<string, number>();
    for (const p of patients) counts.set(p.sex, (counts.get(p.sex) ?? 0) + 1);
    const palette: Record<string, string> = { ชาย: "#4F46E5", หญิง: "#F43F5E", ไม่ระบุ: "#94A3B8" };
    return Array.from(counts.entries()).map(([label, value]) => ({ label, value, color: palette[label] ?? "#94A3B8" }));
  }, [patients]);

  const distinctGroupsWithPatients = groupCounts.length;

  // ── ส่วนที่เป็นข้อมูลตัวอย่าง (mock) — ไม่มีระบบนัดหมายจริง ดู DESIGN.md § 7.8 ข้อ 1/5 ────────
  const appointmentStats = useMemo(() => mockAppointmentStats("dashboard-appointments"), []);
  const todayAppointments = useMemo(
    () => mockTodayAppointments("dashboard-appointments", (patients ?? []).map((p) => p.fullName)),
    [patients]
  );
  const highRiskMock = useMemo(() => {
    if (!patients || patients.length === 0) return [];
    return patients
      .map((p) => ({ patient: p, score: 55 + Math.floor(seededRandom(`risk-${p.hn}`)() * 45) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [patients]);
  const riskLevelMock = useMemo(() => {
    const total = patients?.length ?? 0;
    return [
      { label: "ต่ำ", value: Math.round(total * 0.4), color: "#10B981" },
      { label: "ปานกลาง", value: Math.round(total * 0.3), color: "#F59E0B" },
      { label: "สูง", value: Math.round(total * 0.2), color: "#F43F5E" },
      { label: "วิกฤต", value: Math.max(total - Math.round(total * 0.9), 0), color: "#8B5CF6" },
    ];
  }, [patients]);
  // ──────────────────────────────────────────────────────────────────────────────────────────

  const filteredPatients = useMemo(() => {
    if (!patients) return [];
    const q = filterText.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => p.hn.toLowerCase().includes(q) || p.fullName.toLowerCase().includes(q));
  }, [patients, filterText]);

  return (
    <div>
      <div className="card-title-row" style={{ marginBottom: "var(--sp-5)" }}>
        <div>
          <h1 className="text-h1" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            📊 Dashboard NCD Clinic
          </h1>
          <p className="section-desc" style={{ margin: 0 }}>
            ระบบติดตามผู้ป่วยโรคไม่ติดต่อเรื้อรัง (NCDs) — HosXP Integration
          </p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <label className="field-label">ค้นหาผู้ป่วยด้วย HN / ชื่อ / สกุล</label>
        <div className="lookup-row">
          <input
            className="input"
            placeholder="พิมพ์ HN หรือชื่อผู้ป่วยเพื่อกรองรายชื่อด้านล่าง"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
        </div>
        <p className="text-muted" style={{ marginTop: "var(--sp-2)" }}>
          หรือกรอก HN ที่แน่ชัดแล้วกด Enter ที่ช่องค้นหาบน navbar เพื่อเปิดประวัติโดยตรง
        </p>
      </div>

      <div className="stat-grid-v4" style={{ marginBottom: "var(--sp-5)" }}>
        <StatCard icon="👥" value={patients?.length ?? "-"} label="ผู้ป่วยทั้งหมด" sublabel="ในระบบขณะนี้" accent="#4F46E5" accentTint="#EEF2FF" />
        <StatCard
          icon="🏷️"
          value={`${distinctGroupsWithPatients}/${ncdGroups.length}`}
          label="กลุ่มโรค NCDs ที่พบ"
          sublabel="มีผู้ป่วยอย่างน้อย 1 คน"
          accent="#10B981"
          accentTint="#ECFDF5"
        />
        <StatCard
          icon="📅"
          value={appointmentStats.total}
          label="นัดหมายวันนี้"
          sublabel="ข้อมูลตัวอย่าง"
          accent="#F59E0B"
          accentTint="#FEF3C7"
          mock
        />
        <StatCard
          icon="⚠️"
          value={appointmentStats.noShow}
          label="ไม่มาตามนัด"
          sublabel="ข้อมูลตัวอย่าง"
          accent="#F43F5E"
          accentTint="#FFE4E6"
          mock
        />
      </div>

      <div className="chart-grid-v4" style={{ marginBottom: "var(--sp-5)" }}>
        <div className="card">
          <h2 className="text-h2">ผู้ป่วยแยกตามกลุ่มโรค NCDs</h2>
          {groupCounts.length > 0 ? (
            <DonutChart data={groupCounts} />
          ) : (
            <p className="text-muted">ยังไม่มีข้อมูล</p>
          )}
        </div>
        <div className="card">
          <h2 className="text-h2">
            ระดับความเสี่ยงของผู้ป่วย <MockBadge inline />
          </h2>
          <DonutChart data={riskLevelMock} innerRadiusRatio={0} />
        </div>
        <div className="card">
          <h2 className="text-h2">สัดส่วนเพศผู้ป่วย</h2>
          {sexCounts.length > 0 ? <DonutChart data={sexCounts} innerRadiusRatio={0} /> : <p className="text-muted">ยังไม่มีข้อมูล</p>}
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: "var(--sp-5)" }}>
        <div className="card">
          <h2 className="text-h2">
            รายการนัดหมาย (วันนี้) <MockBadge inline />
          </h2>
          {todayAppointments.length === 0 ? (
            <p className="empty-state">ไม่มีนัดหมายในวันนี้</p>
          ) : (
            <div className="mock-list">
              {todayAppointments.map((appt, i) => (
                <div className="mock-list-item" key={i}>
                  <div>
                    <div className="mli-title">
                      {appt.time} · {appt.patientName}
                    </div>
                    <div className="mli-meta">{appt.clinic}</div>
                  </div>
                  <span className={APPOINTMENT_STATUS_LABEL[appt.status].className}>
                    {APPOINTMENT_STATUS_LABEL[appt.status].label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="text-h2">
            ผู้ป่วยความเสี่ยงสูง <MockBadge inline />
          </h2>
          {highRiskMock.length === 0 ? (
            <p className="empty-state">ไม่มีข้อมูล</p>
          ) : (
            <div className="ranked-list">
              {highRiskMock.map(({ patient, score }) => (
                <div className="ranked-item" key={patient.hn}>
                  <span className="ranked-badge" style={{ background: score >= 80 ? "#8B5CF6" : score >= 65 ? "#F43F5E" : "#F59E0B" }}>
                    {score}
                  </span>
                  <div style={{ flex: 1 }}>
                    <div className="ri-name">{patient.fullName}</div>
                    <div className="ri-meta">HN: {patient.hn}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title-row">
          <p className="section-eyebrow" style={{ margin: 0 }}>
            รายชื่อผู้ป่วยในระบบ
          </p>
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

        {loading && !error && <p className="text-muted">กำลังโหลดรายชื่อผู้ป่วย...</p>}

        {!loading && !error && filteredPatients.length === 0 && (
          <p className="empty-state">{filterText ? "ไม่พบผู้ป่วยที่ตรงกับคำค้นหา" : "ยังไม่มีผู้ป่วยในระบบ"}</p>
        )}

        {!loading && !error && filteredPatients.length > 0 && (
          <div className="patient-grid">
            {filteredPatients.map((patient) => {
              const riskTone = patientCardRiskTone(patient);
              return (
                <a
                  key={patient.hn}
                  className="card patient-card"
                  href={`/patients/${encodeURIComponent(patient.hn)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/patients/${encodeURIComponent(patient.hn)}`);
                  }}
                >
                  <div className="row-top">
                    <span className="hn">HN {patient.hn}</span>
                    {riskTone !== "neutral" && (
                      <span className={riskTone === "critical" ? "badge badge-risk-critical" : "badge badge-risk-safe"}>
                        เสี่ยง {riskTone === "critical" ? "สูงมาก" : "ต่ำ"}
                      </span>
                    )}
                  </div>
                  <p className="name">{patient.fullName || "(ไม่มีชื่อ)"}</p>
                  <p className="meta">
                    {patient.sex} · อายุ {patient.age ?? "-"} ปี
                  </p>
                  <div className="patient-tags" style={{ marginTop: 0 }}>
                    <DiseaseBadges diagnosisCodes={patient.diagnosisCodes} ncdGroups={ncdGroups} />
                  </div>
                  <div className="mini-stats">
                    <div className={`mini-stat ${patient.hba1c ? classifyLabValue(patient.hba1c.value, patient.hba1c.normalRange) : "neutral"}`}>
                      <span className="v">{patient.hba1c ? `${patient.hba1c.value}%` : "-"}</span>
                      <span className="k">HBA1C</span>
                    </div>
                    <div className={`mini-stat ${patient.fbs ? classifyLabValue(patient.fbs.value, patient.fbs.normalRange) : "neutral"}`}>
                      <span className="v">{patient.fbs?.value ?? "-"}</span>
                      <span className="k">FBS</span>
                    </div>
                    <div className={`mini-stat ${classifyBp(patient.bpSystolic, patient.bpDiastolic)}`}>
                      <span className="v">
                        {patient.bpSystolic ?? "-"}/{patient.bpDiastolic ?? "-"}
                      </span>
                      <span className="k">BP</span>
                    </div>
                  </div>
                  <div className="footer-row">
                    <span className="text-muted">
                      {patient.lastVisitDate ? `visit ล่าสุด: ${patient.lastVisitDate}` : "ไม่มีประวัติ visit"}
                    </span>
                    <span className="view-link">ดูประวัติ →</span>
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
