import "dotenv/config";
import * as admin from "firebase-admin";
import { createCriteria, ClinicalCriteria } from "../src/repositories/clinicalCriteria.repository";

/**
 * Seed ตัวอย่าง ClinicalCriteria สถานะ "certified" (รับรองแล้ว) เพื่อให้ OP-07
 * (docs/02-design/02-technical/detailed-design/complication-risk-analysis.md) มีเกณฑ์ให้ทดสอบได้จริง
 *
 * เฟสนี้ยังไม่ implement OP-08/OP-09/OP-10 (หน้าจอเสนอ-ทบทวน-รับรองเกณฑ์จริง — feature 4,
 * criteria-review.html) จึงเขียนตรงเข้า Firestore ด้วยสถานะ "certified" ทันที (bypass workflow
 * OP-09→OP-10 เหมือนที่ seed-ncd-groups.ts ทำกับ NCDGroup) — **นี่คือค่าตัวอย่างสำหรับ demo/ทดสอบ
 * เท่านั้น ไม่ใช่เกณฑ์ทางคลินิกที่ผ่านการรับรองจริงจากบุคลากรทางการแพทย์** ต้องรัน OP-09/OP-10 จริง
 * ก่อนใช้งานกับผู้ป่วยจริง (NFR-04)
 *
 * เลือก labParameter จากชื่อจริงที่มีอยู่ใน hosxpPatients/*\/visits/*\/labOrders (ดู
 * scripts/import-trackncd-sql.ts) เพื่อให้จับคู่กับข้อมูลจริงได้ — อ้างอิงชื่อโรคแทรกซ้อนทั้ง 6
 * ตามที่ patient-list.html เคยประกาศไว้ (Retinopathy, Nephropathy, Neuropathy, CVD, Stroke,
 * Foot Ulcer) กระจายลงกลุ่มโรค NCDs ที่เกี่ยวข้องทางคลินิก
 */
const SEED_CRITERIA: ClinicalCriteria[] = [
  {
    ncdGroupId: "diabetes",
    labParameter: "HbA1C",
    comparisonOperator: "gte",
    thresholdValue: 8.0,
    unit: "%",
    relatedComplicationName: "จอประสาทตาเสื่อม (Retinopathy)",
    certificationStatus: "certified",
    certifiedByUserId: "seed-script",
    certifiedAt: admin.firestore.Timestamp.now(),
    lastUpdatedAt: admin.firestore.Timestamp.now(),
  },
  {
    ncdGroupId: "diabetes",
    labParameter: "HbA1C",
    comparisonOperator: "gte",
    thresholdValue: 9.0,
    unit: "%",
    relatedComplicationName: "ปลายประสาทเสื่อม (Neuropathy)",
    certificationStatus: "certified",
    certifiedByUserId: "seed-script",
    certifiedAt: admin.firestore.Timestamp.now(),
    lastUpdatedAt: admin.firestore.Timestamp.now(),
  },
  {
    ncdGroupId: "diabetes",
    labParameter: "Urine Microalbumin",
    comparisonOperator: "gte",
    thresholdValue: 300,
    unit: "mg/L",
    relatedComplicationName: "แผลเบาหวานที่เท้า (Foot Ulcer)",
    certificationStatus: "certified",
    certifiedByUserId: "seed-script",
    certifiedAt: admin.firestore.Timestamp.now(),
    lastUpdatedAt: admin.firestore.Timestamp.now(),
  },
  {
    ncdGroupId: "ckd",
    labParameter: "eGFR",
    comparisonOperator: "lt",
    thresholdValue: 60,
    unit: "ml/min/1.73mm",
    relatedComplicationName: "ไตเสื่อม (Nephropathy)",
    certificationStatus: "certified",
    certifiedByUserId: "seed-script",
    certifiedAt: admin.firestore.Timestamp.now(),
    lastUpdatedAt: admin.firestore.Timestamp.now(),
  },
  {
    ncdGroupId: "heart-disease",
    labParameter: "LDL Cholesterol",
    comparisonOperator: "gte",
    thresholdValue: 100,
    unit: "mg/dl",
    relatedComplicationName: "โรคหัวใจและหลอดเลือด (CVD)",
    certificationStatus: "certified",
    certifiedByUserId: "seed-script",
    certifiedAt: admin.firestore.Timestamp.now(),
    lastUpdatedAt: admin.firestore.Timestamp.now(),
  },
  {
    ncdGroupId: "stroke",
    labParameter: "Cholesterol",
    comparisonOperator: "gte",
    thresholdValue: 240,
    unit: "mg/dl",
    relatedComplicationName: "อัมพฤกษ์/อัมพาต (Stroke)",
    certificationStatus: "certified",
    certifiedByUserId: "seed-script",
    certifiedAt: admin.firestore.Timestamp.now(),
    lastUpdatedAt: admin.firestore.Timestamp.now(),
  },
];

async function main() {
  for (const criteria of SEED_CRITERIA) {
    const id = await createCriteria(criteria);
    console.log(
      `seeded clinicalCriteria/${id} — ${criteria.ncdGroupId} / ${criteria.labParameter} ${criteria.comparisonOperator} ${criteria.thresholdValue} ${criteria.unit} -> ${criteria.relatedComplicationName}`
    );
  }
  console.log(`เสร็จสิ้น — seed ${SEED_CRITERIA.length} เกณฑ์ตัวอย่าง (สถานะ certified)`);
}

main().catch((error) => {
  console.error("seed ล้มเหลว:", error);
  process.exit(1);
});
