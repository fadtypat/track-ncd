export interface StaffBarDatum {
  staff: string;
  visits: number;
}

/** แท่งแนวนอนจำนวนที่ซักประวัติ แยกตามเจ้าหน้าที่ (ตัวเลขกำกับทุกแท่ง) */
export function StaffBarList({ data }: { data: StaffBarDatum[] }) {
  const max = Math.max(1, ...data.map((d) => d.visits));
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "var(--sp-2)" }}>
      {data.map((d) => (
        <li key={d.staff} style={{ display: "grid", gridTemplateColumns: "minmax(96px, 160px) 1fr 48px", alignItems: "center", gap: "var(--sp-3)" }}>
          <span className="text-secondary">{d.staff}</span>
          <span style={{ background: "var(--surface-subtle)", borderRadius: 6, height: 18, overflow: "hidden" }} aria-hidden="true">
            <span style={{ display: "block", height: "100%", width: `${(d.visits / max) * 100}%`, background: "#0F766E", borderRadius: 6 }} />
          </span>
          <strong style={{ textAlign: "right" }}>{d.visits}</strong>
        </li>
      ))}
    </ul>
  );
}
