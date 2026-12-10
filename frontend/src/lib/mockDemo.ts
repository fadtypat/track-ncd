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
