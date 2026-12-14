import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { AppointmentStatus, FeatureFlags, PatientCareGaps, NcdGroup, NcdRiskAssessment, PatientAppointment, PatientDetail, LabHistoryVisit, VisitDetail, VisitMedication } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { HnLookup } from "../components/HnLookup";
import { CareGapPanel } from "../components/CareGapPanel";
import { ScreeningPanel } from "../components/ScreeningPanel";
import { NcdRiskPanel } from "../components/NcdRiskPanel";
import { Sparkline } from "../components/Sparkline";
import { matchNcdGroups } from "../lib/icd10";
import { buildLabTrendRows, trendArrow } from "../lib/labTrend";
import { ControlStatusSummary } from "../components/ControlStatusSummary";
import { summarizePatientControl } from "../lib/controlStatus";
import { formatThaiDate } from "../lib/formatThaiDate";
import { classifyBmi, classifyBp, classifyHeartRate, classifyRespRate, type LabTone } from "../lib/labRange";
import { Icon, type IconName } from "../components/Icon";

const APPOINTMENT_STATUS: Record<AppointmentStatus, { label: string; className: string }> = {
  on_time: { label: "มาตามนัด", className: "status-pill approved" },
  early: { label: "มาก่อนนัด", className: "status-pill pending" },
  late: { label: "มาหลังนัด", className: "status-pill revoked" },
  upcoming: { label: "ยังไม่ถึงนัด", className: "status-pill pending" },
  missed: { label: "ขาดนัด", className: "status-pill revoked" },
};

const APPOINTMENT_PREVIEW_COUNT = 3;
const APPOINTMENT_MAX_SHOWN = 10;

/** ประวัติการนัดหมายจริงจากตาราง oapp เทียบกับ visit จริงครั้งแรกหลังออกนัด */
function AppointmentHistory({ hn, token }: { hn: string; token: string }) {
  const [items, setItems] = useState<PatientAppointment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getPatientAppointments(hn, token)
      .then((res) => !cancelled && setItems(res.appointments))
      .catch((err) => !cancelled && setError(err instanceof ApiError ? err.message : "โหลดประวัติการนัดหมายไม่สำเร็จ"));
    return () => {
      cancelled = true;
    };
  }, [hn, token]);

  if (error) return <div className="status-banner error">{error}</div>;
  if (!items) return <p className="text-muted">กำลังโหลด...</p>;
  if (items.length === 0) return <p className="empty-state">ไม่มีข้อมูลนัดหมาย</p>;
  const limited = items.slice(0, APPOINTMENT_MAX_SHOWN);
  const visible = expanded ? limited : limited.slice(0, APPOINTMENT_PREVIEW_COUNT);
  const hiddenCount = limited.length - APPOINTMENT_PREVIEW_COUNT;
  return (
    <div className="mock-list">
      {visible.map((item, i) => {
        const s = APPOINTMENT_STATUS[item.status];
        const diff =
          item.daysDiff === null || item.daysDiff === 0
            ? ""
            : item.daysDiff < 0
              ? ` (ก่อนนัด ${Math.abs(item.daysDiff)} วัน)`
              : ` (หลังนัด ${item.daysDiff} วัน)`;
        return (
          <div className="mock-list-item" key={`${item.appointmentDate}-${i}`}>
            <div>
              <div className="mli-title">นัด {formatThaiDate(item.appointmentDate)}</div>
              <div className="mli-meta">
                ออกนัดเมื่อ {formatThaiDate(item.madeDate)} · มาจริง {formatThaiDate(item.actualDate)}
                {diff}
              </div>
            </div>
            <span className={s.className}>{s.label}</span>
          </div>
        );
      })}
      {hiddenCount > 0 && (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ alignSelf: "center" }}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "▲ ย่อรายการ" : `▼ ดูเพิ่มอีก ${hiddenCount} รายการ`}
        </button>
      )}
      {items.length > APPOINTMENT_MAX_SHOWN && (
        <p className="text-muted" style={{ textAlign: "center", margin: 0 }}>
          แสดงสูงสุด {APPOINTMENT_MAX_SHOWN} รายการล่าสุด จากทั้งหมด {items.length} รายการ
        </p>
      )}
    </div>
  );
}

/** ข้อความกำกับสถานะ — ไม่ใช้สีอย่างเดียว เพื่อให้ผู้ที่แยกสีไม่ได้ก็อ่านได้ */
function ToneTag({ tone }: { tone: LabTone }) {
  if (tone === "neutral") return null;
  return <div className="vt-status">{tone === "safe" ? "ปกติ" : "ผิดปกติ"}</div>;
}

