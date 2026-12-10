import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ข้อมูลกิจกรรมการรับบริการสำหรับหน้า Dashboard ตามช่วงวันที่ที่เลือก
 *  - monthly      : จำนวนผู้ป่วย (คน) และจำนวนครั้งที่มารับบริการ (visit) รายเดือน — จาก vn_stat
 *  - staffHistory : จำนวน visit ที่ซักประวัติ แยกตามเจ้าหน้าที่ผู้ซักประวัติ (screen_doctor.staff ของ HOSxP = ผู้ส่งผู้ป่วยเข้าห้องตรวจ
 *                   หลังซักประวัติ) เฉพาะผู้ป่วยที่รับบริการที่ depcode 045 — screen_staff_visit เก็บ 1 แถวต่อ visit และ
 *                   ชื่อ/รหัสเจ้าหน้าที่ถูกแทนด้วยรหัสสมมติแล้วตอน import
 *  - visits       : รายชื่อผู้ป่วยตามการมารับบริการ พร้อมวันที่สั่งฟอร์มแล็บ "ตรวจสุขภาพ" (lab_checkup_form)
 */

export const HISTORY_DEPCODE = "045";

/** รหัสรายการแล็บ HbA1c (ตรงกับ LAB_CODE.hba1c ใน hosxpPatients.repository) */
const HBA1C_ITEM_CODE = "185";

export interface MonthlyActivity {
  /** YYYY-MM (ค.ศ.) */
  month: string;
  patients: number;
  visits: number;
}

export interface StaffHistoryCount {
  staff: string;
  visits: number;
}

export interface Hba1cPoint {
  date: string;
  value: string;
}

export interface ServiceVisit {
  vn: string;
  hn: string;
  fullName: string;
  clinics: string[];
  visitDate: string;
  /** วันที่สั่งฟอร์มแล็บ "ตรวจสุขภาพ" ใน visit นี้ (null = ไม่ได้สั่ง) */
  checkupDate: string | null;
  checkupForm: string | null;
  /** ผล HbA1c ครั้งล่าสุดของผู้ป่วย (ทุก visit ไม่จำกัดช่วงวันที่) */
  hba1cLatest: Hba1cPoint | null;
  /** ผล HbA1c ครั้งก่อนหน้าครั้งล่าสุด (คนละวันกัน) */
  hba1cPrevious: Hba1cPoint | null;
}

export interface DashboardActivity {
  from: string;
  to: string;
  historyDepcode: string;
  monthly: MonthlyActivity[];
  staffHistory: StaffHistoryCount[];
  visits: ServiceVisit[];
}

