import { CONTROL_STATUS_LABEL, controlTone, type DatedControlValue, type PatientControlSummary } from "../lib/controlStatus";
import { formatThaiDate } from "../lib/formatThaiDate";

function Chip({ label, unit, v }: { label: string; unit?: string; v: DatedControlValue | null }) {
  return (
    <span className={`val-chip ${controlTone(v?.status ?? null)}`} title={v?.date ? `วันที่ตรวจ ${formatThaiDate(v.date)}` : "ไม่มีค่า"}>
      {label}{" "}
      <strong>
        {v ? v.display : "-"}
        {v && unit ? unit : ""}
      </strong>
      {v?.date && <span style={{ opacity: 0.75, fontSize: "0.75rem" }}>({formatThaiDate(v.date)})</span>}
    </span>
  );
}

/**
 * คุณภาพการควบคุมโรค (Control Status) จากค่าล่าสุด FBS / HbA1c / BP — เกณฑ์เดียวกับป้ายบน Dashboard
 * (lib/controlStatus.ts) ไม่ใช่ผลประเมินความเสี่ยงโรคแทรกซ้อนตามชุดเกณฑ์ ncd_*
 */
export function ControlStatusSummary({ summary, onDark = false }: { summary: PatientControlSummary; onDark?: boolean }) {
  return (
    <div className={`control-status-box${onDark ? " on-dark" : ""}`} aria-label="คุณภาพการควบคุมโรค">
      <div className="cs-head">
        <span className="cs-title">คุณภาพการควบคุมโรค</span>
        {summary.overall ? (
          <span className={`badge badge-risk-${controlTone(summary.overall)}`}>{CONTROL_STATUS_LABEL[summary.overall]}</span>
        ) : (
          <span className="badge badge-neutral">ยังไม่มีค่าให้ประเมิน</span>
        )}
      </div>
      <div className="cs-chips">
        <Chip label="FBS" v={summary.fbs} />
        <Chip label="HbA1c" unit="%" v={summary.hba1c} />
        <Chip label="BP" v={summary.bp} />
      </div>
    </div>
  );
}
