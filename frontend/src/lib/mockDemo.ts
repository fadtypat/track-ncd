// ข้อมูลตัวอย่าง/มอค (ไม่ผูกกับ backend จริง) — ใช้เฉพาะจุดที่ไม่มี entity/operation ใดรองรับในระบบนี้
// เลย (นัดหมาย, ยาที่สั่ง, ชีพจร/O2 Sat) ตามที่ผู้ใช้ยืนยันแล้วผ่าน AskUserQuestion (2026-09-13)
// ดู docs/02-design/DESIGN.md § 7.8 — ทุกจุดที่ใช้ค่าจากไฟล์นี้ต้องแสดง mock badge "ตัวอย่าง" กำกับเสมอ

export function seededRandom(seed: string): () => number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return () => {
    h = (h * 1664525 + 1013904223) >>> 0;
    return h / 4294967296;
  };
}

function pick<T>(rand: () => number, items: T[]): T {
  return items[Math.floor(rand() * items.length)];
}

const MEDICATION_POOL = [
  { name: "Metformin 500mg", dose: "1 เม็ด เช้า-เย็น หลังอาหาร" },
  { name: "Amlodipine 5mg", dose: "1 เม็ด เช้า" },
  { name: "Losartan 50mg", dose: "1 เม็ด เช้า" },
  { name: "Atorvastatin 20mg", dose: "1 เม็ด ก่อนนอน" },
  { name: "Aspirin 81mg", dose: "1 เม็ด เช้า หลังอาหาร" },
  { name: "Gliclazide 30mg", dose: "1 เม็ด เช้า ก่อนอาหาร" },
];

export interface MockVitals {
  heartRate: number;
  o2sat: number;
}

/** ชีพจร/O2 Sat — ไม่มี attribute นี้ใน VisitDetail จริง (ดู DESIGN.md § 7.8 ข้อ 3) */
export function mockVitalsFor(seed: string): MockVitals {
  const rand = seededRandom(seed);
  return {
    heartRate: 62 + Math.floor(rand() * 30),
    o2sat: 94 + Math.floor(rand() * 5),
  };
}

/** ยาที่สั่ง — ไม่มี entity ยา/ใบสั่งยาในระบบนี้ (ดู DESIGN.md § 7.8 ข้อ 2) */
export function mockMedicationsFor(seed: string): Array<{ name: string; dose: string }> {
  const rand = seededRandom(seed);
  const count = 1 + Math.floor(rand() * 3);
  const chosen: Array<{ name: string; dose: string }> = [];
  const pool = [...MEDICATION_POOL];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(rand() * pool.length);
    chosen.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return chosen;
}

export interface MockAppointmentStats {
  total: number;
  attended: number;
  noShow: number;
  pending: number;
}

/** สถิตินัดหมายวันนี้ — ไม่มี entity Appointment ในระบบนี้ (ดู DESIGN.md § 7.8 ข้อ 1) */
export function mockAppointmentStats(seed: string): MockAppointmentStats {
  const rand = seededRandom(seed);
  const total = 8 + Math.floor(rand() * 20);
  const attended = Math.floor(total * (0.5 + rand() * 0.3));
  const noShow = Math.floor((total - attended) * rand());
  const pending = total - attended - noShow;
  return { total, attended, noShow, pending };
}

export interface MockAppointmentItem {
  time: string;
  patientName: string;
  clinic: string;
  status: "attended" | "pending" | "no_show";
}

const CLINICS = ["คลินิกเบาหวาน", "คลินิกความดัน", "คลินิกไตเรื้อรัง", "คลินิกอายุรกรรม"];

export function mockTodayAppointments(seed: string, patientNames: string[]): MockAppointmentItem[] {
  const rand = seededRandom(seed);
  const count = Math.min(patientNames.length, 3 + Math.floor(rand() * 3));
  const items: MockAppointmentItem[] = [];
  for (let i = 0; i < count; i++) {
    const hour = 8 + Math.floor(rand() * 8);
    const minute = pick(rand, ["00", "15", "30", "45"]);
    items.push({
      time: `${String(hour).padStart(2, "0")}:${minute}`,
      patientName: patientNames[i] ?? "ผู้ป่วย",
      clinic: pick(rand, CLINICS),
      status: pick(rand, ["attended", "pending", "no_show"] as const),
    });
  }
  return items.sort((a, b) => a.time.localeCompare(b.time));
}

export interface MockAppointmentHistoryItem {
  date: string;
  clinic: string;
  status: "attended" | "upcoming";
}

/** ประวัติการนัดหมายของผู้ป่วยรายบุคคล — ตัวอย่างเท่านั้น (ดู DESIGN.md § 7.8 ข้อ 1) */
export function mockAppointmentHistoryFor(seed: string, latestVisitDate: string | null): MockAppointmentHistoryItem[] {
  const rand = seededRandom(seed);
  const clinic = pick(rand, CLINICS);
  const items: MockAppointmentHistoryItem[] = [];

  if (latestVisitDate) {
    items.push({ date: latestVisitDate, clinic, status: "attended" });
  }

  const base = latestVisitDate ? new Date(latestVisitDate) : new Date();
  if (!Number.isNaN(base.getTime())) {
    const next = new Date(base);
    next.setDate(next.getDate() + 30 + Math.floor(rand() * 30));
    items.push({ date: next.toISOString().slice(0, 10), clinic, status: "upcoming" });
  }

  return items;
}
