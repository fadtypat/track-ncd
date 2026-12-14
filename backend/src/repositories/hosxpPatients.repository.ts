import type { RowDataPacket } from "mysql2";
import { hosxpPool } from "../config/mysql";
import { upcrToMgPerG } from "../services/careGapAssessment.service";

/**
 * ข้อมูลผู้ป่วย HOSXP อ่านจาก MySQL/MariaDB ในเครื่อง ฐานข้อมูล trackncd (ดู config/mysql.ts):
 *   patient      — ข้อมูลพื้นฐานผู้ป่วย (hn เป็น key)
 *   opdscreen    — 1 แถวต่อ 1 visit (vn): ความดัน น้ำหนัก BMI รอบเอว
 *   vn_stat      — รหัสวินิจฉัย ICD-10 ต่อ visit (pdx + dx0..dx5)
 *   lab_head     — ใบสั่งแล็บ (lab_order_number → vn/hn)
 *   lab_order    — ผลแล็บรายพารามิเตอร์ของใบสั่งนั้น
 *   lab_items    — ชื่อ/หน่วยของรายการแล็บ
 *
 * ฐานข้อมูลนี้ไม่มีคอลัมน์ส่วนสูงและไม่มีตาราง ovst: ส่วนสูงคำนวณจากน้ำหนักและ BMI ของ visit เดียวกัน
 * (BMI = น้ำหนัก/ส่วนสูง² จึงย้อนกลับได้ — ดู heightFromBmi) ส่วนแพทย์ผู้ตรวจอ่านจาก ovstdiag.doctor
 * (จับคู่ตาราง doctor ได้ก็แสดงชื่อ ไม่ได้ก็แสดงข้อความตามที่บันทึกไว้ เช่น "แพทย์ รพ.")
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
  /** ค่าล่าสุดที่มีของ BP (ตัวบนและตัวล่างจาก visit เดียวกัน) — ไม่จำเป็นต้องเป็น visit ล่าสุด */
  bpSystolic: number | null;
  bpDiastolic: number | null;
  /** วันที่ของค่าล่าสุดแต่ละตัว (null เมื่อไม่มีค่า) */
  bpDate: string | null;
  hba1cDate: string | null;
  fbsDate: string | null;
  /** ค่าล่าสุดที่มีของแต่ละพารามิเตอร์ — จับคู่ด้วยชื่อพารามิเตอร์ (ข้อมูลจริงมีชื่อ lab item ไม่คงที่ เช่น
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

/** จำนวน visit ล่าสุดที่แสดงในประวัติการรักษา และจำนวน visit ที่มีผลแล็บที่ใช้แสดงแนวโน้ม */
const VISIT_HISTORY_COUNT = 5; // นับเฉพาะ visit ที่มีผลตรวจทางห้องปฏิบัติการ
const LAB_HISTORY_COUNT = 5;

function toLabResults(rows: RowDataPacket[], unitByCode: Map<string, string | null>): VisitLabResult[] {
  const labResults: VisitLabResult[] = [];
  rows.forEach((r) => {
    const value = strOrNull(r.lab_order_result);
    if (!value) return;
    const itemCode = String(r.lab_items_code);
    labResults.push({
      itemCode,
      name: strOrNull(r.lab_items_name_ref) ?? itemCode,
      unit: unitByCode.get(itemCode) ?? null,
      normalRange: strOrNull(r.lab_items_normal_value_ref),
      value,
    });
  });
  return labResults;
}

