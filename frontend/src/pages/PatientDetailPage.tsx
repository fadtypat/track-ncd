import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { NcdGroup, PatientDetail, RiskAssessmentResult, VisitDetail } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { HnLookup } from "../components/HnLookup";
import { MockBadge } from "../components/MockBadge";
import { RadarChart } from "../components/RadarChart";
import { Sparkline } from "../components/Sparkline";
import { matchNcdGroups } from "../lib/icd10";
import { buildLabTrendRows, trendArrow } from "../lib/labTrend";
import { computeGroupRiskRatios, computeOverallRiskPercent } from "../lib/riskProfile";
import { mockAppointmentHistoryFor, mockMedicationsFor, mockVitalsFor } from "../lib/mockDemo";

const OPERATOR_LABEL: Record<RiskAssessmentResult["comparisonOperator"], string> = {
  gt: ">",
  lt: "<",
  gte: "≥",
  lte: "≤",
};

const GROUP_ICON: Record<string, string> = {
  diabetes: "🩸",
  hypertension: "❤️",
  ckd: "🫘",
  "heart-disease": "💓",
  stroke: "🧠",
  copd: "🫁",
};

function overallScoreTone(percent: number | null): { bg: string; label: string } {
  if (percent === null) return { bg: "linear-gradient(135deg, #94A3B8, #64748B)", label: "ข้อมูลไม่เพียงพอสำหรับประเมิน" };
  if (percent >= 60) return { bg: "linear-gradient(135deg, #A78BFA, #6D28D9)", label: "วิกฤต" };
  if (percent >= 40) return { bg: "linear-gradient(135deg, #FB7185, #E11D48)", label: "เสี่ยงสูง" };
  if (percent >= 20) return { bg: "linear-gradient(135deg, #FBBF24, #D97706)", label: "เสี่ยงปานกลาง" };
  return { bg: "linear-gradient(135deg, #34D399, #059669)", label: "เสี่ยงต่ำ" };
}

function AppointmentHistory({ hn, latestVisitDate }: { hn: string; latestVisitDate: string | null }) {
  const items = useMemo(() => mockAppointmentHistoryFor(hn, latestVisitDate), [hn, latestVisitDate]);
  if (items.length === 0) return <p className="empty-state">ไม่มีข้อมูลนัดหมาย</p>;
  return (
    <div className="mock-list">
      {items.map((item, i) => (
        <div className="mock-list-item" key={i}>
          <div>
            <div className="mli-title">{item.date}</div>
            <div className="mli-meta">{item.clinic}</div>
          </div>
          <span className={item.status === "attended" ? "status-pill approved" : "status-pill pending"}>
            {item.status === "attended" ? "มาตามนัด" : "นัดหมาย"}
          </span>
        </div>
      ))}
    </div>
  );
}

