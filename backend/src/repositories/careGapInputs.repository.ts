import type { RowDataPacket } from "mysql2";
import { hosxpPool } from "../config/mysql";
import { getPatientRiskInputs } from "./hosxpPatients.repository";
import {
  APPOINTMENT_GRACE_DAYS,
  CareGapInput,
  DrugClass,
  classifyDrug,
} from "../services/careGapAssessment.service";

/** รหัสแล็บ Urine Microalbumin (lab_items_code 199, หน่วย mg/L) — ไม่ใช่ UACR (mg/g) */
const URINE_MICROALBUMIN_CODE = "199";
const DAY = 86400000;

const dateOnly = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};

/**
 * รวมข้อมูลที่ใช้ประเมิน care gap ของผู้ป่วย 1 คน (อ่านอย่างเดียว) — ใช้ข้อมูลเดิมจาก getPatientRiskInputs
 * (แล็บ/วินิจฉัย/ผลคัดกรอง/วันที่ visit) แล้วเพิ่มส่วนที่ต้องดึงต่างหาก: Urine Microalbumin, ยา, นัดหมาย
 * @returns null เมื่อไม่พบผู้ป่วย
 */
export async function getCareGapInputs(hn: string, asOf: string): Promise<CareGapInput | null> {
  const base = await getPatientRiskInputs(hn);
  if (!base) return null;

  const [microRows] = await hosxpPool.query<RowDataPacket[]>(
    `SELECT h.order_date, lo.lab_order_result
       FROM lab_head h JOIN lab_order lo ON lo.lab_order_number = h.lab_order_number
      WHERE h.hn = ? AND lo.lab_items_code = ?`,
    [hn, URINE_MICROALBUMIN_CODE]
  );
  const urineMicroalbuminDates = microRows
    .filter((r) => r.lab_order_result !== null && String(r.lab_order_result).trim() !== "")
    .map((r) => dateOnly(r.order_date))
    .filter((d): d is string => d !== null);

  const [drugRows] = await hosxpPool.query<RowDataPacket[]>(
    `SELECT o.vstdate, d.name, d.generic_name
       FROM opitemrece o JOIN drugitems d ON d.icode = o.icode
      WHERE o.hn = ?`,
    [hn]
  );
  const lastDispensed: Record<DrugClass, string | null> = { statin: null, acei_arb: null, sglt2i: null };
  for (const r of drugRows) {
    const cls = classifyDrug(r.name ?? null, r.generic_name ?? null);
    const date = dateOnly(r.vstdate);
    if (cls && date && date <= asOf && (lastDispensed[cls] === null || date > (lastDispensed[cls] as string))) {
      lastDispensed[cls] = date;
    }
  }

  const [apptRows] = await hosxpPool.query<RowDataPacket[]>("SELECT nextdate FROM oapp WHERE hn = ?", [hn]);
  const visitTimes = base.bpReadings.map((b) => Date.parse(`${b.date}T00:00:00Z`));
  const appointments = apptRows
    .map((r) => dateOnly(r.nextdate))
    .filter((d): d is string => d !== null)
    .map((date) => {
      const t = Date.parse(`${date}T00:00:00Z`);
      return { date, attended: visitTimes.some((v) => Math.abs(v - t) <= APPOINTMENT_GRACE_DAYS * DAY) };
    });

  return {
    hn,
    asOf,
    age: base.age,
    diagnosisCodes: base.diagnosisCodes,
    labs: {
      hba1c: base.labs.hba1c,
      egfr: base.labs.egfr,
      creatinine: base.labs.creatinine,
      ldl: base.labs.ldl,
      totalCholesterol: base.labs.totalCholesterol,
    },
    urineMicroalbuminDates,
    eyeScreenDate: dateOnly(base.eyeScreening?.screenDate),
    footScreenDate: dateOnly(base.footScreening?.screenDate),
    lastDispensed,
    appointments,
  };
}
