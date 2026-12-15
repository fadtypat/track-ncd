import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { ChronicStatusSummary, DashboardActivity, DashboardSummary, MonthlyActivity, PatientBasic } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ChronicStatusCard } from "../components/ChronicStatusCard";
import { MonthlyLineChart } from "../components/MonthlyLineChart";
import {
  CONTROL_STATUS_LABEL,
  classifyBpControl,
  classifyFbsControl,
  classifyHba1cControl,
  controlTone,
  patientControlStatus,
  type ControlStatus,
} from "../lib/controlStatus";
import { StaffBarList } from "../components/StaffBarList";
import { StatCard } from "../components/StatCard";
import { ThaiDatePicker } from "../components/ThaiDatePicker";
import { clinicShortName } from "../lib/clinicShortName";
import { formatThaiDate } from "../lib/formatThaiDate";
import { Icon } from "../components/Icon";


function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** ช่วงวันที่เริ่มต้น: ตั้งแต่วันที่ 1 ของเดือนเมื่อ 4 เดือนก่อน ถึงวันนี้ */
function defaultRange(): { from: string; to: string } {
  const now = new Date();
  return { from: toIso(new Date(now.getFullYear(), now.getMonth() - 4, 1)), to: toIso(now) };
}

/** ตรวจสุขภาพล่าสุดเกิน 1 ปีนับจากวันนี้หรือไม่ */
function isOverOneYear(iso: string): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 1);
  return d < limit;
}

/** คอลัมน์ตรวจสุขภาพ: วันที่ตรวจล่าสุด (เตือนเมื่อเกิน 1 ปี) + วันนัดครั้งถัดไปถ้ามี */
function CheckupCell({ lastCheckupDate, nextAppointmentDate }: { lastCheckupDate: string | null; nextAppointmentDate: string | null }) {
  const overdue = lastCheckupDate ? isOverOneYear(lastCheckupDate) : false;
  return (
    <div className="checkup-cell">
      {lastCheckupDate ? (
        <>
          <span className={`status-pill ${overdue ? "pending" : "approved"}`}>{formatThaiDate(lastCheckupDate)}</span>
          {overdue && (
            <div className="checkup-warn">
              <Icon name="alert" size={13} /> เกิน 1 ปี ควรตรวจสุขภาพ
            </div>
          )}
        </>
      ) : (
        "-"
      )}
      {nextAppointmentDate && (
        <div className="checkup-next">
          <Icon name="calendar" size={13} /> นัด {formatThaiDate(nextAppointmentDate)}
        </div>
      )}
    </div>
  );
}

