import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { NcdGroup, PatientBasic } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { DiseaseBadges } from "../components/DiseaseBadges";
import { classifyBp, classifyLabValue, type LabTone } from "../lib/labRange";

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
            👥 รายชื่อผู้ป่วย
          </h1>
          <p className="section-desc" style={{ margin: 0 }}>
            ค้นหาและเปิดประวัติการรับบริการของผู้ป่วยโรคไม่ติดต่อเรื้อรัง (NCDs)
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
