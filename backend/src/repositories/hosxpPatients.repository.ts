import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ข้อมูลผู้ป่วย HOSXP อ่านจาก MySQL/MariaDB ในเครื่อง ฐานข้อมูล trackncd (ดู config/mysql.ts):
 *   patient      — ข้อมูลพื้นฐานผู้ป่วย (hn เป็น key)
 *   opdscreen    — 1 แถวต่อ 1 visit (vn): ความดัน น้ำหนัก BMI รอบเอว
 *   vn_stat      — รหัสวินิจฉัย ICD-10 ต่อ visit (pdx + dx0..dx5)
 *   lab_head     — ใบสั่งแล็บ (lab_order_number → vn/hn)
 *   lab_order    — ผลแล็บรายพารามิเตอร์ของใบสั่งนั้น
 *   lab_items    — ชื่อ/หน่วยของรายการแล็บ
 *
 * ต่างจากข้อมูลชุด Firestore เดิม: ฐานข้อมูลนี้ไม่มีส่วนสูง (height) และชื่อแพทย์ผู้ตรวจ (ไม่มีตาราง
 * ovst) — สองฟิลด์นี้จึงเป็น null เสมอ
 */
export interface LabSummaryValue {
  value: string;
  unit: string | null;
  normalRange: string | null;
}

export interface PatientBasic {
  hn: string;
  fullName: string;
  sex: string;
  age: number | null;
  lastVisitDate: string | null;
  diagnosisCodes: string[];
  /** จาก visit ล่าสุดเท่านั้น */
  bpSystolic: number | null;
  bpDiastolic: number | null;
  /** จาก visit ล่าสุดเท่านั้น — จับคู่ด้วยชื่อพารามิเตอร์ (ข้อมูลจริงมีชื่อ lab item ไม่คงที่ เช่น
   * "Blood Glucose (Fasting)" กับ "FBS (Glucometer)" เป็นคนละรหัสแต่ความหมายเดียวกัน) null เมื่อ
   * visit ล่าสุดไม่มีผลตรวจพารามิเตอร์นี้ */
  hba1c: LabSummaryValue | null;
  fbs: LabSummaryValue | null;
}

function computeAge(birthday: unknown): number | null {
  if (typeof birthday !== "string") return null;
  const birth = new Date(birthday);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) age--;
  return age;
}

function mapSex(sex: unknown): string {
  if (sex === "1" || sex === "ชาย") return "ชาย";
  if (sex === "2" || sex === "หญิง") return "หญิง";
  return "ไม่ระบุ";
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

function fullNameOf(row: RowDataPacket): string {
  return [row.pname, row.fname, row.lname]
    .filter((part): part is string => typeof part === "string" && part.length > 0)
    .join(" ");
}

const HBA1C_NAME_PATTERN = /a1c/i;
const FBS_NAME_PATTERN = /(fbs|blood gluc)/i;

/** ORDER BY ที่ใช้จัด visit ใหม่สุดก่อนเสมอ (วันที่ → เวลา → vn เพื่อให้ผลคงที่เมื่อวัน/เวลาซ้ำ) */
const VISIT_ORDER = "o.vstdate DESC, o.vsttime DESC, o.vn DESC";

async function loadLabUnitByCode(): Promise<Map<string, string | null>> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT lab_items_code, lab_items_unit FROM lab_items"
  );
  const map = new Map<string, string | null>();
  rows.forEach((r) => map.set(String(r.lab_items_code), strOrNull(r.lab_items_unit)));
  return map;
}