type MedChange = "new" | "up" | "down" | "same";

/** เทียบยาตามรหัสยา (icode) กับ visit ก่อนหน้า — จำนวนที่สั่งอาจสะท้อนทั้งขนาดยาและจำนวนวันที่จ่าย จึงใช้คำว่า "จำนวนสั่ง" */
function diffVisits(visit: VisitDetail, previous: VisitDetail | null) {
  if (!previous) return null;
  const prevDx = new Set(previous.diagnosisCodes);
  const curDx = new Set(visit.diagnosisCodes);
  const prevMeds = new Map(previous.medications.map((m) => [m.icode, m]));
  const curMeds = new Set(visit.medications.map((m) => m.icode));
  const medChange = (m: VisitMedication): MedChange => {
    const p = prevMeds.get(m.icode);
    if (!p) return "new";
    if (m.qty === null || p.qty === null || m.qty === p.qty) return "same";
    return m.qty > p.qty ? "up" : "down";
  };
  return {
    newDx: (code: string) => !prevDx.has(code),
    removedDx: previous.diagnosisCodes.filter((c) => !curDx.has(c)),
    medChange,
    prevQty: (m: VisitMedication) => prevMeds.get(m.icode)?.qty ?? null,
    removedMeds: previous.medications.filter((m) => !curMeds.has(m.icode)),
    prevDate: previous.date,
  };
}

const MED_TAG: Record<Exclude<MedChange, "same">, { label: string; icon: IconName; cls: string }> = {
  new: { label: "เพิ่มยาใหม่", icon: "plus", cls: "diff-new" },
  up: { label: "สั่งเพิ่ม", icon: "arrowUp", cls: "diff-up" },
  down: { label: "สั่งลด", icon: "arrowDown", cls: "diff-down" },
};

