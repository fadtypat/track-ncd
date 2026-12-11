import { formatThaiMonth } from "../lib/formatThaiDate";

export interface MonthlyBarDatum {
  month: string;
  patients: number;
  visits: number;
}

interface MonthlyBarChartProps {
  data: MonthlyBarDatum[];
}

const PATIENT_COLOR = "#0F766E";
const VISIT_COLOR = "#10B981";

function niceMax(value: number): number {
  if (value <= 5) return 5;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** กราฟแท่งคู่รายเดือน: จำนวนผู้ป่วย (คน) เทียบจำนวนครั้งที่มารับบริการ (ครั้ง) */
export function MonthlyBarChart({ data }: MonthlyBarChartProps) {
  const width = 640;
  const height = 280;
  const pad = { top: 24, right: 12, bottom: 44, left: 40 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(1, ...data.flatMap((d) => [d.patients, d.visits])));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  const groupW = plotW / Math.max(1, data.length);
  const barW = Math.min(28, groupW / 2 - 4);
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;
  const summary = data.map((d) => `${formatThaiMonth(d.month)} ${d.patients} คน ${d.visits} ครั้ง`).join(", ");

  return (
    <div className="chart-panel" style={{ alignItems: "stretch" }}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`จำนวนผู้ป่วยและจำนวนครั้งรายเดือน: ${summary}`} style={{ width: "100%", height: "auto" }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="#E2E8F0" strokeWidth={1} />
            <text x={pad.left - 6} y={y(t) + 4} textAnchor="end" fontSize={12} fill="#475569">
              {t}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = pad.left + groupW * i + groupW / 2;
          return (
            <g key={d.month}>
              <rect x={cx - barW - 2} y={y(d.patients)} width={barW} height={pad.top + plotH - y(d.patients)} rx={3} fill={PATIENT_COLOR} />
              <rect x={cx + 2} y={y(d.visits)} width={barW} height={pad.top + plotH - y(d.visits)} rx={3} fill={VISIT_COLOR} />
              <text x={cx - barW / 2 - 2} y={y(d.patients) - 5} textAnchor="middle" fontSize={12} fontWeight={600} fill="#0F172A">
                {d.patients}
              </text>
              <text x={cx + barW / 2 + 2} y={y(d.visits) - 5} textAnchor="middle" fontSize={12} fontWeight={600} fill="#0F172A">
                {d.visits}
              </text>
              <text x={cx} y={height - pad.bottom + 20} textAnchor="middle" fontSize={13} fill="#334155">
                {formatThaiMonth(d.month)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="chart-legend" style={{ display: "flex", gap: "var(--sp-4)", justifyContent: "center", flexWrap: "wrap" }}>
        <span>
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: PATIENT_COLOR, marginRight: 6 }} />
          จำนวนผู้ป่วย (คน)
        </span>
        <span>
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: VISIT_COLOR, marginRight: 6 }} />
          จำนวนครั้งที่รับบริการ (ครั้ง)
        </span>
      </div>
    </div>
  );
}
