import type { NcdRiskAssessment, NcdRiskLevel } from "../api/types";
import { Icon, type IconName } from "./Icon";
import { PatientSummaryBlock } from "./PatientSummaryBlock";

export const LEVEL_LABEL: Record<NcdRiskLevel, string> = {
  very_high: "เสี่ยงสูงมาก",
  high: "เสี่ยงสูง",
  moderate: "เสี่ยงปานกลาง",
  low: "เสี่ยงต่ำ",
  unknown: "ประเมินไม่ได้",
};

export const LEVEL_BG: Record<NcdRiskLevel, string> = {
  very_high: "linear-gradient(135deg, #A78BFA, #6D28D9)",
  high: "linear-gradient(135deg, #FB7185, #E11D48)",
  moderate: "linear-gradient(135deg, #FBBF24, #D97706)",
  low: "linear-gradient(135deg, #34D399, #059669)",
  unknown: "linear-gradient(135deg, #94A3B8, #64748B)",
};

const LEVEL_TONE: Record<NcdRiskLevel, string> = {
  very_high: "violet",
  high: "critical",
  moderate: "caution",
  low: "safe",
  unknown: "neutral",
};

const BAND_COLOR: Record<string, string> = {
  dark_green: "#15803D",
  yellow: "#EAB308",
  orange: "#F97316",
  red: "#DC2626",
  black: "#111827",
};

const ORGAN_LABEL: Record<string, { icon: IconName; text: string }> = {
  kidney: { icon: "kidney", text: "ไต" },
  cardio: { icon: "heart", text: "หัวใจและหลอดเลือด" },
  eye: { icon: "eye", text: "ตา" },
  foot: { icon: "foot", text: "เท้า" },
  hypoglycemia: { icon: "droplet", text: "น้ำตาลต่ำ" },
};

function BandDot({ band, label }: { band: string | null; label: string | null }) {
  if (!label) return <span className="text-muted">ไม่มีข้อมูล</span>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span
        style={{
          width: 12,
          height: 12,
          borderRadius: "50%",
          background: (band && BAND_COLOR[band]) || "#94A3B8",
          display: "inline-block",
        }}
      />
      {label}
    </span>
  );
}

