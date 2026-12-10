import { formatThaiDate } from "../lib/formatThaiDate";
import type { EyeScreening, FootScreening, PatientScreenings } from "../api/types";

type Tone = "approved" | "pending" | "revoked" | "neutral";

/** ระดับความรุนแรงของผลตรวจตา (จอประสาทตาเบาหวาน DR) / เท้า (ความเสี่ยงแผล) จากข้อความผลที่ถอดรหัสแล้ว */
function resultTone(result: string | null): Tone {
  if (!result) return "neutral";
  const r = result.toLowerCase();
  if (r.includes("ไม่ได้")) return "neutral";
  if (r.includes("severe") || r.includes("pdr") || r.includes("very high") || r.includes("high") || r.includes("สูง")) return "revoked";
  if (r.includes("mild") || r.includes("moderate") || r.includes("moderrate") || r.includes("ปานกลาง")) return "pending";
  if (r.includes("no dr") || r.includes("low") || r.includes("ต่ำ")) return "approved";
  return "neutral";
}

function ResultPill({ result }: { result: string | null }) {
  if (!result) return <span className="text-muted">-</span>;
  const tone = resultTone(result);
  return (
    <span className={tone === "neutral" ? "status-pill" : `status-pill ${tone}`} style={{ whiteSpace: "nowrap" }}>
      {result}
    </span>
  );
}

const pair = (left: string | null, right: string | null) => (left || right ? `${left ?? "-"} / ${right ?? "-"}` : "-");

function extras(items: (string | null)[]): string {
  const list = items.filter((x): x is string => !!x);
  return list.length > 0 ? list.join(" · ") : "-";
}

function EyeTable({ rows }: { rows: EyeScreening[] }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>วันที่ตรวจ</th>
            <th>วิธีตรวจ</th>
            <th>ตาซ้าย</th>
            <th>ตาขวา</th>
            <th>สายตา (ซ/ข)</th>
            <th>ความดันตา (ซ/ข)</th>
            <th>รายละเอียดเพิ่มเติม</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.vn}-${i}`}>
              <td>{formatThaiDate(r.screenDate)}</td>
              <td>{r.type ?? "-"}</td>
              <td>
                <ResultPill result={r.left} />
              </td>
              <td>
                <ResultPill result={r.right} />
              </td>
              <td>{pair(r.vaLeft, r.vaRight)}</td>
              <td>{pair(r.iopLeft, r.iopRight)}</td>
              <td>{extras([r.macular, r.cataract, r.laser, r.surgery, r.blindness, r.remark])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FootTable({ rows }: { rows: FootScreening[] }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>วันที่ตรวจ</th>
            <th>ความเสี่ยงเท้าซ้าย</th>
            <th>ความเสี่ยงเท้าขวา</th>
            <th>แผล</th>
            <th>ประสาทรับความรู้สึก</th>
            <th>ชีพจร Dorsalis pedis (ซ/ข)</th>
            <th>ประวัติ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.vn}-${i}`}>
              <td>{formatThaiDate(r.screenDate)}</td>
              <td>
                <ResultPill result={r.left} />
              </td>
              <td>
                <ResultPill result={r.right} />
              </td>
              <td>{r.ulcer ?? "-"}</td>
              <td>{r.sensory ?? "-"}</td>
              <td>{pair(r.dorsalisPedisLeft, r.dorsalisPedisRight)}</td>
              <td>{extras([r.historyUlcer, r.historyAmputation, r.remark])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** ผลคัดกรองภาวะแทรกซ้อนทางตาและเท้าของผู้ป่วย (ใหม่สุดก่อน) — แสดงเมื่อมีบันทึก หรือผู้ป่วยเป็นเบาหวานแต่ยังไม่เคยตรวจ */
export function ScreeningPanel({ screenings, isDiabetic }: { screenings: PatientScreenings; isDiabetic: boolean }) {
  const { eye, foot } = screenings;
  if (eye.length === 0 && foot.length === 0 && !isDiabetic) return null;

  return (
    <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
      <h2 className="text-h1">ผลการตรวจตาและเท้า</h2>

      <h3 className="text-h2" style={{ marginTop: "var(--sp-3)" }}>
        👁️ ตรวจจอประสาทตา
      </h3>
      {eye.length === 0 ? <p className="empty-state">ยังไม่มีบันทึกการตรวจตา</p> : <EyeTable rows={eye} />}

      <h3 className="text-h2" style={{ marginTop: "var(--sp-5)" }}>
        🦶 ตรวจเท้า
      </h3>
      {foot.length === 0 ? <p className="empty-state">ยังไม่มีบันทึกการตรวจเท้า</p> : <FootTable rows={foot} />}
    </div>
  );
}
