import type { ChronicStatusSummary } from "../api/types";
import { clinicShortName } from "../lib/clinicShortName";

const TREATING_COLOR = "#4F46E5";
const OTHER_COLOR = "#CBD5E1";

/** ผู้ป่วยโรคเรื้อรังทั้งหมดแยกตามโรค พร้อมสัดส่วนที่ยังรักษาอยู่ */
export function ChronicStatusCard({ data }: { data: ChronicStatusSummary }) {
  return (
    <div>
      <div style={{ display: "flex", gap: "var(--sp-5)", flexWrap: "wrap", marginBottom: "var(--sp-4)" }}>
        <div>
          <div className="text-muted">ผู้ป่วยโรคเรื้อรังทั้งหมด (ไม่ซ้ำคน)</div>
          <strong style={{ fontSize: "var(--text-data-value-lg)" }}>{data.totalPatients} คน</strong>
        </div>
        <div>
          <div className="text-muted">ยังรักษาอยู่</div>
          <strong style={{ fontSize: "var(--text-data-value-lg)", color: TREATING_COLOR }}>{data.treatingPatients} คน</strong>
        </div>
      </div>

      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "var(--sp-4)" }}>
        {data.diseases.map((d) => {
          const other = d.total - d.treating;
          return (
            <li key={d.clinic}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "var(--sp-2)" }}>
                <strong>
                  {clinicShortName(d.name)} <span className="text-muted">{d.name.replace(/^\d+-/, "")}</span>
                </strong>
                <span>
                  ทั้งหมด <strong>{d.total}</strong> คน
                </span>
              </div>
              <div
                role="img"
                aria-label={`${d.name}: รักษาอยู่ ${d.treating} คน อื่นๆ ${other} คน จากทั้งหมด ${d.total} คน`}
                style={{ display: "flex", height: 18, borderRadius: 6, overflow: "hidden", background: "var(--surface-subtle)", margin: "6px 0" }}
              >
                <span style={{ width: `${d.total ? (d.treating / d.total) * 100 : 0}%`, background: TREATING_COLOR }} />
                <span style={{ width: `${d.total ? (other / d.total) * 100 : 0}%`, background: OTHER_COLOR }} />
              </div>
              <div className="text-muted">
                <span style={{ color: TREATING_COLOR, fontWeight: 600 }}>รักษาอยู่ {d.treating}</span>
                {d.others.map((o) => ` · ${o.status} ${o.count}`)}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-muted" style={{ marginTop: "var(--sp-3)" }}>
        ผู้ป่วย 1 คนขึ้นทะเบียนได้หลายโรค จึงรวมรายโรคแล้วอาจมากกว่าจำนวนผู้ป่วยไม่ซ้ำคน · ไม่นับผู้ที่เสียชีวิต
      </p>
    </div>
  );
}
