import type { LabHistoryVisit as VisitDetail } from "../api/types";
import { classifyLabValue, type LabTone } from "./labRange";

export interface LabTrendCell {
  vn: string;
  value: string | null;
  numeric: number | null;
  tone: LabTone;
}

export interface LabTrendRow {
  itemCode: string;
  name: string;
  unit: string | null;
  normalRange: string | null;
  /** เรียงลำดับเดียวกับ visits ที่ส่งเข้ามา (ปกติล่าสุด → เก่าสุด) */
  cells: LabTrendCell[];
}

/** ตารางแนวโน้มผล lab ข้ามหลาย visit — สร้างจากข้อมูลจริงของ patient.visits ทั้งหมด (ไม่ใช่ mock) */
export function buildLabTrendRows(visits: VisitDetail[]): LabTrendRow[] {
  const order: string[] = [];
  const rowsByCode = new Map<string, LabTrendRow>();

  for (const visit of visits) {
    for (const lab of visit.labResults) {
      if (!rowsByCode.has(lab.itemCode)) {
        rowsByCode.set(lab.itemCode, { itemCode: lab.itemCode, name: lab.name, unit: lab.unit, normalRange: lab.normalRange, cells: [] });
        order.push(lab.itemCode);
      }
    }
  }

  for (const row of rowsByCode.values()) {
    for (const visit of visits) {
      const lab = visit.labResults.find((l) => l.itemCode === row.itemCode);
      const numeric = lab ? Number(lab.value.replace(/,/g, "")) : NaN;
      row.cells.push({
        vn: visit.vn,
        value: lab?.value ?? null,
        numeric: Number.isNaN(numeric) ? null : numeric,
        tone: lab ? classifyLabValue(lab.value, lab.normalRange) : "neutral",
      });
    }
  }

  return order.map((code) => rowsByCode.get(code)!);
}

/** "↑"/"↓"/"→" เทียบค่าล่าสุด (index 0) กับค่ารองล่าสุด (index 1) — ไม่สื่อความหมายดี/แย่ (ดู
 * DESIGN.md §2.1.1 ที่ระบุว่าทิศทาง "ดี/แย่" ต่อพารามิเตอร์ต้อง map แยกที่ยังไม่มีการตัดสินใจนี้ในระบบ) */
export function trendArrow(cells: LabTrendCell[]): string {
  const latest = cells[0]?.numeric;
  const previous = cells[1]?.numeric;
  if (latest === null || latest === undefined || previous === null || previous === undefined) return "";
  if (latest > previous) return "↑";
  if (latest < previous) return "↓";
  return "→";
}
