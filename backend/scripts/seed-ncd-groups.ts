import "dotenv/config";
import { upsertNcdGroup } from "../src/repositories/ncdGroups.repository";

/**
 * Seed ข้อมูล NCDGroup ทั้ง 6 กลุ่ม — ค่าคงที่ตาม
 * docs/02-design/02-technical/db-spec.md § 2.4 และรหัส ICD-10 จาก spec ต้นทาง
 * (docs/01-requirements/01-spec/20260822-01-ncd-visit-history-complication-risk-hosxp.md)
 * document ID เป็น slug ตามที่กำหนดไว้ใน
 * docs/02-design/02-technical/detailed-design/firestore-data-model.md § 4
 */
const NCD_GROUPS: Array<{ id: string; name: string; icd10Range: string }> = [
  { id: "diabetes", name: "โรคเบาหวาน", icd10Range: "E10-E14" },
  { id: "hypertension", name: "โรคความดันโลหิตสูง", icd10Range: "I10-I15" },
  { id: "ckd", name: "โรคไตวายเรื้อรัง", icd10Range: "N18.3-N18.9" },
  { id: "heart-disease", name: "โรคหัวใจ", icd10Range: "I20-I25" },
  { id: "stroke", name: "โรคหลอดเลือดสมอง", icd10Range: "I60-I69" },
  { id: "copd", name: "โรคถุงลมโป่งพอง", icd10Range: "J44" },
];

async function main() {
  for (const group of NCD_GROUPS) {
    const { id, ...data } = group;
    await upsertNcdGroup(id, data);
    console.log(`seeded ncdGroups/${id}`);
  }
  console.log(`เสร็จสิ้น — seed ${NCD_GROUPS.length} กลุ่มโรค NCDs`);
}

main().catch((error) => {
  console.error("seed ล้มเหลว:", error);
  process.exit(1);
});
