import { useMemo, useState } from "react";
import { fiscalYearOf, formatThaiMonthShort } from "../lib/formatThaiDate";

export interface MonthlyBarDatum {
  month: string;
  patients: number;
  visits: number;
}

const PATIENT_COLOR = "#0F766E";
const VISIT_COLOR = "#EA580C";

function niceMax(value: number): number {
  if (value <= 5) return 5;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** กราฟเส้นรายเดือน: จำนวนผู้ป่วย (คน) เทียบจำนวนครั้งที่มารับบริการ (ครั้ง) พร้อมตัวกรองปีงบประมาณ (ต.ค. – ก.ย.) */
export function MonthlyLineChart({ data }: { data: MonthlyBarDatum[] }) {
  const years = useMemo(() => [...new Set(data.map((d) => fiscalYearOf(d.month)))].sort((a, b) => b - a), [data]);
  const [picked, setPicked] = useState<number | null>(null);
  const year = picked !== null && years.includes(picked) ? picked : years[0];
  const rows = useMemo(() => data.filter((d) => fiscalYearOf(d.month) === year), [data, year]);

  const width = 640;
  const height = 280;
  const pad = { top: 28, right: 24, bottom: 44, left: 40 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(1, ...rows.flatMap((d) => [d.patients, d.visits])));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  const x = (i: number) => pad.left + (rows.length <= 1 ? plotW / 2 : (plotW * i) / (rows.length - 1));
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;
  const path = (pick: (d: MonthlyBarDatum) => number) => rows.map((d, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(pick(d))}`).join(" ");
  const summary = rows.map((d) => `${formatThaiMonthShort(d.month)} ${d.patients} คน ${d.visits} ครั้ง`).join(", ");

  const firstMonth = `${year - 543 - 1}-10`;
  const label = `ปีงบประมาณ ${year} (${formatThaiMonthShort(firstMonth)} – ${formatThaiMonthShort(`${year - 543}-09`)})`;

  return (
    <div className="chart-panel" style={{ alignItems: "stretch" }}>
      <label style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)", marginBottom: "var(--sp-2)" }}>
        <span className="field-label" style={{ margin: 0 }}>ปีงบประมาณ</span>
        <select className="input" style={{ width: "auto", minWidth: 180 }} value={year} onChange={(e) => setPicked(Number(e.target.value))}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y} ({formatThaiMonthShort(`${y - 543 - 1}-10`)} – {formatThaiMonthShort(`${y - 543}-09`)})
            </option>
          ))}
        </select>
      </label>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label} จำนวนผู้ป่วยและจำนวนครั้งรายเดือน: ${summary}`} style={{ width: "100%", height: "auto" }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="#E2E8F0" strokeWidth={1} />
            <text x={pad.left - 6} y={y(t) + 4} textAnchor="end" fontSize={12} fill="#475569">
              {t}
            </text>
          </g>
        ))}
        <path d={path((d) => d.visits)} fill="none" stroke={VISIT_COLOR} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        <path d={path((d) => d.patients)} fill="none" stroke={PATIENT_COLOR} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {rows.map((d, i) => (
          <g key={d.month}>
            <circle cx={x(i)} cy={y(d.visits)} r={4} fill="#fff" stroke={VISIT_COLOR} strokeWidth={2} />
            <circle cx={x(i)} cy={y(d.patients)} r={4} fill="#fff" stroke={PATIENT_COLOR} strokeWidth={2} />
            <text x={x(i)} y={y(d.visits) - 9} textAnchor="middle" fontSize={12} fontWeight={600} fill="#C2410C">
              {d.visits}
            </text>
            {d.patients !== d.visits && (
              <text x={x(i)} y={y(d.patients) + 18} textAnchor="middle" fontSize={12} fontWeight={600} fill={PATIENT_COLOR}>
                {d.patients}
              </text>
            )}
            <text x={x(i)} y={height - pad.bottom + 20} textAnchor="middle" fontSize={12} fill="#334155">
              {formatThaiMonthShort(d.month)}
            </text>
          </g>
        ))}
      </svg>
      <div className="chart-legend" style={{ display: "flex", gap: "var(--sp-4)", justifyContent: "center", flexWrap: "wrap" }}>
        <span>
          <span style={{ display: "inline-block", width: 14, height: 3, borderRadius: 2, background: PATIENT_COLOR, marginRight: 6, verticalAlign: "middle" }} />
          จำนวนผู้ป่วย (คน)
        </span>
        <span>
          <span style={{ display: "inline-block", width: 14, height: 3, borderRadius: 2, background: VISIT_COLOR, marginRight: 6, verticalAlign: "middle" }} />
          จำนวนครั้งที่รับบริการ (ครั้ง)
        </span>
      </div>
    </div>
  );
}
