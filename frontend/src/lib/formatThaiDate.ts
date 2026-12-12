const THAI_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** แปลงวันที่ "YYYY-MM-DD" (ค.ศ.) เป็น "วัน เดือน ปี" แบบพุทธศักราช เช่น 2026-11-30 → 30 พ.ย. 2569 */
export function formatThaiDate(date: string | null | undefined): string {
  if (!date) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!m) return date;
  const month = THAI_MONTHS[Number(m[2]) - 1];
  if (!month) return date;
  return `${Number(m[3])} ${month} ${Number(m[1]) + 543}`;
}

export const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

/** แปลงเดือน "YYYY-MM" (ค.ศ.) เป็น "เดือนย่อ ปี พ.ศ." เช่น 2026-11 → พ.ย. 2569 */
export function formatThaiMonth(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  const name = THAI_MONTHS[Number(m[2]) - 1];
  return name ? `${name} ${Number(m[1]) + 543}` : month;
}

/** เดือนแบบย่อติดปี พ.ศ. 2 หลัก เช่น 2025-10 → ต.ค.68, 2026-06 → มิ.ย.69 */
export function formatThaiMonthShort(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  const name = THAI_MONTHS[Number(m[2]) - 1];
  return name ? `${name}${String((Number(m[1]) + 543) % 100).padStart(2, "0")}` : month;
}

/** ปีงบประมาณ (พ.ศ.) ของเดือน "YYYY-MM" — ปีงบประมาณเริ่ม ต.ค. สิ้นสุด ก.ย. เช่น 2025-10 → 2569, 2026-09 → 2569 */
export function fiscalYearOf(month: string): number {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return (m >= 10 ? y + 1 : y) + 543;
}