/** visit ล่าสุด N รายการของผู้ป่วยที่มีผลแล็บ (มีค่าผลจริง) พร้อมผลแล็บ — ใหม่สุดก่อน */
async function loadLabHistory(hn: string, unitByCode: Map<string, string | null>): Promise<LabHistoryVisit[]> {
  const [heads] = await hosxpPool.query<RowDataPacket[]>(
    `SELECT h.vn, MAX(h.order_date) AS d
       FROM lab_head h JOIN lab_order lo ON lo.lab_order_number = h.lab_order_number
      WHERE h.hn = ? AND h.vn IS NOT NULL AND h.vn <> ''
        AND lo.lab_order_result IS NOT NULL AND lo.lab_order_result <> ''
      GROUP BY h.vn ORDER BY d DESC, h.vn DESC LIMIT ${LAB_HISTORY_COUNT}`,
    [hn]
  );
  const vns = heads.map((h) => String(h.vn));
  const rowsByVn = await loadLabRowsByVn(vns);
  return heads.map((h) => ({
    vn: String(h.vn),
    date: strOrNull(h.d) ?? (h.d ? String(h.d) : null),
    labResults: toLabResults(rowsByVn.get(String(h.vn)) ?? [], unitByCode),
  }));
}

async function loadLabUnitByCode(): Promise<Map<string, string | null>> {
  const [rows] = await hosxpPool.query<RowDataPacket[]>(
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
  const [rows] = await hosxpPool.query<RowDataPacket[]>(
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
  const [rows] = await hosxpPool.query<RowDataPacket[]>(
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

/** แพทย์ผู้ตรวจต่อ visit จาก ovstdiag.doctor — จับคู่ตาราง doctor (code → name) ได้ใช้ชื่อ ไม่ได้ใช้ข้อความตามที่บันทึก */
async function loadDoctorByVn(vns: string[]): Promise<Map<string, string>> {
  const byVn = new Map<string, string>();
  if (vns.length === 0) return byVn;
  const [rows] = await hosxpPool.query<RowDataPacket[]>(
    `SELECT x.vn, x.doctor, d.name AS doctor_name
       FROM ovstdiag x LEFT JOIN doctor d ON d.code = x.doctor
      WHERE x.vn IN (?) AND x.doctor IS NOT NULL AND x.doctor <> ''`,
    [vns]
  );
  rows.forEach((r) => {
    if (byVn.has(r.vn)) return;
    byVn.set(r.vn, strOrNull(r.doctor_name) ?? String(r.doctor));
  });
  return byVn;
}

/**
 * ส่วนสูง (ซม.) ย้อนจาก BMI = น้ำหนัก(กก.)/ส่วนสูง(ม.)² — คืนค่าเฉพาะเมื่อได้จำนวนเต็มใกล้เคียง (±0.15 ซม.)
 * ถ้าไม่ลงตัวถือว่า BMI ไม่ได้คำนวณจากน้ำหนักนี้ จึงไม่เดา (null)
 */
export function heightFromBmi(weight: number | null, bmi: number | null): number | null {
  if (weight === null || bmi === null || weight <= 0 || bmi <= 0) return null;
  const cm = Math.sqrt(weight / bmi) * 100;
  return Math.abs(cm - Math.round(cm)) <= 0.15 ? Math.round(cm) : null;
}

/** ยาที่สั่งต่อ visit — เฉพาะรายการที่จับคู่ drugitems ได้ (ตัดค่าบริการ/หัตถการออก) */
async function loadMedicationsByVn(vns: string[]): Promise<Map<string, VisitMedication[]>> {
  const byVn = new Map<string, VisitMedication[]>();
  if (vns.length === 0) return byVn;
  const [rows] = await hosxpPool.query<RowDataPacket[]>(
    `SELECT r.vn, r.icode, d.name, d.strength, d.units, CAST(SUM(r.qty) AS DOUBLE) AS qty
       FROM opitemrece r JOIN drugitems d ON d.icode = r.icode
      WHERE r.vn IN (?) GROUP BY r.vn, r.icode, d.name, d.strength, d.units ORDER BY d.name`,
    [vns]
  );
  rows.forEach((r) => {
    const list = byVn.get(r.vn) ?? [];
    list.push({ icode: String(r.icode), name: String(r.name), strength: strOrNull(r.strength), qty: numOrNull(r.qty), units: strOrNull(r.units) });
    byVn.set(r.vn, list);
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
  const [patientRows] = await hosxpPool.query<RowDataPacket[]>(
    "SELECT hn, pname, fname, lname, birthday, sex FROM patient"
  );
  const [visitRows] = await hosxpPool.query<RowDataPacket[]>(
    `SELECT o.vn, o.hn, o.vstdate, o.bps, o.bpd FROM opdscreen o ORDER BY ${VISIT_ORDER}`
  );

  // แถวแรกของแต่ละ hn (เรียงใหม่สุดก่อน) คือ visit ล่าสุด
  const latestVisitByHn = new Map<string, RowDataPacket>();
  visitRows.forEach((v) => {
    if (!latestVisitByHn.has(v.hn)) latestVisitByHn.set(v.hn, v);
  });
  const latestVns = [...latestVisitByHn.values()].map((v) => v.vn as string);

  // visit ของแต่ละ hn เรียงใหม่→เก่า — ใช้หา "ค่าล่าสุดของแต่ละพารามิเตอร์" ซึ่งอาจอยู่คนละ visit กัน
  const visitsByHn = new Map<string, RowDataPacket[]>();
  visitRows.forEach((v) => {
    const list = visitsByHn.get(v.hn);
    if (list) list.push(v);
    else visitsByHn.set(v.hn, [v]);
  });
  const allVns = visitRows.map((v) => v.vn as string);

  const [diagnosisByVn, labRowsByVn, labUnitByCode] = await Promise.all([
    loadDiagnosisCodesByVn(latestVns),
    loadLabRowsByVn(allVns),
    loadLabUnitByCode(),
  ]);

  const patients = patientRows.map((p): PatientBasic => {
    const latestVisit = latestVisitByHn.get(p.hn);

    let hba1c: LabSummaryValue | null = null;
    let fbs: LabSummaryValue | null = null;
    let hba1cDate: string | null = null;
    let fbsDate: string | null = null;
    let bp: RowDataPacket | undefined;
    for (const visit of visitsByHn.get(p.hn) ?? []) {
      if (!bp && numOrNull(visit.bps) !== null && numOrNull(visit.bpd) !== null) bp = visit;
      if (hba1c && fbs && bp) break;
      (labRowsByVn.get(visit.vn) ?? []).forEach((r) => {
        const name = strOrNull(r.lab_items_name_ref);
        const value = strOrNull(r.lab_order_result);
        if (!name || !value) return;
        const summary: LabSummaryValue = {
          value,
          unit: labUnitByCode.get(String(r.lab_items_code)) ?? null,
          normalRange: strOrNull(r.lab_items_normal_value_ref),
        };
        if (!hba1c && HBA1C_NAME_PATTERN.test(name)) {
          hba1c = summary;
          hba1cDate = strOrNull(visit.vstdate);
        }
        if (!fbs && FBS_NAME_PATTERN.test(name)) {
          fbs = summary;
          fbsDate = strOrNull(visit.vstdate);
        }
      });
    }

    return {
      hn: p.hn,
      fullName: fullNameOf(p),
      sex: mapSex(p.sex),
      age: computeAge(p.birthday),
      lastVisitDate: strOrNull(latestVisit?.vstdate),
      diagnosisCodes: latestVisit ? diagnosisByVn.get(latestVisit.vn) ?? [] : [],
      bpSystolic: numOrNull(bp?.bps),
      bpDiastolic: numOrNull(bp?.bpd),
      bpDate: strOrNull(bp?.vstdate),
      hba1cDate,
      fbsDate,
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
  /** ชีพจร (opdscreen.pulse) ครั้ง/นาที */
  pulse: number | null;
  /** อัตราการหายใจ (opdscreen.rr) ครั้ง/นาที */
  respRate: number | null;
  diagnosisCodes: string[];
  labResults: VisitLabResult[];
  /** ยาที่สั่งใน visit นี้ (opitemrece ⨝ drugitems) */
  medications: VisitMedication[];
}

/** ผลแล็บของ visit ที่มีการตรวจแล็บ — ใช้แสดงแนวโน้ม (อาจเป็น visit เก่ากว่า visit ล่าสุดที่แสดงในประวัติการรักษา) */
export interface LabHistoryVisit {
  vn: string;
  date: string | null;
  labResults: VisitLabResult[];
}

export interface VisitMedication {
  icode: string;
  name: string;
  strength: string | null;
  qty: number | null;
  units: string | null;
}

/** ผลตรวจตา (clinicmember_cormobidity_eye_screen) ของการคัดกรองภาวะแทรกซ้อน 1 ครั้ง — ค่าทุกช่องถอดรหัสเป็นข้อความแล้ว */
export interface EyeScreening {
  screenDate: string | null;
  vn: string | null;
  type: string | null;
  left: string | null;
  right: string | null;
  vaLeft: string | null;
  vaRight: string | null;
  iopLeft: string | null;
  iopRight: string | null;
  macular: string | null;
  cataract: string | null;
  laser: string | null;
  surgery: string | null;
  blindness: string | null;
  remark: string | null;
}

/** ผลตรวจเท้า (clinicmember_cormobidity_foot_screen) ของการคัดกรอง 1 ครั้ง */
export interface FootScreening {
  screenDate: string | null;
  vn: string | null;
  left: string | null;
  right: string | null;
  ulcer: string | null;
  historyUlcer: string | null;
  historyAmputation: string | null;
  sensory: string | null;
  dorsalisPedisLeft: string | null;
  dorsalisPedisRight: string | null;
  remark: string | null;
}

export interface PatientScreenings {
  eye: EyeScreening[];
  foot: FootScreening[];
}

export interface PatientDetail {
  hn: string;
  fullName: string;
  sex: string;
  age: number | null;
  drugAllergy: string | null;
  visits: VisitDetail[];
  labHistory: LabHistoryVisit[];
  screenings: PatientScreenings;
}

const SCREENING_LOOKUPS = [
  "dmht_eye_screen_type",
  "dmht_eye_screen_result",
  "dmht_eye_screen_macular",
  "dmht_eye_screen_cataract",
  "dmht_eye_screen_laser",
  "dmht_eye_screen_surgery",
  "dmht_eye_screen_blindness",
  "dmht_foot_screen_result",
  "dmht_foot_screen_ulcer",
  "dmht_foot_screen_history_ulcer",
  "dmht_foot_screen_history_amputation",
  "dmht_foot_screen_sensory",
  "dmht_foot_screen_dorsalis_pedis",
] as const;

/**
 * ผลคัดกรองตา/เท้าของผู้ป่วย (ใหม่สุดก่อน) — ตารางผลเก็บเป็นรหัส จึงถอดรหัสผ่านตาราง lookup dmht_*
 * ถ้าตารางเหล่านี้ยังไม่มีในฐานข้อมูล (ฐานที่ยังไม่นำเข้าข้อมูลคัดกรอง) จะคืนรายการว่างแทนการ error
 */
async function loadScreenings(hn: string): Promise<PatientScreenings> {
  const empty: PatientScreenings = { eye: [], foot: [] };
  try {
    const [screens] = await hosxpPool.query<RowDataPacket[]>(
      `SELECT clinicmember_cormobidity_screen_id AS id, vn, screen_date
         FROM clinicmember_cormobidity_screen WHERE hn = ? ORDER BY screen_date DESC, id DESC`,
      [hn]
    );
    if (screens.length === 0) return empty;
    const ids = screens.map((s) => s.id as number);
    const [eyeRows] = await hosxpPool.query<RowDataPacket[]>(
      "SELECT * FROM clinicmember_cormobidity_eye_screen WHERE clinicmember_cormobidity_screen_id IN (?)",
      [ids]
    );
    const [footRows] = await hosxpPool.query<RowDataPacket[]>(
      "SELECT * FROM clinicmember_cormobidity_foot_screen WHERE clinicmember_cormobidity_screen_id IN (?)",
      [ids]
    );

    const lookups = new Map<string, Map<number, string>>();
    await Promise.all(
      SCREENING_LOOKUPS.map(async (table) => {
        const [rows] = await hosxpPool.query<RowDataPacket[]>(
          `SELECT \`${table}_id\` AS id, \`${table}_name\` AS name FROM \`${table}\``
        );
        lookups.set(table, new Map(rows.map((r) => [Number(r.id), String(r.name)])));
      })
    );
    const name = (table: (typeof SCREENING_LOOKUPS)[number], id: unknown): string | null =>
      id === null || id === undefined ? null : lookups.get(table)?.get(Number(id)) ?? null;
    const joinText = (...parts: unknown[]) => {
      const text = parts.map(strOrNull).filter((p): p is string => !!p).join(" · ");
      return text || null;
    };

    const eyeByScreen = new Map(eyeRows.map((r) => [r.clinicmember_cormobidity_screen_id as number, r]));
    const footByScreen = new Map(footRows.map((r) => [r.clinicmember_cormobidity_screen_id as number, r]));
    const result: PatientScreenings = { eye: [], foot: [] };
    for (const s of screens) {
      const e = eyeByScreen.get(s.id);
      if (e && (e.dmht_eye_screen_result_left_id !== null || e.dmht_eye_screen_result_right_id !== null)) {
        result.eye.push({
          screenDate: strOrNull(s.screen_date),
          vn: strOrNull(s.vn),
          type: name("dmht_eye_screen_type", e.dmht_eye_screen_type_id),
          left: name("dmht_eye_screen_result", e.dmht_eye_screen_result_left_id),
          right: name("dmht_eye_screen_result", e.dmht_eye_screen_result_right_id),
          vaLeft: strOrNull(e.va_left_text),
          vaRight: strOrNull(e.va_right_text),
          iopLeft: strOrNull(e.iop_left_text),
          iopRight: strOrNull(e.iop_right_text),
          macular: name("dmht_eye_screen_macular", e.dmht_eye_screen_macular_id),
          cataract: name("dmht_eye_screen_cataract", e.dmht_eye_screen_cataract_id),
          laser: name("dmht_eye_screen_laser", e.dmht_eye_screen_laser_id),
          surgery: name("dmht_eye_screen_surgery", e.dmht_eye_screen_surgery_id),
          blindness: name("dmht_eye_screen_blindness", e.dmht_eye_screen_blindness_id),
          remark: joinText(e.treatment_text, e.remark_text),
        });
      }
      const f = footByScreen.get(s.id);
      if (f && (f.dmht_foot_screen_result_left_id !== null || f.dmht_foot_screen_result_right_id !== null)) {
        result.foot.push({
          screenDate: strOrNull(s.screen_date),
          vn: strOrNull(s.vn),
          left: name("dmht_foot_screen_result", f.dmht_foot_screen_result_left_id),
          right: name("dmht_foot_screen_result", f.dmht_foot_screen_result_right_id),
          ulcer: name("dmht_foot_screen_ulcer", f.dmht_foot_screen_ulcer_id),
          historyUlcer: name("dmht_foot_screen_history_ulcer", f.dmht_foot_screen_history_ulcer_id),
          historyAmputation: name("dmht_foot_screen_history_amputation", f.dmht_foot_screen_history_amputation_id),
          sensory: name("dmht_foot_screen_sensory", f.dmht_foot_screen_sensory_id),
          dorsalisPedisLeft: name("dmht_foot_screen_dorsalis_pedis", f.dmht_foot_screen_dorsalis_pedis_left_id),
          dorsalisPedisRight: name("dmht_foot_screen_dorsalis_pedis", f.dmht_foot_screen_dorsalis_pedis_right_id),
          remark: strOrNull(f.remark_text),
        });
      }
    }
    return result;
  } catch (error) {
    if ((error as { code?: string }).code === "ER_NO_SUCH_TABLE") return empty;
    throw error;
  }
}

/**
 * รายละเอียดผู้ป่วย 1 คน (ตาม HN) พร้อม visit ล่าสุด 5 รายการ + ผลแล็บของแต่ละ visit
 * ไม่มี risk score/badge ในผลลัพธ์นี้ — เรียก OP-07 แยกต่อ visit ที่สนใจ
 * (services/complicationRiskAnalysis.service.ts) แทน
 *
 * ตั้งใจไม่ include cc (และ free-text อื่นของ opdscreen) — พบว่าฟิลด์ free-text เหล่านี้มีชื่อคนจริง
 * ปนอยู่บางแถว แม้ pname/fname/lname จะ anonymize แล้วก็ตาม ผู้ใช้ยืนยันให้ไม่แสดง (PDPA)
 */
export async function getPatientDetail(hn: string): Promise<PatientDetail | null> {
  const [patientRows] = await hosxpPool.query<RowDataPacket[]>(
    "SELECT hn, pname, fname, lname, birthday, sex, drugallergy FROM patient WHERE hn = ? LIMIT 1",
    [hn]
  );
  const patient = patientRows[0];
  if (!patient) return null;

  const [visitRows] = await hosxpPool.query<RowDataPacket[]>(
    `SELECT o.vn, o.vstdate, o.bw, o.bmi, o.waist, o.bps, o.bpd, o.pulse, o.rr
       FROM opdscreen o
      WHERE o.hn = ?
        AND EXISTS (SELECT 1 FROM lab_head h JOIN lab_order lo ON lo.lab_order_number = h.lab_order_number WHERE h.vn = o.vn)
      ORDER BY ${VISIT_ORDER} LIMIT ${VISIT_HISTORY_COUNT}`,
    [hn]
  );
  const vns = visitRows.map((v) => v.vn as string);

  const [diagnosisByVn, labRowsByVn, labUnitByCode, screenings, medicationsByVn, doctorByVn] = await Promise.all([
    loadDiagnosisCodesByVn(vns),
    loadLabRowsByVn(vns),
    loadLabUnitByCode(),
    loadScreenings(hn),
    loadMedicationsByVn(vns),
    loadDoctorByVn(vns),
  ]);

  const labHistory = await loadLabHistory(hn, labUnitByCode);

  const visits = visitRows.map((v): VisitDetail => {
    const labResults = toLabResults(labRowsByVn.get(v.vn) ?? [], labUnitByCode);

    return {
      vn: v.vn,
      date: strOrNull(v.vstdate),
      doctor: doctorByVn.get(v.vn) ?? null,
      weight: numOrNull(v.bw),
      height: heightFromBmi(numOrNull(v.bw), numOrNull(v.bmi)),
      bmi: numOrNull(v.bmi),
      waist: numOrNull(v.waist),
      bpSystolic: numOrNull(v.bps),
      bpDiastolic: numOrNull(v.bpd),
      pulse: numOrNull(v.pulse),
      respRate: numOrNull(v.rr),
      diagnosisCodes: diagnosisByVn.get(v.vn) ?? [],
      labResults,
      medications: medicationsByVn.get(v.vn) ?? [],
    };
  });

  return {
    hn: patient.hn,
    fullName: fullNameOf(patient),
    sex: mapSex(patient.sex),
    age: computeAge(patient.birthday),
    drugAllergy: strOrNull(patient.drugallergy),
    visits,
    labHistory,
    screenings,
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
 * (complication-risk-analysis service) เท่านั้น ต่างจาก getPatientDetail ที่ดึง visit ล่าสุดตามจำนวนที่กำหนด (VISIT_HISTORY_COUNT)
 * เพื่อแสดงผลบนหน้าจอ
 */
export async function getVisitForRiskAnalysis(
  hn: string,
  vn: string
): Promise<VisitForRiskAnalysis | null> {
  const [visitRows] = await hosxpPool.query<RowDataPacket[]>(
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

/** ตาราง ncd_cvd_colorchart_thai (Thai CV Risk color chart ระดับ 1–5) โหลดครั้งเดียวแล้วเก็บในหน่วยความจำ */
export interface CvdChartRow {
  hasCholesterol: boolean;
  dm: boolean;
  sexCode: string;
  age: number;
  bps: number;
  cholesterol: number;
  smoker: boolean;
  level: number;
}
let cvdChartCache: CvdChartRow[] | null = null;
export async function loadCvdColorChart(): Promise<CvdChartRow[]> {
  if (cvdChartCache) return cvdChartCache;
  try {
    const [rows] = await hosxpPool.query<RowDataPacket[]>(
      "SELECT has_cholesterol_result, person_dm, sexcode, age_year, bps_level, cholesterol_level, smokingcode, colorchart FROM ncd_cvd_colorchart_thai"
    );
    cvdChartCache = rows.map((r) => ({
      hasCholesterol: r.has_cholesterol_result === "Y",
      dm: r.person_dm === "Y",
      sexCode: String(r.sexcode),
      age: Number(r.age_year),
      bps: Number(r.bps_level),
      cholesterol: Number(r.cholesterol_level),
      smoker: r.smokingcode === "Y",
      level: Number(r.colorchart),
    }));
    return cvdChartCache;
  } catch (error) {
    if ((error as { code?: string }).code === "ER_NO_SUCH_TABLE") return [];
    throw error;
  }
}

/** ชื่อรายการแล็บ uPCR (Urine Protein/Creatinine Ratio) — ใช้แทน UACR ที่ HOSXP ไม่มี; ปรับได้ถ้าชื่อใน HOSXP จริงต่างออกไป */
export const UPCR_ITEM_NAME_PATTERN = "u[ .-]?pcr|urine.*pcr|protein.*creatinine";
const UPCR_ITEM_NAME_REGEX = new RegExp(UPCR_ITEM_NAME_PATTERN, "i");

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
  /** รหัสเพศ HOSXP: "1" ชาย, "2" หญิง */
  sexCode: string | null;
  /** รหัสวินิจฉัยทุก visit ของผู้ป่วย (ตัวพิมพ์ใหญ่ ไม่มีจุด) */
  diagnosisCodes: string[];
  /** ความดันของ visit ล่าสุดก่อน (เรียงใหม่→เก่า) */
  bpReadings: BpReading[];
  /** ผลแล็บเรียงเก่า→ใหม่ แยกตามชนิด */
  labs: Record<keyof typeof LAB_CODE, DatedValue[]>;
  /** ผล uPCR เรียงเก่า→ใหม่ หน่วย mg/g (เฉพาะผลที่แปลงหน่วยได้) — ใช้แทน UACR */
  upcr: DatedValue[];
  /** ผลตรวจเท้าครั้งล่าสุดที่มีผลจริง (ไม่นับ "ไม่ได้ตรวจ") — null = ไม่มีผลตรวจเท้า */
  footScreening: FootScreening | null;
  /** ผลตรวจจอประสาทตาครั้งล่าสุดที่มีผลจริง — null = ไม่มีผลตรวจตา */
  eyeScreening: EyeScreening | null;
  /** สถานะสูบบุหรี่ล่าสุดที่ทราบ (opdscreen.smoking_type_id: 1 ไม่สูบ, 2 นานๆครั้ง, 3 เป็นครั้งคราว, 4 เป็นประจำ, 9 ไม่ทราบ) — null = ไม่ทราบ */
  smoking: { status: "never" | "occasional" | "sometimes" | "regular"; date: string } | null;
  cvdChart: CvdChartRow[];
}

/**
 * ข้อมูลทั้งประวัติของผู้ป่วย 1 คน สำหรับการประเมินตามเกณฑ์ชุด ncd_* (ใช้ประวัติหลาย visit
 * ไม่ใช่ visit เดียวแบบ OP-07 เดิม เพราะเกณฑ์ใช้ค่าล่าสุด แนวโน้ม และ "เคยมีรหัสโรค")
 */
export async function getPatientRiskInputs(hn: string): Promise<PatientRiskInputs | null> {
  const [patientRows] = await hosxpPool.query<RowDataPacket[]>(
    "SELECT hn, birthday, sex FROM patient WHERE hn = ? LIMIT 1",
    [hn]
  );
  if (patientRows.length === 0) return null;

  const [visitRows] = await hosxpPool.query<RowDataPacket[]>(
    `SELECT o.vn, o.vstdate, o.bps, o.bpd, o.smoking_type_id FROM opdscreen o WHERE o.hn = ? ORDER BY ${VISIT_ORDER}`,
    [hn]
  );
  const dateByVn = new Map<string, string>();
  const bpReadings: BpReading[] = [];
  const SMOKING = { "1": "never", "2": "occasional", "3": "sometimes", "4": "regular" } as const;
  let smoking: PatientRiskInputs["smoking"] = null;
  visitRows.forEach((v) => {
    const date = strOrNull(v.vstdate)?.slice(0, 10);
    if (!date) return;
    dateByVn.set(v.vn, date);
    const sm = SMOKING[String(v.smoking_type_id) as keyof typeof SMOKING];
    if (sm && (!smoking || date > smoking.date)) smoking = { status: sm, date };
    bpReadings.push({ date, vn: v.vn, systolic: numOrNull(v.bps), diastolic: numOrNull(v.bpd) });
  });

  const [dxRows] = await hosxpPool.query<RowDataPacket[]>(
    "SELECT pdx, dx0, dx1, dx2, dx3, dx4, dx5 FROM vn_stat WHERE hn = ?",
    [hn]
  );
  const diagnosisCodes = dxRows.flatMap((r) =>
    [r.pdx, r.dx0, r.dx1, r.dx2, r.dx3, r.dx4, r.dx5]
      .filter((c): c is string => typeof c === "string" && c.length > 0)
      .map((c) => c.replace(/\./g, "").toUpperCase())
  );

  const [labRows] = await hosxpPool.query<RowDataPacket[]>(
    `SELECT h.vn, h.order_date, lo.lab_items_code, lo.lab_order_result, li.lab_items_name, li.lab_items_unit
       FROM lab_head h JOIN lab_order lo ON lo.lab_order_number = h.lab_order_number
       LEFT JOIN lab_items li ON li.lab_items_code = lo.lab_items_code
      WHERE h.hn = ?`,
    [hn]
  );
  const labs = Object.fromEntries(
    (Object.keys(LAB_CODE) as (keyof typeof LAB_CODE)[]).map((k) => [k, [] as DatedValue[]])
  ) as PatientRiskInputs["labs"];
  const upcr: DatedValue[] = [];
  labRows.forEach((r) => {
    const raw = strOrNull(r.lab_order_result);
    if (!raw) return;
    const date = strOrNull(r.order_date)?.slice(0, 10) ?? dateByVn.get(r.vn);
    if (!date) return;
    if (UPCR_ITEM_NAME_REGEX.test(String(r.lab_items_name ?? ""))) {
      const mgPerG = upcrToMgPerG(raw, r.lab_items_unit);
      if (mgPerG !== null) upcr.push({ date, value: mgPerG });
      return;
    }
    const value = Number(raw.replace(/,/g, ""));
    if (Number.isNaN(value)) return;
    const code = String(r.lab_items_code);
    (Object.keys(LAB_CODE) as (keyof typeof LAB_CODE)[]).forEach((k) => {
      if ((LAB_CODE[k] as readonly string[]).includes(code)) labs[k].push({ date, value });
    });
  });
  Object.values(labs).forEach((list) => list.sort((a, b) => a.date.localeCompare(b.date)));
  upcr.sort((a, b) => a.date.localeCompare(b.date));

  const screenings = await loadScreenings(hn);
  const footScreening =
    screenings.foot.find((f) => [f.left, f.right].some((r) => r && !r.startsWith("ไม่ได้ตรวจ"))) ?? null;
  const eyeScreening =
    screenings.eye.find((e) => [e.left, e.right].some((r) => r && !r.startsWith("ไม่ได้"))) ?? null;

  return { hn, age: computeAge(patientRows[0].birthday), sexCode: strOrNull(patientRows[0].sex), diagnosisCodes, bpReadings, labs, upcr, footScreening, eyeScreening, smoking, cvdChart: await loadCvdColorChart() };
}