function VisitPanel({ visit, previous }: { visit: VisitDetail; previous: VisitDetail | null }) {
  const medications = visit.medications;
  const diff = diffVisits(visit, previous);

  return (
    <div>
      <div className="vital-grid" style={{ marginBottom: "var(--sp-4)" }}>
        <div className={`vital-tile tone-${classifyBp(visit.bpSystolic, visit.bpDiastolic)}`}>
          <div className="vt-icon"><Icon name="stethoscope" size={20} /></div>
          <div className="vt-value">
            {visit.bpSystolic ?? "-"}/{visit.bpDiastolic ?? "-"}
          </div>
          <div className="vt-label">ความดันโลหิต mmHg</div>
          <ToneTag tone={classifyBp(visit.bpSystolic, visit.bpDiastolic)} />
        </div>
        <div className={`vital-tile tone-${classifyHeartRate(visit.pulse)}`}>
          <div className="vt-icon"><Icon name="activity" size={20} /></div>
          <div className="vt-value">{visit.pulse ?? "-"}</div>
          <div className="vt-label">
            ชีพจร bpm
          </div>
          <ToneTag tone={classifyHeartRate(visit.pulse)} />
        </div>
        <div className={`vital-tile tone-${classifyBmi(visit.bmi)}`}>
          <div className="vt-icon"><Icon name="gauge" size={20} /></div>
          <div className="vt-value">{visit.bmi ?? "-"}</div>
          <div className="vt-label">BMI kg/m²</div>
          <ToneTag tone={classifyBmi(visit.bmi)} />
        </div>
        <div className={`vital-tile tone-${classifyRespRate(visit.respRate)}`}>
          <div className="vt-icon"><Icon name="wind" size={20} /></div>
          <div className="vt-value">{visit.respRate ?? "-"}</div>
          <div className="vt-label">
            อัตราหายใจ /นาที
          </div>
          <ToneTag tone={classifyRespRate(visit.respRate)} />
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
            <span>น้ำหนัก / ส่วนสูง</span>
            <span>
              {visit.weight ?? "-"} กก. / {visit.height ?? "-"} ซม.
            </span>
          </div>
          <div className="kv-row">
            <span>รอบเอว</span>
            <span>{visit.waist ?? "-"} ซม.</span>
          </div>
        </div>

        <div className="subcard">
          <h3 className="text-h2">การวินิจฉัย (ICD-10)</h3>
          {diff && <p className="diff-note">เทียบกับ visit {formatThaiDate(diff.prevDate)}</p>}
          {visit.diagnosisCodes.length === 0 ? (
            <p className="text-muted">ไม่มีรหัสวินิจฉัย</p>
          ) : (
            visit.diagnosisCodes.map((code, idx) => (
              <div className="dx-row" key={`${code}-${idx}`}>
                <span className="icd-chip">{code}</span>
                {diff?.newDx(code) && (
                  <span className="diff-tag diff-new">
                    <Icon name="plus" size={12} /> วินิจฉัยใหม่
                  </span>
                )}
              </div>
            ))
          )}
          {diff?.removedDx.map((code) => (
            <div className="dx-row diff-removed" key={`rm-${code}`}>
              <span className="icd-chip">{code}</span>
              <span className="diff-tag diff-gone">
                <Icon name="minus" size={12} /> ไม่พบใน visit นี้
              </span>
            </div>
          ))}
        </div>

        <div className="subcard">
          <h3 className="text-h2">ยาที่สั่ง</h3>
          {diff && <p className="diff-note">เทียบกับ visit {formatThaiDate(diff.prevDate)}</p>}
          {medications.length === 0 ? (
            <p className="empty-state">ไม่มีรายการยาใน visit นี้</p>
          ) : (
            medications.map((med, idx) => {
              const change = diff?.medChange(med) ?? "same";
              const tag = change === "same" ? null : MED_TAG[change];
              const prevQty = diff?.prevQty(med);
              return (
                <div className="med-item" key={idx}>
                  <div className="med-main">
                    <span className="med-name">
                      {med.name}
                      {med.strength ? ` ${med.strength}` : ""}
                    </span>
                    <span className="med-dose">{med.qty !== null ? `${med.qty} ${med.units ?? ""}`.trim() : ""}</span>
                  </div>
                  {tag && (
                    <span className={`diff-tag ${tag.cls}`}>
                      <Icon name={tag.icon} size={12} /> {tag.label}
                      {change !== "new" && prevQty != null && ` (จาก ${prevQty} เป็น ${med.qty})`}
                    </span>
                  )}
                </div>
              );
            })
          )}
          {diff?.removedMeds.map((med) => (
            <div className="med-item diff-removed" key={`rm-${med.icode}`}>
              <div className="med-main">
                <span className="med-name">{med.name}</span>
              </div>
              <span className="diff-tag diff-gone">
                <Icon name="minus" size={12} /> หยุดยา (ไม่มีใน visit นี้)
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LabTrendTable({ visits }: { visits: LabHistoryVisit[] }) {
  const rows = useMemo(() => buildLabTrendRows(visits), [visits]);
  if (rows.length === 0) return <p className="empty-state">ไม่มีผลแล็บของผู้ป่วยรายนี้</p>;

  return (
    <div className="table-scroll">
      <table className="trend-table-v4">
        <thead>
          <tr>
            <th>ผล Lab</th>
            {visits.map((v, i) => (
              <th key={v.vn}>{i === 0 ? "ล่าสุด" : v.date ? formatThaiDate(v.date) : v.vn}</th>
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
  const [searchParams] = useSearchParams();
  const requestedVn = searchParams.get("vn");
  const { auth, logout } = useAuth();
  const navigate = useNavigate();

  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [ncdGroups, setNcdGroups] = useState<NcdGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [activeVn, setActiveVn] = useState<string | null>(null);

  const [risk, setRisk] = useState<NcdRiskAssessment | null>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState<string | null>(null);

  // care gap (OP-22) — เรียกแยกหลังผลประเมินความเสี่ยงเสร็จ มีสถานะของตัวเอง ล้มเหลวได้โดยไม่กระทบแผงความเสี่ยง
  const [careGaps, setCareGaps] = useState<PatientCareGaps | null>(null);
  const [careGapLoading, setCareGapLoading] = useState(false);
  const [careGapError, setCareGapError] = useState<string | null>(null);
  // true เมื่อผลประเมินความเสี่ยงของ HN ปัจจุบันเสร็จแล้ว (สำเร็จหรือล้มเหลว) — ใช้เป็นตัวสั่งให้เรียก care gap หลังจากนั้นเท่านั้น
  const [riskSettled, setRiskSettled] = useState(false);
  // สวิตช์แสดงผลที่ admin ตั้ง (ข้อความสรุป / care gap) — null = ยังโหลดไม่เสร็จ; โหลดไม่สำเร็จใช้ค่าเริ่มต้น (แสดง)
  const [features, setFeatures] = useState<FeatureFlags | null>(null);

  useEffect(() => {
    if (!auth) return;
    api
      .getFeatureFlags(auth.idToken)
      .then(setFeatures)
      .catch(() => setFeatures({ showPatientSummary: true, showCareGaps: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);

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
      setActiveVn(detail.visits.find((v) => v.vn === requestedVn)?.vn ?? detail.visits[0]?.vn ?? null);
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

  // ประเมินความเสี่ยงตามเกณฑ์ชุด ncd_* ต่อผู้ป่วย (ใช้ประวัติทั้งหมด ไม่ผูกกับ visit ที่เลือก)
  useEffect(() => {
    if (!auth) return;
    setRisk(null);
    setRiskError(null);
    setRiskLoading(true);
    setRiskSettled(false);
    api
      .getNcdRiskAssessment(hn, auth.idToken)
      .then(setRisk)
      .catch((err) => setRiskError(err instanceof ApiError ? err.message : "วิเคราะห์ความเสี่ยงไม่สำเร็จ"))
      .finally(() => {
        setRiskLoading(false);
        setRiskSettled(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hn, auth]);

  // care gap: เรียกหลัง OP-07 เสร็จ (riskLoading=false) เพื่อให้แผงความเสี่ยงแสดงก่อน; audit 1 รายการต่อ 1 การเรียก (NFR-05)
  useEffect(() => {
    if (!auth || !riskSettled || !features?.showCareGaps) return;
    let cancelled = false;
    setCareGaps(null);
    setCareGapError(null);
    setCareGapLoading(true);
    api
      .getPatientCareGaps(hn, auth.idToken)
      .then((r) => !cancelled && setCareGaps(r))
      .catch((err) => !cancelled && setCareGapError(err instanceof ApiError ? err.message : "ประเมิน care gap ไม่สำเร็จ"))
      .finally(() => !cancelled && setCareGapLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hn, riskSettled, features?.showCareGaps]);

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
        <Link to="/dashboard" className="back-link">
          ← กลับหน้า Dashboard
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
        <Link to="/dashboard" className="back-link">
          ← กลับหน้า Dashboard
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
  const controlSummary = summarizePatientControl(patient.visits, patient.labHistory);

  return (
    <div>
      <Link to="/dashboard" className="back-link">
        ← กลับหน้า Dashboard
      </Link>

      <div className="patient-header-v4" style={{ marginBottom: "var(--sp-5)" }}>
        <div className="ph-identity">
          <div className="ph-avatar"><Icon name="user" size={26} /></div>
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
        <ControlStatusSummary summary={controlSummary} onDark />
      </div>

      {patient.drugAllergy && (
        <div className="status-banner error" style={{ marginBottom: "var(--sp-5)" }}>
          <Icon name="alert" size={15} /> แพ้ยา: {patient.drugAllergy}
        </div>
      )}

      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <h2 className="text-h1">ประวัติการรักษา (5 ครั้งล่าสุดที่มีผลการตรวจทางห้องปฏิบัติการ)</h2>
        {patient.visits.length === 0 ? (
          <p className="empty-state">ไม่มีประวัติ visit ที่มีผล lab</p>
        ) : (
          <>
            <div className="visit-tabs">
              {patient.visits.map((visit) => (
                <button
                  key={visit.vn}
                  type="button"
                  className={`visit-tab ${visit.vn === activeVn ? "active" : ""}`}
                  onClick={() => setActiveVn(visit.vn)}
                >
                  <span className="vt-title">{formatThaiDate(visit.date)}</span>
                </button>
              ))}
            </div>
            {activeVisit && <VisitPanel visit={activeVisit} previous={patient.visits[patient.visits.indexOf(activeVisit) + 1] ?? null} />}
          </>
        )}
      </div>

      {/* ซ่อนแผงความเสี่ยงรายครั้งที่มา (VisitRiskPanel, เกณฑ์ clinical_criteria) ตามที่ผู้ใช้ตัดสินใจ 2026-12-13:
          หน้าผู้ป่วยใช้ผลประเมินจากชุดเกณฑ์ ncd_* (NcdRiskPanel) เท่านั้น — คอมโพเนนต์และ API ยังอยู่ ใส่กลับได้ */}

      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <h2 className="text-h1">ผลการตรวจทางห้องปฏิบัติการ (5 ครั้งล่าสุดที่มีการตรวจ)</h2>
        <LabTrendTable visits={patient.labHistory} />
      </div>

      <ScreeningPanel screenings={patient.screenings} isDiabetic={allDiagnosisCodes.some((c) => /^E1[0-4]/i.test(c))} />

      <NcdRiskPanel assessment={risk} loading={riskLoading} error={riskError} />

      {features?.showCareGaps && <CareGapPanel data={careGaps} loading={careGapLoading} error={careGapError} />}

      <div className="grid-2" style={{ marginBottom: "var(--sp-5)" }}>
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
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2 className="text-h2">ประวัติการนัดหมาย</h2>
          {auth && <AppointmentHistory hn={patient.hn} token={auth.idToken} />}
        </div>
      </div>
    </div>
  );
}