/** ผลแล็บทั้งหมดของ visit ที่ระบุ จัดกลุ่มตาม vn (เรียงตามเลขใบสั่งแล็บ) */
async function loadLabRowsByVn(vns: string[]): Promise<Map<string, RowDataPacket[]>> {
  const byVn = new Map<string, RowDataPacket[]>();
  if (vns.length === 0) return byVn;
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT h.vn, lo.lab_items_code, lo.lab_items_name_ref, lo.lab_items_normal_value_ref, lo.lab_order_result
       FROM lab_head h
       JOIN lab_order lo ON lo.lab_order_number = h.lab_order_number
      WHERE h.vn IN (?)
      ORDER BY h.lab_order_number, lo.lab_items_code`,
    [vns]
  );
  rows.forEach((r) => {
    const list = byVn.get(r.vn) ?? [];
    list.push(r);
    byVn.set(r.vn, list);
  });
  return byVn;
}

/** รหัสวินิจฉัย (pdx ก่อน แล้วตามด้วย dx0..dx5) ของแต่ละ visit */
async function loadDiagnosisCodesByVn(vns: string[]): Promise<Map<string, string[]>> {
  const byVn = new Map<string, string[]>();
  if (vns.length === 0) return byVn;
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT vn, pdx, dx0, dx1, dx2, dx3, dx4, dx5 FROM vn_stat WHERE vn IN (?)",
    [vns]
  );
  rows.forEach((r) => {
    byVn.set(
      r.vn,
      [r.pdx, r.dx0, r.dx1, r.dx2, r.dx3, r.dx4, r.dx5].filter(
        (code): code is string => typeof code === "string" && code.length > 0
      )
    );
  });
  return byVn;
}

/**
 * รายชื่อผู้ป่วยพื้นฐาน (ไม่มี risk score/badge เต็มรูปแบบ — OP-07 คำนวณต่อ visit เดียว ดู
 * GET /patients/:hn/visits/:vn/risk-assessment) พร้อมรหัสวินิจฉัย ความดันโลหิต HbA1c FBS ของ visit
 * ล่าสุดเพื่อแสดงเป็น mini-stat บนการ์ดรายชื่อ (ไม่กระทบ audit log ตาม NFR-05 เพราะ GET /patients
 * ไม่เคยบันทึก audit log อยู่แล้ว)
 */
export async function listPatientsBasic(): Promise<PatientBasic[]> {
  const [patientRows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT hn, pname, fname, lname, birthday, sex FROM patient"
  );
  const [visitRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT o.vn, o.hn, o.vstdate, o.bps, o.bpd FROM opdscreen o ORDER BY ${VISIT_ORDER}`
  );

  // แถวแรกของแต่ละ hn (เรียงใหม่สุดก่อน) คือ visit ล่าสุด
  const latestVisitByHn = new Map<string, RowDataPacket>();
  visitRows.forEach((v) => {
    if (!latestVisitByHn.has(v.hn)) latestVisitByHn.set(v.hn, v);
  });
  const latestVns = [...latestVisitByHn.values()].map((v) => v.vn as string);

  const [diagnosisByVn, labRowsByVn, labUnitByCode] = await Promise.all([
    loadDiagnosisCodesByVn(latestVns),
    loadLabRowsByVn(latestVns),
    loadLabUnitByCode(),
  ]);

  const patients = patientRows.map((p): PatientBasic => {
    const latestVisit = latestVisitByHn.get(p.hn);

    let hba1c: LabSummaryValue | null = null;
    let fbs: LabSummaryValue | null = null;
    if (latestVisit) {
      (labRowsByVn.get(latestVisit.vn) ?? []).forEach((r) => {
        const name = strOrNull(r.lab_items_name_ref);
        const value = strOrNull(r.lab_order_result);
        if (!name || !value) return;
        const summary: LabSummaryValue = {
          value,
          unit: labUnitByCode.get(String(r.lab_items_code)) ?? null,
          normalRange: strOrNull(r.lab_items_normal_value_ref),
        };
        if (!hba1c && HBA1C_NAME_PATTERN.test(name)) hba1c = summary;
        if (!fbs && FBS_NAME_PATTERN.test(name)) fbs = summary;
      });
    }

    return {
      hn: p.hn,
      fullName: fullNameOf(p),
      sex: mapSex(p.sex),
      age: computeAge(p.birthday),
      lastVisitDate: strOrNull(latestVisit?.vstdate),
      diagnosisCodes: latestVisit ? diagnosisByVn.get(latestVisit.vn) ?? [] : [],
      bpSystolic: numOrNull(latestVisit?.bps),
      bpDiastolic: numOrNull(latestVisit?.bpd),
      hba1c,
      fbs,
    };
  });

  patients.sort((a, b) => (b.lastVisitDate ?? "").localeCompare(a.lastVisitDate ?? ""));
  return patients;
}

export interface VisitLabResult {
  itemCode: string;
  name: string;
  unit: string | null;
  normalRange: string | null;
  value: string;
}

export interface VisitDetail {
  vn: string;
  date: string | null;
  doctor: string | null;
  weight: number | null;
  height: number | null;
  bmi: number | null;
  waist: number | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  diagnosisCodes: string[];
  labResults: VisitLabResult[];
}

export interface PatientDetail {
  hn: string;
  fullName: string;
  sex: string;
  age: number | null;
  drugAllergy: string | null;
  visits: VisitDetail[];
}

