export interface RadarAxis {
  label: string;
  /** 0-100 */
  value: number;
}

interface RadarChartProps {
  axes: RadarAxis[];
  size?: number;
  color?: string;
}

function pointOnAxis(cx: number, cy: number, r: number, index: number, total: number) {
  const angle = (Math.PI * 2 * index) / total - Math.PI / 2;
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}

/** DESIGN.md § 7.6 — Radar chart ปัจจัยเสี่ยงรายกลุ่มโรค (ค่าคำนวณจริงจาก OP-07 ไม่ใช่ mock) */
export function RadarChart({ axes, size = 220, color = "var(--risk-violet)" }: RadarChartProps) {
  if (axes.length < 3) {
    return <p className="text-muted">ต้องมีอย่างน้อย 3 กลุ่มโรคที่มีผลวิเคราะห์จึงจะแสดง radar chart ได้</p>;
  }

  const cx = size / 2;
  const cy = size / 2;
  const rMax = size / 2 - 28;
  const rings = [0.25, 0.5, 0.75, 1];

  const dataPoints = axes.map((a, i) => pointOnAxis(cx, cy, (a.value / 100) * rMax, i, axes.length));
  const dataPath = dataPoints.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {rings.map((ratio) => {
        const ringPoints = axes.map((_, i) => pointOnAxis(cx, cy, ratio * rMax, i, axes.length));
        return (
          <polygon
            key={ratio}
            points={ringPoints.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke="var(--border)"
            strokeWidth="1"
          />
        );
      })}
      {axes.map((a, i) => {
        const edge = pointOnAxis(cx, cy, rMax, i, axes.length);
        const labelPoint = pointOnAxis(cx, cy, rMax + 16, i, axes.length);
        return (
          <g key={a.label}>
            <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="var(--border)" strokeWidth="1" />
            <text
              x={labelPoint.x}
              y={labelPoint.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="10"
              fill="var(--text-secondary)"
            >
              {a.label}
            </text>
          </g>
        );
      })}
      <polygon points={dataPath} fill={color} fillOpacity="0.25" stroke={color} strokeWidth="2" />
      {dataPoints.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3" fill={color} />
      ))}
    </svg>
  );
}
