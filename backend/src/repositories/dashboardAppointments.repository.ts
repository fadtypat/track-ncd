import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * สถานะการมาตามนัดของนัดหมาย 1 รายการ (ตาราง oapp) เทียบกับ visit จริงครั้งแรกหลังวันที่ออกนัด (vn_stat)
 * - on_time  : มาตรงวันนัด
 * - early    : มาก่อนวันนัด
 * - late     : มาหลังวันนัด
 * - upcoming : ยังไม่ถึงวันนัดและยังไม่มี visit ใหม่
 * - missed   : เลยวันนัดแล้วและไม่มี visit ใหม่เลย
 */
export type AppointmentStatus = "on_time" | "early" | "late" | "upcoming" | "missed";

export interface DashboardAppointment {
  hn: string;
  fullName: string;
  clinics: string[];
  appointmentDate: string;
  madeDate: string | null;
  actualDate: string | null;
  actualVn: string | null;
  /** วันที่มาจริง − วันนัด (ติดลบ = มาก่อนนัด, บวก = มาหลังนัด) */
  daysDiff: number | null;
  status: AppointmentStatus;
}

export interface DashboardSummary {
  from: string;
  to: string;
  today: string;
  totalPatients: number;
  counts: Record<AppointmentStatus, number>;
  appointments: DashboardAppointment[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return toDateString(d);
}

function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

export function isValidDate(value: unknown): value is string {
  return typeof value === "string" && DATE_RE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** จัดสถานะการมาตามนัดจากวันนัดและวันที่มาจริงครั้งแรกหลังออกนัด (ใช้ร่วมกันทั้ง Dashboard และหน้าผู้ป่วย) */
export function classifyAppointment(
  appointmentDate: string,
  actualDate: string | null,
  today: string
): { status: AppointmentStatus; daysDiff: number | null } {
  if (actualDate) {
    const daysDiff = diffDays(actualDate, appointmentDate);
    return { status: daysDiff === 0 ? "on_time" : daysDiff < 0 ? "early" : "late", daysDiff };
  }
  return { status: appointmentDate >= today ? "upcoming" : "missed", daysDiff: null };
}

export interface PatientAppointment {
  appointmentDate: string;
  madeDate: string | null;
  actualDate: string | null;
  actualVn: string | null;
  daysDiff: number | null;
  status: AppointmentStatus;
}

/** ประวัติการนัดหมายของผู้ป่วย 1 คน (oapp) พร้อมสถานะการมาตามนัด — ใหม่สุดก่อน */
export async function listPatientAppointments(hn: string): Promise<PatientAppointment[]> {
  const today = toDateString(new Date());
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT a.vstdate AS made_date, a.nextdate,
            (SELECT MIN(v.vstdate) FROM vn_stat v WHERE v.hn = a.hn AND v.vstdate > a.vstdate) AS actual_date
       FROM oapp a WHERE a.hn = ? AND a.nextdate IS NOT NULL ORDER BY a.nextdate DESC`,
    [hn]
  );
  const dates = [...new Set(rows.map((r) => r.actual_date as string | null).filter((d): d is string => !!d))];
  const vnByDate = new Map<string, string>();
  if (dates.length > 0) {
    const [vnRows] = await mysqlPool.query<RowDataPacket[]>(
      "SELECT vstdate, MIN(vn) AS vn FROM vn_stat WHERE hn = ? AND vstdate IN (?) GROUP BY vstdate",
      [hn, dates]
    );
    vnRows.forEach((r) => vnByDate.set(r.vstdate, r.vn));
  }
  return rows.map((r): PatientAppointment => {
    const actualDate = (r.actual_date as string | null) ?? null;
    return {
      appointmentDate: r.nextdate,
      madeDate: (r.made_date as string | null) ?? null,
      actualDate,
      actualVn: actualDate ? vnByDate.get(actualDate) ?? null : null,
      ...classifyAppointment(r.nextdate, actualDate, today),
    };
  });
}

export async function getDashboardSummary(fromParam?: string, toParam?: string): Promise<DashboardSummary> {
  const today = toDateString(new Date());
  const from = fromParam ?? addDays(today, -90);
  const to = toParam ?? addDays(today, 30);

  const [[totalRow]] = await mysqlPool.query<RowDataPacket[]>("SELECT COUNT(DISTINCT hn) AS n FROM patient");

  // visit จริงครั้งแรกหลังวันที่ออกนัด (ไม่นับ visit ในวันที่ออกนัดเอง)
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT a.oapp_id, a.hn, a.vstdate AS made_date, a.nextdate,
            p.pname, p.fname, p.lname,
            (SELECT MIN(v.vstdate) FROM vn_stat v WHERE v.hn = a.hn AND v.vstdate > a.vstdate) AS actual_date
       FROM oapp a
       LEFT JOIN patient p ON p.hn = a.hn
      WHERE a.nextdate BETWEEN ? AND ?
      ORDER BY a.nextdate DESC, a.hn`,
    [from, to]
  );

  const hns = [...new Set(rows.map((r) => r.hn as string))];
  const clinicsByHn = new Map<string, string[]>();
  const actualVnByKey = new Map<string, string>();
  if (hns.length > 0) {
    const [clinicRows] = await mysqlPool.query<RowDataPacket[]>(
      `SELECT m.hn, c.name FROM clinic_member m JOIN clinic c ON c.clinic = m.clinic WHERE m.hn IN (?)`,
      [hns]
    );
    clinicRows.forEach((r) => {
      const list = clinicsByHn.get(r.hn) ?? [];
      if (!list.includes(r.name)) list.push(r.name);
      clinicsByHn.set(r.hn, list);
    });

    const actualPairs = rows.filter((r) => r.actual_date).map((r) => [r.hn, r.actual_date] as [string, string]);
    if (actualPairs.length > 0) {
      const [vnRows] = await mysqlPool.query<RowDataPacket[]>(
        `SELECT hn, vstdate, MIN(vn) AS vn FROM vn_stat WHERE hn IN (?) AND vstdate IN (?) GROUP BY hn, vstdate`,
        [hns, [...new Set(actualPairs.map((p) => p[1]))]]
      );
      vnRows.forEach((r) => actualVnByKey.set(`${r.hn}|${r.vstdate}`, r.vn));
    }
  }

  const counts: Record<AppointmentStatus, number> = { on_time: 0, early: 0, late: 0, upcoming: 0, missed: 0 };
  const appointments = rows.map((r): DashboardAppointment => {
    const appointmentDate = r.nextdate as string;
    const actualDate = (r.actual_date as string | null) ?? null;
    const { status, daysDiff } = classifyAppointment(appointmentDate, actualDate, today);
    counts[status] += 1;
    return {
      hn: r.hn,
      fullName: [r.pname, r.fname, r.lname].filter((x) => typeof x === "string" && x).join(" "),
      clinics: clinicsByHn.get(r.hn) ?? [],
      appointmentDate,
      madeDate: (r.made_date as string | null) ?? null,
      actualDate,
      actualVn: actualDate ? actualVnByKey.get(`${r.hn}|${actualDate}`) ?? null : null,
      daysDiff,
      status,
    };
  });

  return { from, to, today, totalPatients: Number(totalRow.n), counts, appointments };
}
