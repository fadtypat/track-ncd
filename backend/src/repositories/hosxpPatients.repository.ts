import { db } from "../config/firebase";

/**
 * Collection: hosxpPatients/{hn} (+ subcollection visits/{vn}) — ข้อมูล mock ที่ import จาก
 * trackncd.sql ผ่าน scripts/import-trackncd-sql.ts (ดูคอมเมนต์หัวไฟล์นั้นสำหรับโครงสร้างเต็ม)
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
  /** จาก visit ล่าสุดเท่านั้น (field บน visit doc เอง ไม่ต้อง query labOrders เพิ่ม) */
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
  if (sex === "1") return "ชาย";
  if (sex === "2") return "หญิง";
  return "ไม่ระบุ";
}

const HBA1C_NAME_PATTERN = /a1c/i;
const FBS_NAME_PATTERN = /(fbs|blood gluc)/i;

/**
 * รายชื่อผู้ป่วยพื้นฐาน (ไม่มี risk score/badge เต็มรูปแบบ — OP-07 คำนวณต่อ visit เดียว ไม่คุ้มที่จะ
 * เรียกซ้ำทุกคนในรายการนี้ ดู GET /patients/:hn/visits/:vn/risk-assessment แยกทีละ visit ที่สนใจ)
 * พร้อมรหัสวินิจฉัย, ความดันโลหิต, HbA1c, FBS ของ visit ล่าสุดเพื่อแสดงเป็น mini-stat บนการ์ดรายชื่อ
 * (frontend ใช้ค่าเหล่านี้กับ normalRange ที่มากับผลตรวจเพื่อคำนวณสีเองแบบเดียวกับหน้ารายละเอียด
 * ไม่ใช่ OP-07 — จึงไม่ต้องเรียก OP-04/OP-07 เพิ่มต่อผู้ป่วยแต่ละคน, ไม่กระทบ audit log ตาม NFR-05
 * เพราะ endpoint นี้ (GET /patients) ไม่เคยบันทึก audit log อยู่แล้วตั้งแต่แรก — เหมือนที่ diagnosisCodes
 * ก็ไม่ผ่าน audit log เช่นกัน)
 */
