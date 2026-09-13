interface SparklineProps {
  values: number[];
  tone?: "safe" | "critical" | "neutral";
  width?: number;
  height?: number;
}

const TONE_COLOR: Record<string, string> = {
  safe: "var(--lab-safe)",
  critical: "var(--lab-critical)",
  neutral: "var(--text-tertiary)",
};

/** DESIGN.md § 7.7 — เส้นแนวโน้มจิ๋วใต้ตารางผล lab (ใช้ข้อมูลจริงจากประวัติ visit) */
export function Sparkline({ values, tone = "neutral", width = 90, height = 28 }: SparklineProps) {
  if (values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = width / (values.length - 1);

  const points = values.map((v, i) => {
    const x = i * step;
    const y = height - ((v - min) / range) * height;
    return `${x},${y}`;
  });

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <polyline points={points.join(" ")} fill="none" stroke={TONE_COLOR[tone]} strokeWidth="1.5" />
    </svg>
  );
}
