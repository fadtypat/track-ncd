/** ป้ายกำกับ "ตัวอย่าง" สำหรับองค์ประกอบที่ไม่มีข้อมูลจริงรองรับ — DESIGN.md § 7.4/§7.8 (บังคับกำกับเสมอ) */
export function MockBadge({ inline }: { inline?: boolean }) {
  return <span className={inline ? "mock-badge-inline" : "mock-badge"}>ตัวอย่าง</span>;
}
