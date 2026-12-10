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
