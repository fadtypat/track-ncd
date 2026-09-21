export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  data: DonutSlice[];
  size?: number;
  /** 0 = pie chart, >0 = donut chart (ratio ของรัศมีวงใน ต่อรัศมีวงนอก) */
  innerRadiusRatio?: number;
  showLegend?: boolean;
  centerLabel?: string;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(angleRad), y: cy + r * Math.sin(angleRad) };
}

function arcPath(cx: number, cy: number, rOuter: number, rInner: number, startAngle: number, endAngle: number): string {
  const outerStart = polarToCartesian(cx, cy, rOuter, endAngle);
  const outerEnd = polarToCartesian(cx, cy, rOuter, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  if (rInner <= 0) {
    return `M ${cx} ${cy} L ${outerStart.x} ${outerStart.y} A ${rOuter} ${rOuter} 0 ${largeArc} 0 ${outerEnd.x} ${outerEnd.y} Z`;
  }

  const innerStart = polarToCartesian(cx, cy, rInner, startAngle);
  const innerEnd = polarToCartesian(cx, cy, rInner, endAngle);
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 0 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerStart.x} ${innerStart.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 1 ${innerEnd.x} ${innerEnd.y}`,
    "Z",
  ].join(" ");
}

/** DESIGN.md § 7.5 — Chart panel (Donut/Pie) */
export function DonutChart({ data, size = 180, innerRadiusRatio = 0.6, showLegend = true, centerLabel }: DonutChartProps) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size / 2;
  const rInner = rOuter * innerRadiusRatio;

  let cursor = 0;
  const slices = data
    .filter((d) => d.value > 0)
    .map((d) => {
      const startAngle = (cursor / total) * 360;
      cursor += d.value;
      const endAngle = (cursor / total) * 360;
      return { ...d, path: arcPath(cx, cy, rOuter, rInner, startAngle, endAngle) };
    });

  return (
    <div className="chart-panel">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {total === 0 ? (
          <circle cx={cx} cy={cy} r={rOuter} fill="var(--surface-subtle)" />
        ) : (
          slices.map((s) => <path key={s.label} d={s.path} fill={s.color} />)
        )}
        {centerLabel && innerRadiusRatio > 0 && (
          <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fontSize="14" fontWeight="700" fill="var(--text-primary)">
            {centerLabel}
          </text>
        )}
      </svg>
      {showLegend && (
        <div className="chart-legend">
          {data.map((d) => (
            <span className="legend-item" key={d.label}>
              <span className="legend-dot" style={{ background: d.color }} />
              {d.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