export async function listPatientsBasic(): Promise<PatientBasic[]> {
  const [patientsSnapshot, labItemsSnapshot] = await Promise.all([
    db.collection("hosxpPatients").get(),
    db.collection("hosxpLabItems").get(),
  ]);

  const labUnitByCode = new Map<string, string | null>();
  labItemsSnapshot.docs.forEach((d) => {
    labUnitByCode.set(d.id, strOrNull(d.data().labItemsUnit));
  });

  const patients = await Promise.all(
    patientsSnapshot.docs.map(async (doc) => {
      const data = doc.data();
      const latestVisitSnapshot = await doc.ref
        .collection("visits")
        .orderBy("vstDate", "desc")
        .limit(1)
        .get();
      const latestVisitDoc = latestVisitSnapshot.docs[0];
      const latestVisit = latestVisitDoc?.data();

      const diagnosisCodes = latestVisit
        ? [latestVisit.pdx, ...((latestVisit.dx as unknown[]) ?? [])].filter(
            (code): code is string => typeof code === "string" && code.length > 0
          )
        : [];

      let hba1c: LabSummaryValue | null = null;
      let fbs: LabSummaryValue | null = null;
      if (latestVisitDoc) {
        const labOrdersSnapshot = await latestVisitDoc.ref.collection("labOrders").get();
        labOrdersSnapshot.docs.forEach((labDoc) => {
          const results = (labDoc.data().results as Record<string, unknown>[]) ?? [];
          results.forEach((r) => {
            const name = strOrNull(r.labItemNameRef);
            const value = strOrNull(r.result);
            if (!name || !value) return;
            const itemCode = String(r.labItemCode ?? "");
            const summary: LabSummaryValue = {
              value,
              unit: labUnitByCode.get(itemCode) ?? null,
              normalRange: strOrNull(r.normalValueRef),
            };
            if (!hba1c && HBA1C_NAME_PATTERN.test(name)) hba1c = summary;
            if (!fbs && FBS_NAME_PATTERN.test(name)) fbs = summary;
          });
        });
      }

      const patient: PatientBasic = {
        hn: doc.id,
        fullName: [data.pname, data.fname, data.lname]
          .filter((part): part is string => typeof part === "string" && part.length > 0)
          .join(" "),
        sex: mapSex(data.sex),
        age: computeAge(data.birthday),
        lastVisitDate: typeof latestVisit?.vstDate === "string" ? latestVisit.vstDate : null,
        diagnosisCodes,
        bpSystolic: numOrNull(latestVisit?.bps),
        bpDiastolic: numOrNull(latestVisit?.bpd),
        hba1c,
        fbs,
      };
      return patient;
    })
  );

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

function numOrNull(v: unknown): number | null {
  return typeof v === "number" ? v : null;
}

function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

/**
 * รายละเอียดผู้ป่วย 1 คน (ตาม HN) พร้อม visit ล่าสุด 3 รายการ + ผลแล็บของแต่ละ visit
 * (join ชื่อ/หน่วยจาก hosxpLabItems — ค่า reference name/normal range ใช้ที่บันทึกไว้ใน
 * labOrders เอง เพราะเป็นค่าที่ HOSXP บันทึกไว้ ณ เวลาสั่ง lab จริงอยู่แล้ว)
 * ไม่มี risk score/badge ในผลลัพธ์นี้ — เรียก OP-07 แยกต่อ visit ที่สนใจ
 * (services/complicationRiskAnalysis.service.ts) แทน
 *
 * ตั้งใจไม่ include cc/hpi/pmh/symptom (t_opdscreen) — ตรวจพบว่าฟิลด์ free-text เหล่านี้มีชื่อคนจริง
 * ปนอยู่บางแถว (17/1558) แม้ pname/fname/lname จะ anonymize แล้วก็ตาม ผู้ใช้ยืนยันให้ไม่แสดง (PDPA)
 */
export async function getPatientDetail(hn: string): Promise<PatientDetail | null> {
  const patientRef = db.collection("hosxpPatients").doc(hn);
  const patientDoc = await patientRef.get();
  if (!patientDoc.exists) return null;
  const data = patientDoc.data()!;

  const labItemsSnapshot = await db.collection("hosxpLabItems").get();
  const labUnitByCode = new Map<string, string | null>();
  labItemsSnapshot.docs.forEach((d) => {
    labUnitByCode.set(d.id, strOrNull(d.data().labItemsUnit));
  });

  const visitsSnapshot = await patientRef.collection("visits").orderBy("vstDate", "desc").limit(3).get();

  const visits = await Promise.all(
    visitsSnapshot.docs.map(async (visitDoc): Promise<VisitDetail> => {
      const v = visitDoc.data();
      const labOrdersSnapshot = await visitDoc.ref.collection("labOrders").get();

      const labResults: VisitLabResult[] = [];
      labOrdersSnapshot.docs.forEach((labDoc) => {
        const results = (labDoc.data().results as Record<string, unknown>[]) ?? [];
        results.forEach((r) => {
          const value = strOrNull(r.result);
          if (!value) return;
          const itemCode = String(r.labItemCode ?? "");
          labResults.push({
            itemCode,
            name: strOrNull(r.labItemNameRef) ?? itemCode,
            unit: labUnitByCode.get(itemCode) ?? null,
            normalRange: strOrNull(r.normalValueRef),
            value,
          });
        });
      });

      const diagnosisCodes = [v.pdx, ...((v.dx as unknown[]) ?? [])].filter(
        (code): code is string => typeof code === "string" && code.length > 0
      );

      return {
        vn: visitDoc.id,
        date: strOrNull(v.vstDate),
        doctor: strOrNull(v.doctor),
        weight: numOrNull(v.bw),
        height: numOrNull(v.height),
        bmi: numOrNull(v.bmi),
        waist: numOrNull(v.waist),
        bpSystolic: numOrNull(v.bps),
        bpDiastolic: numOrNull(v.bpd),
        diagnosisCodes,
        labResults,
      };
    })
  );

  return {
    hn: patientDoc.id,
    fullName: [data.pname, data.fname, data.lname]
      .filter((part): part is string => typeof part === "string" && part.length > 0)
      .join(" "),
    sex: mapSex(data.sex),
    age: computeAge(data.birthday),
    drugAllergy: strOrNull(data.drugAllergy),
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
  const visitRef = db.collection("hosxpPatients").doc(hn).collection("visits").doc(vn);
  const visitDoc = await visitRef.get();
  if (!visitDoc.exists) return null;
  const v = visitDoc.data()!;

  const diagnosisCodes = [v.pdx, ...((v.dx as unknown[]) ?? [])].filter(
    (code): code is string => typeof code === "string" && code.length > 0
  );

  const labOrdersSnapshot = await visitRef.collection("labOrders").get();
  const numericLabResultsByName = new Map<string, number>();
  labOrdersSnapshot.docs.forEach((labDoc) => {
    const results = (labDoc.data().results as Record<string, unknown>[]) ?? [];
    results.forEach((r) => {
      const name = strOrNull(r.labItemNameRef);
      const rawValue = strOrNull(r.result);
      if (!name || !rawValue) return;
      const numericValue = Number(rawValue.replace(/,/g, ""));
      if (Number.isNaN(numericValue)) return;
      if (!numericLabResultsByName.has(name)) numericLabResultsByName.set(name, numericValue);
    });
  });

  return { vn: visitDoc.id, diagnosisCodes, numericLabResultsByName };
}
