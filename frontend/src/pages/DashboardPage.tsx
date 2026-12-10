import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { ChronicStatusSummary, DashboardActivity, DashboardSummary, PatientBasic } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ChronicStatusCard } from "../components/ChronicStatusCard";
import { DonutChart } from "../components/DonutChart";
import { MonthlyBarChart } from "../components/MonthlyBarChart";
import { patientCardRiskTone } from "../lib/patientRisk";
import { StaffBarList } from "../components/StaffBarList";
import { StatCard } from "../components/StatCard";
import { ThaiDatePicker } from "../components/ThaiDatePicker";
import { clinicShortName } from "../lib/clinicShortName";
import { classifyBp, classifyLabValue } from "../lib/labRange";
import { formatThaiDate } from "../lib/formatThaiDate";

const GROUP_COLORS = ["#4F46E5", "#10B981", "#F59E0B", "#F97316", "#8B5CF6", "#F43F5E"];

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** ช่วงวันที่เริ่มต้น: ตั้งแต่วันที่ 1 ของเดือนเมื่อ 4 เดือนก่อน ถึงวันนี้ */
function defaultRange(): { from: string; to: string } {
  const now = new Date();
  return { from: toIso(new Date(now.getFullYear(), now.getMonth() - 4, 1)), to: toIso(now) };
}

