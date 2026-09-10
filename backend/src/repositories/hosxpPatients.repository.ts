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
