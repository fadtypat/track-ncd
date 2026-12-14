import type { CareGapStatus, PatientCareGaps } from "../api/types";
import { Icon } from "./Icon";
import { formatThaiDate } from "../lib/formatThaiDate";

const STATUS: Record<CareGapStatus, { label: string; cls: string }> = {
  gap: { label: "ขาด", cls: "badge-risk-critical" },
  ok: { label: "ปกติ", cls: "badge-risk-safe" },
  unknown: { label: "ไม่ทราบ", cls: "badge-risk-caution" },
  not_applicable: { label: "ไม่เข้าข่าย", cls: "badge-neutral" },
};

/**
 * แผง care gap รายผู้ป่วย (FR-21–FR-23, OP-22) — ถูกเรียกแยกจากแผงผลประเมินความเสี่ยง มีสถานะ loading/error ของตัวเอง
 * แผงนี้ล้มเหลวได้โดยไม่กระทบแผงความเสี่ยง; "ไม่ทราบ" ไม่นับเป็นขาดหรือปกติ (FR-22)
 */
export function CareGapPanel({
  data,
  loading,
  error,
}: {
  data: PatientCareGaps | null;
  loading: boolean;
  error: string | null;
}) {
  if (loading) {
    return (
      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <p className="text-muted">กำลังประเมิน care gap...</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
        <h2 className="text-h1">ช่องว่างการดูแล (Care gap)</h2>
        <div className="status-banner error show" role="alert">
          {error} — ผลวิเคราะห์ความเสี่ยงด้านบนยังแสดงตามปกติ
        </div>
      </div>
    );
  }
  if (!data) return null;

  const confirmation = data.upcrConfirmation;

  return (
    <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
      <h2 className="text-h1">ช่องว่างการดูแล (Care gap)</h2>
      <p className="section-desc" style={{ margin: "0 0 var(--sp-3)" }}>
        ประเมินสดจากข้อมูล HOSXP (อ่านอย่างเดียว) ณ วันที่ {formatThaiDate(data.asOf)} ตามชุดเกณฑ์ {data.criteriaSet.code}
      </p>

      {!data.inPopulation ? (
        <p className="text-muted">ผู้ป่วยไม่มีรหัสวินิจฉัยเบาหวาน/ความดันโลหิตสูง จึงอยู่นอกประชากรของเกณฑ์ ทุกรายการไม่เข้าข่าย</p>
      ) : (
        <p style={{ margin: "0 0 var(--sp-3)" }}>
          พบ <strong>{data.gapCount}</strong> รายการที่ขาด · <strong>{data.unknownCount}</strong> รายการที่ไม่ทราบ
          <span className="text-muted"> (ข้อมูลไม่พอ ไม่นับเป็นขาดหรือปกติ)</span>
        </p>
      )}

      {!data.definitionsAvailable && (
        <div className="status-banner warn show" style={{ marginBottom: "var(--sp-4)" }}>
          <Icon name="alert" size={15} /> ชุดเกณฑ์นี้ไม่มีค่านิยาม care gap — รายการที่ต้องใช้ค่านั้นจึงเป็น "ไม่ทราบ"
        </div>
      )}

      {data.upcrWarning && data.upcrWarningText && (
        <div className="status-banner warn show" style={{ marginBottom: "var(--sp-4)" }}>
          <Icon name="alert" size={15} /> {data.upcrWarningText}
        </div>
      )}
      {!data.upcrWarning && confirmation && (
        <p className="text-muted" style={{ margin: "0 0 var(--sp-3)" }}>
          ค่าเทียบ uPCR แทน UACR ยืนยันโดย {confirmation.confirmedBy} เมื่อ {formatThaiDate(confirmation.confirmedAt.slice(0, 10))}
        </p>
      )}

      <div className="table-scroll">
        <table className="trend-table">
          <thead>
            <tr>
              <th>รายการ</th>
              <th style={{ textAlign: "left" }}>สถานะ</th>
              <th style={{ textAlign: "left" }}>เหตุผล</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item) => (
              <tr key={item.code}>
                <td className="param-name">{item.nameTh}</td>
                <td style={{ textAlign: "left" }}>
                  <span className={`badge ${STATUS[item.status].cls}`}>{STATUS[item.status].label}</span>
                </td>
                <td style={{ textAlign: "left" }}>{item.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
