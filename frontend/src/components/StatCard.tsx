import type { ReactNode } from "react";
import { MockBadge } from "./MockBadge";

interface StatCardProps {
  icon: ReactNode;
  value: ReactNode;
  label: string;
  sublabel?: string;
  accent?: string;
  accentTint?: string;
  mock?: boolean;
}

/** DESIGN.md § 7.4 — การ์ดสรุปตัวเลขแถวบนของ Dashboard */
export function StatCard({ icon, value, label, sublabel, accent, accentTint, mock }: StatCardProps) {
  return (
    <div
      className="stat-card-v4"
      style={
        {
          "--accent": accent,
          "--accent-tint": accentTint,
        } as React.CSSProperties
      }
    >
      {mock && <MockBadge />}
      <div className="stat-icon">{icon}</div>
      <div>
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
        {sublabel && <div className="stat-sublabel">{sublabel}</div>}
      </div>
    </div>
  );
}
