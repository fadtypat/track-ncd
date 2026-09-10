import { db } from "../config/firebase";

/**
 * Collection: hosxpPatients/{hn} (+ subcollection visits/{vn}) — ข้อมูล mock ที่ import จาก
 * trackncd.sql ผ่าน scripts/import-trackncd-sql.ts (ดูคอมเมนต์หัวไฟล์นั้นสำหรับโครงสร้างเต็ม)
 */
export interface PatientBasic {
  hn: string;
  fullName: string;
  sex: string;
  age: number | null;
  lastVisitDate: string | null;
  diagnosisCodes: string[];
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

/**
 * รายชื่อผู้ป่วยพื้นฐาน (ไม่มี risk score/badge — ยังไม่ได้ implement OP-06)
 * พร้อมรหัสวินิจฉัยและวันที่ visit ล่าสุดของแต่ละคน
 */
export async function listPatientsBasic(): Promise<PatientBasic[]> {
  const patientsSnapshot = await db.collection("hosxpPatients").get();

  const patients = await Promise.all(
    patientsSnapshot.docs.map(async (doc) => {
      const data = doc.data();
      const latestVisitSnapshot = await doc.ref
        .collection("visits")
        .orderBy("vstDate", "desc")
        .limit(1)
        .get();
      const latestVisit = latestVisitSnapshot.docs[0]?.data();

      const diagnosisCodes = latestVisit
        ? [latestVisit.pdx, ...((latestVisit.dx as unknown[]) ?? [])].filter(
            (code): code is string => typeof code === "string" && code.length > 0
          )
        : [];

      const patient: PatientBasic = {
        hn: doc.id,
        fullName: [data.pname, data.fname, data.lname]
          .filter((part): part is string => typeof part === "string" && part.length > 0)
          .join(" "),
        sex: mapSex(data.sex),
        age: computeAge(data.birthday),
        lastVisitDate: typeof latestVisit?.vstDate === "string" ? latestVisit.vstDate : null,
        diagnosisCodes,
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
 * ยังไม่มี risk score/badge — ยังไม่ได้ implement OP-06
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