/** การ์ดผลประเมินความเสี่ยงตามเกณฑ์ชุด ncd_* (ปิงปองจราจร / ภาวะแทรกซ้อน / รายระบบ / ระดับรวม) */
export function NcdRiskPanel({
  assessment,
  loading,
  error,
}: {
  assessment: NcdRiskAssessment | null;
  loading: boolean;
  error: string | null;
}) {
  if (loading) {
    return (
      <div className="card">
        <p className="text-muted">กำลังวิเคราะห์ความเสี่ยงตามเกณฑ์...</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="card">
        <h2 className="text-h1">การวิเคราะห์ความเสี่ยง</h2>
        <div className="status-banner error">{error}</div>
      </div>
    );
  }
  if (!assessment) return null;

  const { overall, trafficLight, complications, organRisks, criteriaSet } = assessment;

  return (
    <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
      <h2 className="text-h1">การวิเคราะห์ความเสี่ยงตามเกณฑ์ทางคลินิก</h2>
      <p className="section-desc" style={{ margin: "0 0 var(--sp-3)" }}>
        ประเมินจากประวัติทั้งหมดของผู้ป่วย ตามชุดเกณฑ์ {criteriaSet.code}
      </p>

      {criteriaSet.isDraft && (
        <div className="status-banner error" style={{ marginBottom: "var(--sp-4)" }}>
          <Icon name="alert" size={15} /> ชุดเกณฑ์นี้ยังเป็นฉบับร่าง รอทีมแพทย์รับรอง — ใช้เพื่อทดลองเท่านั้น ห้ามใช้ตัดสินใจรักษา
        </div>
      )}

      <div className="grid-2" style={{ alignItems: "start", marginBottom: "var(--sp-4)" }}>
        <div className="subcard">
          <h3 className="text-h2">ระดับความเสี่ยงรวม</h3>
          <div
            className="risk-score-badge-v4"
            style={{ background: LEVEL_BG[overall.level], marginBottom: "var(--sp-3)" }}
          >
            <div className="rs-value" style={{ fontSize: "1.4rem" }}>
              {LEVEL_LABEL[overall.level]}
            </div>
            <div className="rs-label">{overall.incomplete ? "อย่างน้อยระดับนี้" : "ยืนยันแล้ว"}</div>
          </div>
          {overall.matched.length > 0 && (
            <div className="kv-row">
              <span>เข้าเงื่อนไข</span>
              <span>{overall.matched.join(", ")}</span>
            </div>
          )}
          {overall.proposedActionTh && (
            <div className="kv-row">
              <span>การดำเนินการที่เสนอ</span>
              <span>{overall.proposedActionTh}</span>
            </div>
          )}
          {overall.incomplete && overall.unevaluable.length > 0 && (
            <p className="text-muted" style={{ marginTop: "var(--sp-3)" }}>
              ประเมินไม่ได้เพราะไม่มีข้อมูล: {overall.unevaluable.join(", ")} — ระดับจริงอาจสูงกว่านี้
            </p>
          )}
        </div>

        <div className="subcard">
          <h3 className="text-h2">ปิงปองจราจร</h3>
          <div className="kv-row">
            <span>สีรวม (แย่ที่สุด)</span>
            <strong>
              <BandDot band={trafficLight.band} label={trafficLight.bandNameTh} />
            </strong>
          </div>
          <div className="kv-row">
            <span>ความดันล่าสุด</span>
            <span>{trafficLight.bp ?? "ไม่มีข้อมูล"}</span>
          </div>
          <div className="kv-row">
            <span>HbA1c ล่าสุด</span>
            <span>{trafficLight.hba1c ?? "ไม่มีข้อมูล"}</span>
          </div>
          <div className="kv-row">
            <span>FBS ล่าสุด</span>
            <span>{trafficLight.fbs ?? "ไม่มีข้อมูล"}</span>
          </div>
        </div>
      </div>

      <h3 className="text-h2">ความเสี่ยงรายระบบ</h3>
      <div className="risk-factor-grid" style={{ marginBottom: "var(--sp-4)" }}>
        {organRisks.map((o) => (
          <div className={`risk-tile tone-${LEVEL_TONE[o.level]}`} key={o.organ} title={o.unevaluable.join(", ")}>
            <div className="rt-head">
              <span className="rf-name">
                {ORGAN_LABEL[o.organ] ? (
                  <>
                    <Icon name={ORGAN_LABEL[o.organ].icon} size={18} /> {ORGAN_LABEL[o.organ].text}
                  </>
                ) : (
                  o.organ
                )}
              </span>
              <span className="rt-pill">{LEVEL_LABEL[o.level]}</span>
            </div>
            {o.matched.length > 0 && <div className="rt-detail">{o.matched.join(", ")}</div>}
          </div>
        ))}
      </div>

      <h3 className="text-h2">ภาวะแทรกซ้อนที่พบ ({complications.length})</h3>
      {complications.length === 0 ? (
        <p className="empty-state">ไม่พบภาวะแทรกซ้อนจากรหัสวินิจฉัยในประวัติ</p>
      ) : (
        <div className="risk-factor-grid">
          {complications.map((c) => (
            <div className={`risk-tile ${c.makesBlack ? "tone-black" : "tone-warning"}`} key={c.code}>
              <div className="rt-head">
                <span className="rf-name">
                  <Icon name="alert" size={18} /> {c.nameTh}
                </span>
                {c.makesBlack && <span className="rt-pill">กลุ่มสีดำ</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {assessment.summary && <PatientSummaryBlock summary={assessment.summary} />}
    </div>
  );
}