function VisitPanel({ visit, hn }: { visit: VisitDetail; hn: string }) {
  const mockVitals = useMemo(() => mockVitalsFor(`${hn}-${visit.vn}`), [hn, visit.vn]);
  const medications = useMemo(() => mockMedicationsFor(`${hn}-${visit.vn}`), [hn, visit.vn]);

  return (
    <div>
      <div className="vital-grid" style={{ marginBottom: "var(--sp-4)" }}>
        <div className="vital-tile">
          <div className="vt-icon">🩺</div>
          <div className="vt-value">
            {visit.bpSystolic ?? "-"}/{visit.bpDiastolic ?? "-"}
          </div>
          <div className="vt-label">ความดันโลหิต mmHg</div>
        </div>
        <div className="vital-tile">
          <div className="vt-icon">💓</div>
          <div className="vt-value">{mockVitals.heartRate}</div>
          <div className="vt-label">
            ชีพจร bpm <MockBadge inline />
          </div>
        </div>
        <div className="vital-tile">
          <div className="vt-icon">⚖️</div>
          <div className="vt-value">{visit.bmi ?? "-"}</div>
          <div className="vt-label">BMI kg/m²</div>
        </div>
        <div className="vital-tile">
          <div className="vt-icon">🫁</div>
          <div className="vt-value">{mockVitals.o2sat}%</div>
          <div className="vt-label">
            O2 Sat <MockBadge inline />
          </div>
        </div>
      </div>

      <div className="visit-detail-grid">
        <div className="subcard">
          <h3 className="text-h2">ข้อมูลคลินิก</h3>
          <div className="kv-row">
            <span>แพทย์ผู้ตรวจ</span>
            <span>{visit.doctor ?? "-"}</span>
          </div>
          <div className="kv-row">
            <span>น้ำหนัก/ส่วนสูง</span>
            <span>
              {visit.weight ?? "-"} กก. / {visit.height ?? "-"} ซม.
            </span>
          </div>
          <div className="kv-row">
            <span>รอบเอว</span>
            <span>{visit.waist ?? "-"} ซม.</span>
          </div>
          <div className="kv-row">
            <span>วันที่</span>
            <span>{visit.date ?? "-"}</span>
          </div>
        </div>

        <div className="subcard">
          <h3 className="text-h2">การวินิจฉัย (ICD-10)</h3>
          {visit.diagnosisCodes.length === 0 ? (
            <p className="text-muted">ไม่มีรหัสวินิจฉัย</p>
          ) : (
            visit.diagnosisCodes.map((code, idx) => (
              <div className="dx-row" key={`${code}-${idx}`}>
                <span className="icd-chip">{code}</span>
              </div>
            ))
          )}
        </div>

        <div className="subcard">
          <h3 className="text-h2">
            ยาที่สั่ง <MockBadge inline />
          </h3>
          {medications.map((med, idx) => (
            <div className="med-item" key={idx}>
              <span className="med-name">{med.name}</span>
              <span className="med-dose">{med.dose}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LabTrendTable({ visits }: { visits: VisitDetail[] }) {
  const rows = useMemo(() => buildLabTrendRows(visits), [visits]);
  if (rows.length === 0) return <p className="empty-state">ไม่มีผลแล็บของผู้ป่วยรายนี้</p>;

  return (
    <div className="table-scroll">
      <table className="trend-table-v4">
        <thead>
          <tr>
            <th>ผล Lab</th>
            {visits.map((v, i) => (
              <th key={v.vn}>{i === 0 ? "ล่าสุด" : v.date ?? v.vn}</th>
            ))}
            <th>แนวโน้ม</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.itemCode}>
              <td className="param-name">
                {row.name}
                {row.unit ? ` (${row.unit})` : ""}
              </td>
              {row.cells.map((cell, i) => (
                <td key={cell.vn} className={i === 0 ? `latest ${cell.tone}` : cell.tone}>
                  {cell.value ?? "-"}
                </td>
              ))}
              <td className="sparkline-cell">
                <span className="text-muted" style={{ marginRight: "6px" }}>
                  {trendArrow(row.cells)}
                </span>
                <Sparkline
                  values={row.cells.map((c) => c.numeric).filter((n): n is number => n !== null).reverse()}
                  tone={row.cells[0]?.tone}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PatientDetailPage() {
  const { hn = "" } = useParams<{ hn: string }>();
  const { auth, logout } = useAuth();
  const navigate = useNavigate();

  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [ncdGroups, setNcdGroups] = useState<NcdGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [activeVn, setActiveVn] = useState<string | null>(null);

  const [riskByVn, setRiskByVn] = useState<Record<string, RiskAssessmentResult[]>>({});
  const [riskLoadingVn, setRiskLoadingVn] = useState<string | null>(null);
  const [riskError, setRiskError] = useState<string | null>(null);

  async function loadPatient() {
    if (!auth) return;
    setLoading(true);
    setNotFound(false);
    setConnectionError(null);
    try {
      const [detail, { groups }] = await Promise.all([
        api.getPatientDetail(hn, auth.idToken),
        api.listNcdGroups(),
      ]);
      setPatient(detail);
      setNcdGroups(groups);
      setActiveVn(detail.visits[0]?.vn ?? null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        navigate("/login", { replace: true });
        return;
      }
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
        return;
      }
      setConnectionError(
        err instanceof ApiError ? err.message : "เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่ภายหลัง หรือติดต่อผู้ดูแลระบบ"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPatient();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hn]);

  useEffect(() => {
    if (!activeVn || !auth || riskByVn[activeVn]) return;
    setRiskLoadingVn(activeVn);
    setRiskError(null);
    api
      .getVisitRiskAssessment(hn, activeVn, auth.idToken)
      .then(({ results }) => setRiskByVn((prev) => ({ ...prev, [activeVn]: results })))
      .catch((err) => setRiskError(err instanceof ApiError ? err.message : "วิเคราะห์ความเสี่ยงไม่สำเร็จ"))
      .finally(() => setRiskLoadingVn(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVn, auth]);

  if (loading) {
    return (
      <div className="card">
        <p className="text-muted">กำลังโหลดข้อมูลผู้ป่วย...</p>
      </div>
    );
  }

  if (notFound) {
    return (
      <div>
        <Link to="/patients" className="back-link">
          ← กลับหน้ารายชื่อ
        </Link>
        <div className="card">
          <div className="callout callout-critical">
            <h3>ไม่พบผู้ป่วย HN {hn}</h3>
            <p>ไม่พบข้อมูลผู้ป่วยจาก HN ที่ระบุ กรุณาตรวจสอบ HN แล้วลองใหม่</p>
          </div>
          <div style={{ marginTop: "var(--sp-4)" }}>
            <HnLookup onSubmit={(newHn) => navigate(`/patients/${encodeURIComponent(newHn)}`, { replace: true })} autoFocus />
          </div>
        </div>
      </div>
    );
  }

  if (connectionError) {
    return (
      <div>
        <Link to="/patients" className="back-link">
          ← กลับหน้ารายชื่อ
        </Link>
        <div className="card">
          <div className="status-banner error">{connectionError}</div>
          <button type="button" className="btn btn-primary" onClick={loadPatient}>
            ลองใหม่
          </button>
        </div>
      </div>
    );
  }

  if (!patient) return null;

  const allDiagnosisCodes = patient.visits.flatMap((v) => v.diagnosisCodes);
  const matchedGroups = matchNcdGroups(allDiagnosisCodes, ncdGroups);
  const activeVisit = patient.visits.find((v) => v.vn === activeVn) ?? patient.visits[0] ?? null;
  const activeRiskResults = activeVisit ? riskByVn[activeVisit.vn] ?? null : null;

  const overallPercent = activeRiskResults ? computeOverallRiskPercent(activeRiskResults) : null;
  const scoreTone = overallScoreTone(overallPercent);
  const groupRatios = activeRiskResults ? computeGroupRiskRatios(activeRiskResults, ncdGroups) : [];
  const complicationsFound = (activeRiskResults ?? []).filter((r) => r.status === "at_risk");

  return (
    <div>
      <Link to="/patients" className="back-link">
        ← กลับหน้ารายชื่อ
      </Link>

      <div className="patient-header-v4" style={{ marginBottom: "var(--sp-5)" }}>
        <div className="ph-identity">
          <div className="ph-avatar">{patient.sex === "หญิง" ? "👩" : patient.sex === "ชาย" ? "👨" : "🧑"}</div>
          <div>
            <div className="ph-name">{patient.fullName || "(ไม่มีชื่อ)"}</div>
            <div className="ph-meta">
              HN: {patient.hn} · {patient.sex} · อายุ {patient.age ?? "-"} ปี
            </div>
            <div className="ph-tags">
              {matchedGroups.map((g) => (
                <span key={g.id} className="badge badge-disease badge-on-dark">
                  {g.name} ({g.icd10Range.split("-")[0]})
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="risk-score-badge-v4" style={{ background: scoreTone.bg }}>
          <div className="rs-value">{overallPercent === null ? "-" : `${overallPercent}%`}</div>
          <div className="rs-label">{scoreTone.label}</div>
        </div>
      </div>

      {patient.drugAllergy && (
        <div className="status-banner error" style={{ marginBottom: "var(--sp-5)" }}>
          ⚠️ แพ้ยา: {patient.drugAllergy}
        </div>
      )}

      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <h2 className="text-h1">ประวัติการรักษา (3 Visit ล่าสุด)</h2>
        {patient.visits.length === 0 ? (
          <p className="empty-state">ไม่มีประวัติ visit ที่มีผล lab</p>
        ) : (
          <>
            <div className="visit-tabs">
              {patient.visits.map((visit, i) => (
                <button
                  key={visit.vn}
                  type="button"
                  className={`visit-tab ${visit.vn === activeVn ? "active" : ""}`}
                  onClick={() => setActiveVn(visit.vn)}
                >
                  <span className="vt-title">{i === 0 ? "Current" : `Visit ${patient.visits.length - i}`}</span>
                  <span className="vt-date">{visit.date ?? "-"}</span>
                </button>
              ))}
            </div>
            {activeVisit && <VisitPanel visit={activeVisit} hn={patient.hn} />}
          </>
        )}
      </div>

      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <h2 className="text-h1">ผลการตรวจทางห้องปฏิบัติการ (3 ครั้งล่าสุด)</h2>
        <LabTrendTable visits={patient.visits} />
      </div>

      <div className="grid-2" style={{ marginBottom: "var(--sp-5)", alignItems: "start" }}>
        <div className="card">
          <h2 className="text-h1">การวิเคราะห์ความเสี่ยง</h2>
          <p className="section-desc" style={{ margin: "0 0 var(--sp-3)" }}>
            สัดส่วนเกณฑ์ทางคลินิกที่รับรองแล้วซึ่งเข้าเกณฑ์เสี่ยง แยกตามกลุ่มโรค NCDs (visit {activeVisit?.vn})
          </p>
          {riskLoadingVn === activeVisit?.vn ? (
            <p className="text-muted">กำลังวิเคราะห์ความเสี่ยง...</p>
          ) : riskError ? (
            <div className="status-banner error">{riskError}</div>
          ) : groupRatios.length === 0 ? (
            <p className="empty-state">ไม่มีเกณฑ์ที่ประเมินได้สำหรับ visit นี้</p>
          ) : (
            <>
              {groupRatios.length >= 3 && (
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <RadarChart axes={groupRatios.map((g) => ({ label: g.groupName, value: g.percent }))} />
                </div>
              )}
              <div className="risk-factor-grid">
                {groupRatios.map((g) => (
                  <div className="risk-factor-item" key={g.ncdGroupId}>
                    <span className="rf-name">
                      {GROUP_ICON[g.ncdGroupId] ?? "🩺"} {g.groupName}
                    </span>
                    <strong>{g.percent}%</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div>
          <div className="card" style={{ marginBottom: "var(--sp-4)" }}>
            <h2 className="text-h2">โรคแทรกซ้อนที่พบ ({complicationsFound.length})</h2>
            {complicationsFound.length === 0 ? (
              <p className="empty-state">ไม่พบภาวะแทรกซ้อนจากเกณฑ์ที่รับรองแล้วใน visit นี้</p>
            ) : (
              complicationsFound.map((r) => (
                <div className="risk-result at-risk" key={r.criteriaId}>
                  <div className="rr-head">
                    <span className="rr-title">{r.relatedComplicationName ?? r.labParameter}</span>
                  </div>
                  <p className="rr-detail">
                    พบวันที่ {activeVisit?.date ?? "-"} · {r.labParameter} = {r.causingLabValue} {r.unit} (เกณฑ์:{" "}
                    {OPERATOR_LABEL[r.comparisonOperator]} {r.thresholdValue} {r.unit})
                  </p>
                </div>
              ))
            )}
          </div>

          <div className="card">
            <h2 className="text-h2">โรคเรื้อรังที่ได้รับการวินิจฉัย</h2>
            {matchedGroups.length === 0 ? (
              <p className="empty-state">ไม่พบกลุ่มโรค NCDs ที่ตรงกับรหัสวินิจฉัยที่มี</p>
            ) : (
              matchedGroups.map((g) => (
                <div className="dx-row" key={g.id}>
                  <span>
                    <span className="icd-chip">{g.icd10Range.split("-")[0]}</span>
                    {g.name}
                  </span>
                  <span className="text-muted">พบในประวัติ 3 visit ล่าสุด</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="text-h1">
          ประวัติการนัดหมาย <MockBadge inline />
        </h2>
        <AppointmentHistory hn={patient.hn} latestVisitDate={patient.visits[0]?.date ?? null} />
      </div>
    </div>
  );
}