/** รายการเดือน YYYY-MM ตั้งแต่เดือนของ from ถึงเดือนของ to (รวมเดือนที่ไม่มีข้อมูล เพื่อให้แกนกราฟต่อเนื่อง) */
function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const endY = Number(to.slice(0, 4));
  const endM = Number(to.slice(5, 7));
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export async function getDashboardActivity(from: string, to: string): Promise<DashboardActivity> {
  const [monthRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT DATE_FORMAT(vstdate, '%Y-%m') AS ym, COUNT(*) AS visits, COUNT(DISTINCT hn) AS patients
       FROM vn_stat WHERE vstdate BETWEEN ? AND ? GROUP BY ym`,
    [from, to]
  );
  const byMonth = new Map(monthRows.map((r) => [r.ym as string, r]));
  const monthly = monthsBetween(from, to).map((month): MonthlyActivity => {
    const r = byMonth.get(month);
    return { month, patients: r ? Number(r.patients) : 0, visits: r ? Number(r.visits) : 0 };
  });

  const [staffRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT staff, COUNT(*) AS visits FROM screen_staff_visit
      WHERE depcode = ? AND vstdate BETWEEN ? AND ?
      GROUP BY staff ORDER BY visits DESC, staff`,
    [HISTORY_DEPCODE, from, to]
  );
  const staffHistory = staffRows.map((r): StaffHistoryCount => ({ staff: r.staff ?? "ไม่ระบุ", visits: Number(r.visits) }));

  const [visitRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT v.vn, v.hn, v.vstdate, p.pname, p.fname, p.lname
       FROM vn_stat v LEFT JOIN patient p ON p.hn = v.hn
      WHERE v.vstdate BETWEEN ? AND ?
      ORDER BY v.vstdate DESC, v.hn`,
    [from, to]
  );

  const vns = visitRows.map((r) => r.vn as string);
  const hns = [...new Set(visitRows.map((r) => r.hn as string))];
  const checkupByVn = new Map<string, { date: string | null; form: string }>();
  const clinicsByHn = new Map<string, string[]>();
  const hba1cByHn = new Map<string, Hba1cPoint[]>();
  if (vns.length > 0) {
    const [checkupRows] = await mysqlPool.query<RowDataPacket[]>(
      "SELECT vn, MIN(order_date) AS order_date, MIN(form_name) AS form_name FROM lab_checkup_form WHERE vn IN (?) GROUP BY vn",
      [vns]
    );
    checkupRows.forEach((r) => checkupByVn.set(r.vn, { date: (r.order_date as string | null) ?? null, form: r.form_name }));

    const [hbRows] = await mysqlPool.query<RowDataPacket[]>(
      `SELECT h.hn, h.order_date, lo.lab_order_result AS result
         FROM lab_head h JOIN lab_order lo ON lo.lab_order_number = h.lab_order_number
        WHERE h.hn IN (?) AND lo.lab_items_code = ? AND lo.lab_order_result <> '' AND h.order_date IS NOT NULL
        ORDER BY h.order_date DESC`,
      [hns, HBA1C_ITEM_CODE]
    );
    hbRows.forEach((r) => {
      const list = hba1cByHn.get(r.hn) ?? [];
      // เก็บเฉพาะวันที่ไม่ซ้ำ (ผลแรกของวันนั้น) เพียง 2 ครั้งล่าสุด
      if (list.length < 2 && !list.some((p) => p.date === r.order_date)) list.push({ date: r.order_date, value: String(r.result) });
      hba1cByHn.set(r.hn, list);
    });

    const [clinicRows] = await mysqlPool.query<RowDataPacket[]>(
      "SELECT m.hn, c.name FROM clinic_member m JOIN clinic c ON c.clinic = m.clinic WHERE m.hn IN (?)",
      [hns]
    );
    clinicRows.forEach((r) => {
      const list = clinicsByHn.get(r.hn) ?? [];
      if (!list.includes(r.name)) list.push(r.name);
      clinicsByHn.set(r.hn, list);
    });
  }

  const visits = visitRows.map((r): ServiceVisit => {
    const checkup = checkupByVn.get(r.vn);
    return {
      vn: r.vn,
      hn: r.hn,
      fullName: [r.pname, r.fname, r.lname].filter((x) => typeof x === "string" && x).join(" "),
      clinics: clinicsByHn.get(r.hn) ?? [],
      visitDate: r.vstdate,
      checkupDate: checkup?.date ?? null,
      checkupForm: checkup?.form ?? null,
      hba1cLatest: hba1cByHn.get(r.hn)?.[0] ?? null,
      hba1cPrevious: hba1cByHn.get(r.hn)?.[1] ?? null,
    };
  });

  return { from, to, historyDepcode: HISTORY_DEPCODE, monthly, staffHistory, visits };
}

/** สถานะที่ถือว่า "รักษาอยู่" ในตาราง clinic_member_status ของ HOSxP (03-ยังรักษาอยู่) */
const TREATING_STATUS_ID = 3;

/** สถานะ 02-ตาย — ไม่นับรวมในสรุปผู้ป่วยโรคเรื้อรัง */
const DECEASED_STATUS_ID = 2;

export interface ChronicDiseaseStatus {
  clinic: string;
  name: string;
  total: number;
  treating: number;
  /** สถานะอื่นที่ไม่ใช่รักษาอยู่ เช่น หาย ตาย ส่งต่อ */
  others: { status: string; count: number }[];
}

export interface ChronicStatusSummary {
  /** จำนวนผู้ป่วยไม่ซ้ำคนที่ขึ้นทะเบียนโรคเรื้อรังอย่างน้อย 1 โรค */
  totalPatients: number;
  /** จำนวนผู้ป่วยไม่ซ้ำคนที่ยังรักษาอยู่ในอย่างน้อย 1 โรค */
  treatingPatients: number;
  diseases: ChronicDiseaseStatus[];
}

/** ผู้ป่วยโรคเรื้อรังทั้งหมด (clinic_member) แยกตามโรค และสถานะการรักษา — ไม่นับผู้ที่เสียชีวิต และไม่ขึ้นกับช่วงวันที่ */
export async function getChronicStatusSummary(): Promise<ChronicStatusSummary> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT m.clinic, c.name AS clinic_name, m.hn, m.clinic_member_status_id AS sid, s.name AS status_name
       FROM clinic_member m
       JOIN clinic c ON c.clinic = m.clinic
       LEFT JOIN clinic_member_status s ON s.clinic_member_status_id = m.clinic_member_status_id
      WHERE m.clinic_member_status_id IS NULL OR m.clinic_member_status_id <> ?
      ORDER BY m.clinic`,
    [DECEASED_STATUS_ID]
  );
  const byClinic = new Map<string, ChronicDiseaseStatus>();
  const all = new Set<string>();
  const treating = new Set<string>();
  for (const r of rows) {
    const entry: ChronicDiseaseStatus = byClinic.get(r.clinic) ?? { clinic: r.clinic, name: r.clinic_name, total: 0, treating: 0, others: [] };
    entry.total += 1;
    all.add(r.hn);
    if (Number(r.sid) === TREATING_STATUS_ID) {
      entry.treating += 1;
      treating.add(r.hn);
    } else {
      const status = (r.status_name as string | null)?.replace(/^\d+-/, "") ?? "ไม่ระบุ";
      const found = entry.others.find((o) => o.status === status);
      if (found) found.count += 1;
      else entry.others.push({ status, count: 1 });
    }
    byClinic.set(r.clinic, entry);
  }
  return { totalPatients: all.size, treatingPatients: treating.size, diseases: [...byClinic.values()] };
}