export function DashboardPage() {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();
  const initialRange = useMemo(defaultRange, []);
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [activity, setActivity] = useState<DashboardActivity | null>(null);
  // รายเดือนไม่ขึ้นกับช่วงวันที่ — โหลดตอนเปิดหน้า/กดรีเฟรชเท่านั้น (เปลี่ยนช่วงวันที่แล้วกด "แสดงข้อมูล" ไม่โหลดซ้ำ)
  const [monthly, setMonthly] = useState<MonthlyActivity[]>([]);
  const [chronic, setChronic] = useState<ChronicStatusSummary | null>(null);
  const [filterText, setFilterText] = useState("");
  const [tableSearch, setTableSearch] = useState(""); // ค้นหา HN/ชื่อ ในตารางรายชื่อผู้ป่วย
  const [selectedControl, setSelectedControl] = useState<ControlStatus | null>(null);
  const [patients, setPatients] = useState<PatientBasic[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load(reloadMonthly = true) {
    if (!auth) return;
    setLoading(true);
    setError(null);
    try {
      const [sum, act, chr, { patients: list }, mon] = await Promise.all([
        api.getDashboardSummary(auth.idToken, from, to),
        api.getDashboardActivity(auth.idToken, from, to),
        api.getChronicStatus(auth.idToken),
        api.listPatients(auth.idToken),
        reloadMonthly || monthly.length === 0 ? api.getMonthlyActivity(auth.idToken) : Promise.resolve(null),
      ]);
      if (mon) setMonthly(mon.monthly);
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

  // จำนวนผู้ป่วยรายกลุ่มโรค — นับ HN ไม่ซ้ำของผู้ที่มารับบริการในช่วงวันที่เลือก แยกตามคลินิกโรคเรื้อรังของแต่ละ visit
  const { groupRows, patientsInRange } = useMemo(() => {
    const byClinic = new Map<string, Set<string>>();
    const everyone = new Set<string>();
    (activity?.visits ?? []).forEach((v) => {
      everyone.add(v.hn);
      v.clinics.forEach((c) => {
        const name = c.replace(/^\d+-/, "");
        if (!byClinic.has(name)) byClinic.set(name, new Set());
        byClinic.get(name)!.add(v.hn);
      });
    });
    const rows = [...byClinic.entries()]
      .map(([staff, hns]) => ({ staff, visits: hns.size }))
      .sort((x, y) => y.visits - x.visits);
    return { groupRows: rows, patientsInRange: everyone.size };
  }, [activity]);

  const patientByHn = useMemo(() => new Map(patients.map((p) => [p.hn, p])), [patients]);
  const visits = useMemo(() => {
    const all = activity?.visits ?? [];
    const matches = (q: string) => (v: { hn: string; fullName: string }) =>
      v.hn.toLowerCase().includes(q) || v.fullName.toLowerCase().includes(q);
    let out = all;
    const q1 = filterText.trim().toLowerCase();
    if (q1) out = out.filter(matches(q1));
    const q2 = tableSearch.trim().toLowerCase();
    if (q2) out = out.filter(matches(q2));
    return out;
  }, [activity, filterText, tableSearch]);

  // ผู้ป่วยไม่ซ้ำ (ตาม HN) ที่มารับบริการในช่วงวันที่เลือก แยกตามสถานะการควบคุมโรค (แดง/เหลือง/เขียว)
  const { controlGroups, unassessedCount } = useMemo(() => {
    const groups: Record<ControlStatus, { hn: string; fullName: string }[]> = { good: [], moderate: [], poor: [] };
    const seen = new Set<string>();
    let unassessed = 0;
    for (const v of activity?.visits ?? []) {
      if (seen.has(v.hn)) continue;
      seen.add(v.hn);
      const pt = patientByHn.get(v.hn);
      const st = pt ? patientControlStatus(pt) : null;
      if (st) groups[st].push({ hn: v.hn, fullName: v.fullName });
      else unassessed++;
    }
    return { controlGroups: groups, unassessedCount: unassessed };
  }, [activity, patientByHn]);
  const rangeInvalid = !from || !to || from > to;

  return (
    <div>
      <div className="card-title-row" style={{ marginBottom: "var(--sp-5)" }}>
        <div>
          <h1 className="text-h1" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Icon name="chart" size={22} /> Dashboard Track NCD
          </h1>
          <p className="section-desc" style={{ margin: 0 }}>
            สรุปผู้ป่วยและการมารับบริการตามช่วงวันที่ที่เลือก
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => load()} disabled={loading}>
          รีเฟรช
        </button>
      </div>

      {error && (
        <div className="status-banner error">
          {error}{" "}
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => load()} style={{ marginLeft: "8px" }}>
            ลองใหม่
          </button>
        </div>
      )}

      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <div style={{ display: "flex", gap: "var(--sp-4)", alignItems: "flex-end", flexWrap: "wrap" }}>
          <ThaiDatePicker label="ตั้งแต่วันที่" value={from} onChange={setFrom} />
          <ThaiDatePicker label="ถึงวันที่" value={to} onChange={setTo} />
          <button type="button" className="btn btn-primary" onClick={() => load(false)} disabled={loading || rangeInvalid}>
            แสดงข้อมูล
          </button>
          <div style={{ flex: 1, minWidth: 220 }}>
            <label className="field-label" htmlFor="dash-search">
              ค้นหา HN / ชื่อ
            </label>
            <input
              id="dash-search"
              className="input"
              placeholder="พิมพ์ HN หรือชื่อผู้ป่วย แล้วกด Enter เพื่อเปิดข้อมูลผู้ป่วย"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                // Enter = ไปหน้าข้อมูลผู้ป่วย: HN ตรงเป๊ะ หรือผลกรองเหลือผู้ป่วยคนเดียว
                const q = filterText.trim();
                if (!q) return;
                const hnSet = new Set(visits.map((v) => v.hn));
                const target = patientByHn.has(q) ? q : hnSet.size === 1 ? [...hnSet][0] : null;
                if (target) navigate(`/patients/${encodeURIComponent(target)}`);
              }}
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

      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <h2 className="text-h2">สถานะการควบคุมโรคของผู้ป่วย</h2>
        <p className="section-desc">
          ผู้ป่วยที่มารับบริการช่วง {formatThaiDate(from)} – {formatThaiDate(to)} นับคนไม่ซ้ำ จากค่า FBS/HbA1c/BP ล่าสุด (ใช้ค่าที่แย่ที่สุด) · คลิกการ์ดเพื่อดูรายชื่อ
          {unassessedCount > 0 && ` · ยังไม่มีค่าให้ประเมิน ${unassessedCount} คน`}
        </p>
        <div className="control-card-grid">
          {(
            [
              ["poor", "critical", "ควบคุมได้ไม่ดี", "FBS <70/≥180 · HbA1c ≥8 · BP ≥180/100"],
              ["moderate", "caution", "ควบคุมได้ปานกลาง", "FBS 131–179 · HbA1c 7–7.9 · BP >140/90"],
              ["good", "safe", "ควบคุมได้ดี", "FBS 70–130 · HbA1c <7 · BP ≤140/90"],
            ] as [ControlStatus, string, string, string][]
          ).map(([status, tone, label, hint]) => (
            <button
              key={status}
              type="button"
              className={`control-card tone-${tone}${selectedControl === status ? " active" : ""}`}
              aria-pressed={selectedControl === status}
              onClick={() => setSelectedControl(selectedControl === status ? null : status)}
            >
              <span className="cc-value">{activity ? controlGroups[status].length : "-"}</span>
              <span className="cc-label">{label}</span>
              <span className="cc-hint">{hint}</span>
            </button>
          ))}
        </div>
        {selectedControl && (
          <>
            <h3 style={{ marginTop: "var(--sp-4)", fontSize: "var(--text-body)" }}>
              รายชื่อผู้ป่วย: {CONTROL_STATUS_LABEL[selectedControl]} ({controlGroups[selectedControl].length} คน)
            </h3>
            {controlGroups[selectedControl].length === 0 ? (
              <p className="text-muted">ไม่มีผู้ป่วยในกลุ่มนี้</p>
            ) : (
              <ul className="control-patient-list">
                {controlGroups[selectedControl].map((p) => {
                  const pt = patientByHn.get(p.hn);
                  return (
                    <li key={p.hn}>
                      <span>
                        <Link className="view-link" to={`/patients/${encodeURIComponent(p.hn)}`}>
                          {p.fullName || "(ไม่มีชื่อ)"}
                        </Link>{" "}
                        <span className="text-muted">HN {p.hn}</span>
                      </span>
                      {pt && (
                        <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <span className={`val-chip ${controlTone(classifyHba1cControl(pt.hba1c?.value))}`}>
                            HbA1c <strong>{pt.hba1c ? `${pt.hba1c.value}%` : "-"}</strong>
                          </span>
                          <span className={`val-chip ${controlTone(classifyFbsControl(pt.fbs?.value))}`}>
                            FBS <strong>{pt.fbs?.value ?? "-"}</strong>
                          </span>
                          <span className={`val-chip ${controlTone(classifyBpControl(pt.bpSystolic, pt.bpDiastolic))}`}>
                            BP <strong>{pt.bpSystolic ?? "-"}/{pt.bpDiastolic ?? "-"}</strong>
                          </span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>

      <div className="stat-grid-v4" style={{ marginBottom: "var(--sp-5)" }}>
        <StatCard icon={<Icon name="users" size={20} />} value={summary?.totalPatients ?? "-"} label="ผู้ป่วยทั้งหมด" sublabel="ในระบบขณะนี้" accent="#0F766E" accentTint="#F0FDFA" />
        <StatCard icon={<Icon name="checkCircle" size={20} />} value={summary?.counts.on_time ?? "-"} label="มาตามนัด" sublabel="ตรงวันนัด" accent="#10B981" accentTint="#ECFDF5" />
        <StatCard icon={<Icon name="skipBack" size={20} />} value={summary?.counts.early ?? "-"} label="มาก่อนนัด" sublabel="มาก่อนวันนัด" accent="#F59E0B" accentTint="#FEF3C7" />
        <StatCard icon={<Icon name="skipForward" size={20} />} value={summary?.counts.late ?? "-"} label="มาหลังนัด" sublabel="มาหลังวันนัด" accent="#F43F5E" accentTint="#FFE4E6" />
      </div>

      <div className="grid-2" style={{ marginBottom: "var(--sp-5)" }}>
        <div className="card">
          <h2 className="text-h2">จำนวนผู้ป่วยรายเดือน (คน / ครั้ง)</h2>
          {monthly.length > 0 ? <MonthlyLineChart data={monthly} /> : <p className="text-muted">ยังไม่มีข้อมูล</p>}
        </div>
        <div className="card">
          <h2 className="text-h2">ผู้ป่วยโรคเรื้อรังทั้งหมด แยกตามโรคและสถานะการรักษา</h2>
          {chronic && chronic.diseases.length > 0 ? <ChronicStatusCard data={chronic} /> : <p className="text-muted">ยังไม่มีข้อมูล</p>}
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: "var(--sp-5)" }}>
        <div className="card">
          <h2 className="text-h2">จำนวนผู้ป่วยรายกลุ่มโรค</h2>
          <p className="section-desc">
            ผู้ป่วยที่มารับบริการในช่วงวันที่เลือก นับคนไม่ซ้ำ · รวม {patientsInRange} คน (1 คนอาจอยู่ได้หลายโรค)
          </p>
          {groupRows.length > 0 ? (
            <StaffBarList data={groupRows} />
          ) : (
            <p className="text-muted">ไม่มีผู้ป่วยโรคเรื้อรังมารับบริการในช่วงวันที่เลือก</p>
          )}
        </div>
        <div className="card">
          <h2 className="text-h2">จำนวนที่ซักประวัติ แยกตามเจ้าหน้าที่</h2>
          <p className="section-desc">เฉพาะผู้ป่วยที่รับบริการที่ห้องตรวจโรคไม่ติดต่อเรื้อรัง (จำนวน visit)</p>
          {activity && activity.staffHistory.length > 0 ? (
            <StaffBarList data={activity.staffHistory} />
          ) : (
            <p className="text-muted">ไม่มีข้อมูลการซักประวัติในช่วงวันที่เลือก</p>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title-row">
          <p className="section-eyebrow" style={{ margin: 0 }}>
            รายชื่อผู้ป่วยตามการมารับบริการ ({formatThaiDate(from)} – {formatThaiDate(to)})
          </p>
          <span className="text-muted">{visits.length} ครั้ง · ค่า HbA1c/FBS/BP เป็นค่าล่าสุดของผู้ป่วย</span>
        </div>
        <div style={{ margin: "var(--sp-3) 0" }}>
          <label className="field-label" htmlFor="table-search">
            ค้นหา HN / ชื่อ ในรายชื่อนี้
          </label>
          <input
            id="table-search"
            className="input"
            type="search"
            placeholder="พิมพ์ HN เพื่อกรองรายชื่อ"
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
          />
        </div>

        {loading && !error && <p className="text-muted">กำลังโหลด...</p>}
        {!loading && !error && visits.length === 0 && <p className="empty-state">{tableSearch.trim() || filterText.trim() ? "ไม่พบผู้ป่วยที่ตรงกับคำค้นหา" : "ไม่มีผู้ป่วยมารับบริการในช่วงวันที่เลือก"}</p>}

        {!loading && visits.length > 0 && (
          <div className="table-scroll" style={{ maxHeight: 480, overflowY: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>ผู้ป่วย</th>
                  <th>โรค</th>
                  <th>วันที่รับบริการ</th>
                  <th>ตรวจสุขภาพล่าสุด / นัด</th>
                  <th>HbA1c ล่าสุด / ก่อนหน้า</th>
                </tr>
              </thead>
              <tbody>
                {visits.map((v) => {
                  const pt = patientByHn.get(v.hn);
                  const control = pt ? patientControlStatus(pt) : null;
                  return (
                  <tr key={v.vn}>
                    <td>
                      <Link className="view-link" to={`/patients/${encodeURIComponent(v.hn)}?vn=${encodeURIComponent(v.vn)}`}>
                        {v.fullName || "(ไม่มีชื่อ)"}
                      </Link>
                      <div className="text-muted">
                        HN {v.hn}
                        {control && (
                          <span
                            className={`badge badge-risk-${controlTone(control)}`}
                            style={{ marginLeft: 8 }}
                            title="คุณภาพการควบคุมโรค จากค่า FBS/HbA1c/BP ล่าสุด (ค่าที่แย่ที่สุด) — ไม่ใช่ผลประเมินความเสี่ยงโรคแทรกซ้อน"
                          >
                            {CONTROL_STATUS_LABEL[control]}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div>{v.clinics.length > 0 ? v.clinics.map(clinicShortName).join(", ") : "-"}</div>
                      {pt && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                          <span className={`val-chip ${controlTone(classifyHba1cControl(pt.hba1c?.value))}`} title={pt.hba1cDate ? `ตรวจเมื่อ ${formatThaiDate(pt.hba1cDate)}` : undefined}>
                            HbA1c <strong>{pt.hba1c ? `${pt.hba1c.value}%` : "-"}</strong>
                          </span>
                          <span className={`val-chip ${controlTone(classifyFbsControl(pt.fbs?.value))}`} title={pt.fbsDate ? `ตรวจเมื่อ ${formatThaiDate(pt.fbsDate)}` : undefined}>
                            FBS <strong>{pt.fbs?.value ?? "-"}</strong>
                          </span>
                          <span className={`val-chip ${controlTone(classifyBpControl(pt.bpSystolic, pt.bpDiastolic))}`} title={pt.bpDate ? `วัดเมื่อ ${formatThaiDate(pt.bpDate)}` : undefined}>
                            BP{" "}
                            <strong>
                              {pt.bpSystolic ?? "-"}/{pt.bpDiastolic ?? "-"}
                            </strong>
                          </span>
                        </div>
                      )}
                    </td>
                    <td>{formatThaiDate(v.visitDate)}</td>
                    <td><CheckupCell lastCheckupDate={v.lastCheckupDate} nextAppointmentDate={v.nextAppointmentDate} /></td>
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
