import "dotenv/config";
import { db } from "../src/config/firebase";
import { mysqlPool } from "../src/config/mysql";
import {
  ClinicalCriteria,
  createCriteria,
  ensureClinicalCriteriaTable,
  getCriteriaById,
} from "../src/repositories/clinicalCriteria.repository";

/**
 * คัดลอกเกณฑ์ทางคลินิกจาก Firestore (collection clinicalCriteria) ไปยังตาราง clinical_criteria
 * ใน MySQL ฐานข้อมูล trackncd โดยคงรหัสเดิมไว้ — รันซ้ำได้ปลอดภัย (ข้ามรหัสที่มีอยู่แล้ว)
 * และ "ไม่ลบ" ข้อมูลต้นทางใน Firestore
 */
async function main() {
  await ensureClinicalCriteriaTable();
  const snapshot = await db.collection("clinicalCriteria").get();
  let copied = 0;
  let skipped = 0;
  for (const doc of snapshot.docs) {
    if (await getCriteriaById(doc.id)) {
      skipped++;
      continue;
    }
    const d = doc.data();
    const toTs = (v: { seconds: number; nanoseconds: number } | undefined | null) =>
      v ? { _seconds: v.seconds, _nanoseconds: v.nanoseconds } : null;
    const criteria: ClinicalCriteria = {
      ncdGroupId: d.ncdGroupId,
      labParameter: d.labParameter,
      comparisonOperator: d.comparisonOperator,
      thresholdValue: d.thresholdValue,
      unit: d.unit,
      relatedComplicationName: d.relatedComplicationName,
      certificationStatus: d.certificationStatus,
      certifiedByUserId: d.certifiedByUserId ?? null,
      certifiedAt: toTs(d.certifiedAt),
      lastUpdatedAt: toTs(d.lastUpdatedAt) ?? { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    };
    await createCriteria(criteria, doc.id);
    copied++;
  }
  console.log(`Firestore ${snapshot.size} เกณฑ์ — คัดลอก ${copied}, ข้าม (มีอยู่แล้ว) ${skipped}`);
  await mysqlPool.end();
}

main().catch((error) => {
  console.error("migrate ล้มเหลว:", error);
  process.exit(1);
});
