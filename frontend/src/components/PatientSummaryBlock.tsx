import type { PatientSummary } from "../api/types";
import { Icon } from "./Icon";

/**
 * ถ้อยคำแม่แบบยังเป็นฉบับร่าง ทีมแพทย์ยังไม่ตรวจ (docs/03-testing/02-test-result/
 * 20261214-02-summary-template-clinical-review.md) — ตั้งเป็น false เมื่อแพทย์ตรวจและรับรองถ้อยคำแล้วเท่านั้น
 */
const WORDING_IS_DRAFT = true;

/** ข้อความสรุประดับผู้ป่วยจากแม่แบบ (FR-24–FR-26) — แสดงในหน้าเดียวกับผลประเมิน */
export function PatientSummaryBlock({ summary }: { summary: PatientSummary }) {
  // ผู้ป่วยนอกกลุ่มโรคที่ครอบคลุม: ไม่แสดงบล็อกและไม่แสดงคำเตือนลอยๆ (FR-24)
  if (summary.status === "not_composed_out_of_scope") return null;

  return (
    <div className="subcard" style={{ marginTop: "var(--sp-4)" }}>
      <h3 className="text-h2">ข้อความสรุป</h3>

      {WORDING_IS_DRAFT && summary.status === "composed" && (
        <div className="status-banner error" style={{ marginBottom: "var(--sp-3)" }}>
          <Icon name="alert" size={15} /> ถ้อยคำของข้อความสรุปเป็นฉบับร่าง รอทีมแพทย์ตรวจ — ใช้เพื่อทดลองเท่านั้น
        </div>
      )}

      {summary.status === "composed" && summary.text ? (
        <>
          <p style={{ whiteSpace: "pre-line", margin: "0 0 var(--sp-3)" }}>{summary.text}</p>
          {/* คำเตือนแสดงคู่ข้อความสรุปทุกครั้ง (FR-26) */}
          {summary.disclaimer && (
            <div className="status-banner" role="note">
              <Icon name="alert" size={15} /> <strong>{summary.disclaimer}</strong>
            </div>
          )}
        </>
      ) : (
        // ประกอบไม่สำเร็จ: แจ้งสถานะ ไม่แสดงข้อความที่ไม่สมบูรณ์ และไม่แสดงคำเตือนลอยๆ
        <p className="text-muted">ไม่มีข้อความสรุปในครั้งนี้ — ผลประเมินด้านบนยังใช้ได้ตามปกติ</p>
      )}
    </div>
  );
}