/**
 * รายละเอียดผู้ป่วย 1 คน (ตาม HN) พร้อม visit ล่าสุด 3 รายการ + ผลแล็บของแต่ละ visit
 * ไม่มี risk score/badge ในผลลัพธ์นี้ — เรียก OP-07 แยกต่อ visit ที่สนใจ
 * (services/complicationRiskAnalysis.service.ts) แทน
 *
 * ตั้งใจไม่ include cc (และ free-text อื่นของ opdscreen) — พบว่าฟิลด์ free-text เหล่านี้มีชื่อคนจริง
 * ปนอยู่บางแถว แม้ pname/fname/lname จะ anonymize แล้วก็ตาม ผู้ใช้ยืนยันให้ไม่แสดง (PDPA)
 */
export async function getPatientDetail(hn: string): Promise<PatientDetail | null> {
  const [patientRows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT hn, pname, fname, lname, birthday, sex, drugallergy FROM patient WHERE hn = ? LIMIT 1",
    [hn]
  );
  const patient = patientRows[0];
  if (!patient) return null;

  const [visitRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT o.vn, o.vstdate, o.bw, o.bmi, o.waist, o.bps, o.bpd
       FROM opdscreen o WHERE o.hn = ? ORDER BY ${VISIT_ORDER} LIMIT 3`,
    [hn]
  );
  const vns = visitRows.map((v) => v.vn as string);

  const [diagnosisByVn, labRowsByVn, labUnitByCode] = await Promise.all([
    loadDiagnosisCodesByVn(vns),
    loadLabRowsByVn(vns),
    loadLabUnitByCode(),
  ]);

  const visits = visitRows.map((v): VisitDetail => {
    const labResults: VisitLabResult[] = [];
    (labRowsByVn.get(v.vn) ?? []).forEach((r) => {
      const value = strOrNull(r.lab_order_result);
      if (!value) return;
      const itemCode = String(r.lab_items_code);
      labResults.push({
        itemCode,
        name: strOrNull(r.lab_items_name_ref) ?? itemCode,
        unit: labUnitByCode.get(itemCode) ?? null,
        normalRange: strOrNull(r.lab_items_normal_value_ref),
        value,
      });
    });

    return {
      vn: v.vn,
      date: strOrNull(v.vstdate),
      doctor: null,
      weight: numOrNull(v.bw),
      height: null,
      bmi: numOrNull(v.bmi),
      waist: numOrNull(v.waist),
      bpSystolic: numOrNull(v.bps),
      bpDiastolic: numOrNull(v.bpd),
      diagnosisCodes: diagnosisByVn.get(v.vn) ?? [],
      labResults,
    };
  });

  return {
    hn: patient.hn,
    fullName: fullNameOf(patient),
    sex: mapSex(patient.sex),
    age: computeAge(patient.birthday),
    drugAllergy: strOrNull(patient.drugallergy),
    visits,
  };
}

export interface VisitForRiskAnalysis {
  vn: string;
  diagnosisCodes: string[];
  /** เฉพาะผลแล็บที่ parse เป็นตัวเลขได้ — ค่าที่ parse ไม่ได้ (เช่น "Negative", "3+") ไม่ใช้เปรียบเทียบกับ threshold */
  numericLabResultsByName: Map<string, number>;
}

/**
 * ดึง visit เดียว (ตาม HN + รหัส visit) พร้อมรหัสวินิจฉัยและผลแล็บที่เป็นตัวเลข — ใช้โดย OP-07
 * (complication-risk-analysis service) เท่านั้น ต่างจาก getPatientDetail ที่ดึง 3 visit ล่าสุด
 * เพื่อแสดงผลบนหน้าจอ
 */
export async function getVisitForRiskAnalysis(
  hn: string,
  vn: string
): Promise<VisitForRiskAnalysis | null> {
  const [visitRows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT vn FROM opdscreen WHERE hn = ? AND vn = ? LIMIT 1",
    [hn, vn]
  );
  if (visitRows.length === 0) return null;

  const [diagnosisByVn, labRowsByVn] = await Promise.all([
    loadDiagnosisCodesByVn([vn]),
    loadLabRowsByVn([vn]),
  ]);

  const numericLabResultsByName = new Map<string, number>();
  (labRowsByVn.get(vn) ?? []).forEach((r) => {
    const name = strOrNull(r.lab_items_name_ref);
    const rawValue = strOrNull(r.lab_order_result);
    if (!name || !rawValue) return;
    const numericValue = Number(rawValue.replace(/,/g, ""));
    if (Number.isNaN(numericValue)) return;
    if (!numericLabResultsByName.has(name)) numericLabResultsByName.set(name, numericValue);
  });

  return { vn, diagnosisCodes: diagnosisByVn.get(vn) ?? [], numericLabResultsByName };
}

/** รหัส lab_items ใน trackncd ที่ใช้ประเมินเกณฑ์ ncd_* */
export const LAB_CODE = {
  hba1c: ["185"],
  fbs: ["153", "1584"],
  creatinine: ["155"],
  egfr: ["1838"],
  ldl: ["1664"],
  totalCholesterol: ["1661"],
} as const;

export interface DatedValue {
  date: string; // YYYY-MM-DD
  value: number;
}

export interface BpReading {
  date: string;
  vn: string;
  systolic: number | null;
  diastolic: number | null;
}

export interface PatientRiskInputs {
  hn: string;
  age: number | null;
  /** รหัสวินิจฉัยทุก visit ของผู้ป่วย (ตัวพิมพ์ใหญ่ ไม่มีจุด) */
  diagnosisCodes: string[];
  /** ความดันของ visit ล่าสุดก่อน (เรียงใหม่→เก่า) */
  bpReadings: BpReading[];
  /** ผลแล็บเรียงเก่า→ใหม่ แยกตามชนิด */
  labs: Record<keyof typeof LAB_CODE, DatedValue[]>;
}

/**
 * ข้อมูลทั้งประวัติของผู้ป่วย 1 คน สำหรับการประเมินตามเกณฑ์ชุด ncd_* (ใช้ประวัติหลาย visit
 * ไม่ใช่ visit เดียวแบบ OP-07 เดิม เพราะเกณฑ์ใช้ค่าล่าสุด แนวโน้ม และ "เคยมีรหัสโรค")
 */
export async function getPatientRiskInputs(hn: string): Promise<PatientRiskInputs | null> {
  const [patientRows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT hn, birthday FROM patient WHERE hn = ? LIMIT 1",
    [hn]
  );
  if (patientRows.length === 0) return null;

  const [visitRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT o.vn, o.vstdate, o.bps, o.bpd FROM opdscreen o WHERE o.hn = ? ORDER BY ${VISIT_ORDER}`,
    [hn]
  );
  const dateByVn = new Map<string, string>();
  const bpReadings: BpReading[] = [];
  visitRows.forEach((v) => {
    const date = strOrNull(v.vstdate)?.slice(0, 10);
    if (!date) return;
    dateByVn.set(v.vn, date);
    bpReadings.push({ date, vn: v.vn, systolic: numOrNull(v.bps), diastolic: numOrNull(v.bpd) });
  });

  const [dxRows] = await mysqlPool.query<RowDataPacket[]>(
    "SELECT pdx, dx0, dx1, dx2, dx3, dx4, dx5 FROM vn_stat WHERE hn = ?",
    [hn]
  );
  const diagnosisCodes = dxRows.flatMap((r) =>
    [r.pdx, r.dx0, r.dx1, r.dx2, r.dx3, r.dx4, r.dx5]
      .filter((c): c is string => typeof c === "string" && c.length > 0)
      .map((c) => c.replace(/\./g, "").toUpperCase())
  );

  const [labRows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT h.vn, h.order_date, lo.lab_items_code, lo.lab_order_result
       FROM lab_head h JOIN lab_order lo ON lo.lab_order_number = h.lab_order_number
      WHERE h.hn = ?`,
    [hn]
  );
  const labs = Object.fromEntries(
    (Object.keys(LAB_CODE) as (keyof typeof LAB_CODE)[]).map((k) => [k, [] as DatedValue[]])
  ) as PatientRiskInputs["labs"];
  labRows.forEach((r) => {
    const raw = strOrNull(r.lab_order_result);
    if (!raw) return;
    const value = Number(raw.replace(/,/g, ""));
    if (Number.isNaN(value)) return;
    const date = strOrNull(r.order_date)?.slice(0, 10) ?? dateByVn.get(r.vn);
    if (!date) return;
    const code = String(r.lab_items_code);
    (Object.keys(LAB_CODE) as (keyof typeof LAB_CODE)[]).forEach((k) => {
      if ((LAB_CODE[k] as readonly string[]).includes(code)) labs[k].push({ date, value });
    });
  });
  Object.values(labs).forEach((list) => list.sort((a, b) => a.date.localeCompare(b.date)));

  return { hn, age: computeAge(patientRows[0].birthday), diagnosisCodes, bpReadings, labs };
}