export function DashboardPage() {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();
  const initialRange = useMemo(defaultRange, []);
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [activity, setActivity] = useState<DashboardActivity | null>(null);
  const [chronic, setChronic] = useState<ChronicStatusSummary | null>(null);
  const [filterText, setFilterText] = useState("");
  const [patients, setPatients] = useState<PatientBasic[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!auth) return;
    setLoading(true);
    setError(null);
    try {
      const [sum, act, chr, { patients: list }] = await Promise.all([
        api.getDashboardSummary(auth.idToken, from, to),
        api.getDashboardActivity(auth.idToken, from, to),
        api.getChronicStatus(auth.idToken),
        api.listPatients(auth.idToken),
      ]);
      setSummary(sum);
      setActivity(act);
      setChronic(chr);
      setPatients(list);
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

  // จำนวนผู้ป่วยแยกตามโรค — นับตามทะเบียนโรคเรื้อรัง (clinic_member) ไม่นับผู้ที่เสียชีวิต (ผู้ป่วย 1 คนอยู่ได้หลายโรค)
  const groupRows = useMemo(
    () =>
      (chronic?.diseases ?? []).map((d, i) => ({
        label: d.name.replace(/^\d+-/, ""),
        value: d.total,
        color: GROUP_COLORS[i % GROUP_COLORS.length],
      })),
    [chronic]
  );

  const patientByHn = useMemo(() => new Map(patients.map((p) => [p.hn, p])), [patients]);
  const visits = useMemo(() => {
    const all = activity?.visits ?? [];
    const q = filterText.trim().toLowerCase();
    if (!q) return all;
    return all.filter((v) => v.hn.toLowerCase().includes(q) || v.fullName.toLowerCase().includes(q));
  }, [activity, filterText]);
  const rangeInvalid = !from || !to || from > to;

  return (
    <div>
      <div className="card-title-row" style={{ marginBottom: "var(--sp-5)" }}>
        <div>
          <h1 className="text-h1" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            📊 Dashboard NCD Clinic
          </h1>
          <p className="section-desc" style={{ margin: 0 }}>
            สรุปผู้ป่วยและการมารับบริการตามช่วงวันที่ที่เลือก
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

      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <div style={{ display: "flex", gap: "var(--sp-4)", alignItems: "flex-end", flexWrap: "wrap" }}>
          <ThaiDatePicker label="ตั้งแต่วันที่" value={from} onChange={setFrom} />
          <ThaiDatePicker label="ถึงวันที่" value={to} onChange={setTo} />
          <button type="button" className="btn btn-primary" onClick={load} disabled={loading || rangeInvalid}>
            แสดงข้อมูล
          </button>
          <div style={{ flex: 1, minWidth: 220 }}>
            <label className="field-label" htmlFor="dash-search">
              ค้นหา HN / ชื่อ
            </label>
            <input
              id="dash-search"
              className="input"
              placeholder="พิมพ์ HN หรือชื่อผู้ป่วยเพื่อกรองรายชื่อ"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
        </div>
        {rangeInvalid ? (
          <p className="text-muted" style={{ marginTop: "var(--sp-2)", color: "var(--risk-critical, #BE123C)" }}>
            วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด
          </p>
        ) : (
          <p className="text-muted" style={{ marginTop: "var(--sp-2)" }}>
            ข้อมูลช่วง {formatThaiDate(from)} – {formatThaiDate(to)}
          </p>
        )}
      </div>

      <div className="stat-grid-v4" style={{ marginBottom: "var(--sp-5)" }}>
        <StatCard icon="👥" value={summary?.totalPatients ?? "-"} label="ผู้ป่วยทั้งหมด" sublabel="ในระบบขณะนี้" accent="#4F46E5" accentTint="#EEF2FF" />
        <StatCard icon="✅" value={summary?.counts.on_time ?? "-"} label="มาตามนัด" sublabel="ตรงวันนัด" accent="#10B981" accentTint="#ECFDF5" />
        <StatCard icon="⏪" value={summary?.counts.early ?? "-"} label="มาก่อนนัด" sublabel="มาก่อนวันนัด" accent="#F59E0B" accentTint="#FEF3C7" />
        <StatCard icon="⏩" value={summary?.counts.late ?? "-"} label="มาหลังนัด" sublabel="มาหลังวันนัด" accent="#F43F5E" accentTint="#FFE4E6" />
      </div>

      <div className="grid-2" style={{ marginBottom: "var(--sp-5)" }}>
        <div className="card">
          <h2 className="text-h2">จำนวนผู้ป่วยรายเดือน (คน / ครั้ง)</h2>
          {activity && activity.monthly.length > 0 ? <MonthlyBarChart data={activity.monthly} /> : <p className="text-muted">ยังไม่มีข้อมูล</p>}
        </div>
        <div className="card">
          <h2 className="text-h2">ผู้ป่วยโรคเรื้อรังทั้งหมด แยกตามโรคและสถานะการรักษา</h2>
          {chronic && chronic.diseases.length > 0 ? <ChronicStatusCard data={chronic} /> : <p className="text-muted">ยังไม่มีข้อมูล</p>}
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: "var(--sp-5)" }}>
        <div className="card">
          <h2 className="text-h2">จำนวนที่ซักประวัติ แยกตามเจ้าหน้าที่</h2>
          <p className="section-desc">เฉพาะผู้ป่วยที่รับบริการที่ห้องตรวจโรคไม่ติดต่อเรื้อรัง (จำนวน visit)</p>
          {activity && activity.staffHistory.length > 0 ? (
            <StaffBarList data={activity.staffHistory} />
          ) : (
            <p className="text-muted">ไม่มีข้อมูลการซักประวัติในช่วงวันที่เลือก</p>
          )}
        </div>
        <div className="card">
          <h2 className="text-h2">ผู้ป่วยแยกตามกลุ่มโรค NCDs</h2>
          {groupRows.some((g) => g.value > 0) ? (
            <DonutChart data={groupRows.filter((g) => g.value > 0)} />
          ) : (
            <p className="text-muted">ยังไม่มีข้อมูล</p>
          )}
        </div>
      </div>

      <div style={{ marginBottom: "var(--sp-5)" }}>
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
                    <strong>{chronic?.totalPatients ?? "-"}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-muted" style={{ marginTop: "var(--sp-2)" }}>
            นับตามทะเบียนโรคเรื้อรัง ไม่นับผู้ที่เสียชีวิต · ผู้ป่วย 1 คนอาจอยู่ได้หลายโรค จึงรวมแล้วอาจมากกว่าจำนวนผู้ป่วยทั้งหมด
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-title-row">
          <p className="section-eyebrow" style={{ margin: 0 }}>
            รายชื่อผู้ป่วยตามการมารับบริการ ({formatThaiDate(from)} – {formatThaiDate(to)})
          </p>
          <span className="text-muted">{visits.length} ครั้ง · ค่า HbA1c/FBS/BP เป็นค่าล่าสุดของผู้ป่วย</span>
        </div>

        {loading && !error && <p className="text-muted">กำลังโหลด...</p>}
        {!loading && !error && visits.length === 0 && <p className="empty-state">ไม่มีผู้ป่วยมารับบริการในช่วงวันที่เลือก</p>}

        {!loading && visits.length > 0 && (
          <div className="table-scroll" style={{ maxHeight: 480, overflowY: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>ผู้ป่วย</th>
                  <th>โรค</th>
                  <th>วันที่รับบริการ</th>
                  <th>ตรวจสุขภาพ</th>
                  <th>HbA1c ล่าสุด / ก่อนหน้า</th>
                </tr>
              </thead>
              <tbody>
                {visits.map((v) => {
                  const pt = patientByHn.get(v.hn);
                  const risk = pt ? patientCardRiskTone(pt) : "neutral";
                  return (
                  <tr key={v.vn}>
                    <td>
                      <Link className="view-link" to={`/patients/${encodeURIComponent(v.hn)}?vn=${encodeURIComponent(v.vn)}`}>
                        {v.fullName || "(ไม่มีชื่อ)"}
                      </Link>
                      <div className="text-muted">
                        HN {v.hn}
                        {risk && (
                          <span className={`badge ${risk === "critical" ? "badge-risk-critical" : "badge-risk-safe"}`} style={{ marginLeft: 8 }}>
                            เสี่ยง {risk === "critical" ? "สูงมาก" : "ต่ำ"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div>{v.clinics.length > 0 ? v.clinics.map(clinicShortName).join(", ") : "-"}</div>
                      {pt && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                          <span className={`val-chip ${pt.hba1c ? classifyLabValue(pt.hba1c.value, pt.hba1c.normalRange) : "neutral"}`}>
                            HbA1c <strong>{pt.hba1c ? `${pt.hba1c.value}%` : "-"}</strong>
                          </span>
                          <span className={`val-chip ${pt.fbs ? classifyLabValue(pt.fbs.value, pt.fbs.normalRange) : "neutral"}`}>
                            FBS <strong>{pt.fbs?.value ?? "-"}</strong>
                          </span>
                          <span className={`val-chip ${classifyBp(pt.bpSystolic, pt.bpDiastolic)}`}>
                            BP{" "}
                            <strong>
                              {pt.bpSystolic ?? "-"}/{pt.bpDiastolic ?? "-"}
                            </strong>
                          </span>
                        </div>
                      )}
                    </td>
                    <td>{formatThaiDate(v.visitDate)}</td>
                    <td>{v.checkupDate ? <span className="status-pill approved">{formatThaiDate(v.checkupDate)}</span> : "-"}</td>
                    <td>
                      {v.hba1cLatest ? (
                        <>
                          <div>
                            <span className="text-muted">ล่าสุด </span>
                            {formatThaiDate(v.hba1cLatest.date)} <strong>({v.hba1cLatest.value}%)</strong>
                          </div>
                          <div>
                            <span className="text-muted">ก่อนหน้า </span>
                            {v.hba1cPrevious ? (
                              <>
                                {formatThaiDate(v.hba1cPrevious.date)} <strong>({v.hba1cPrevious.value}%)</strong>
                              </>
                            ) : (
                              "-"
                            )}
                          </div>
                        </>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
