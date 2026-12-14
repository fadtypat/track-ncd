import "dotenv/config";
import type { RowDataPacket } from "mysql2";
import { hosxpPool, mysqlPool } from "../src/config/mysql";
import { loadActiveCriteriaSet, loadCriteriaSetByCodeUnchecked } from "../src/repositories/ncdRiskCriteria.repository";
import { getCareGapInputs } from "../src/repositories/careGapInputs.repository";
import { assessCareGaps, CareGapResult } from "../src/services/careGapAssessment.service";

/**
 * รายงาน care gap ของผู้ป่วยทุกคนในฐานข้อมูลตัวอย่าง (อ่านอย่างเดียว พิมพ์ที่ console เท่านั้น ไม่เขียนไฟล์)
 *
 *   npm run report:care-gaps [-- YYYY-MM-DD]     # วันที่ประเมิน ค่าเริ่มต้น = วันนี้
 *   npm run report:care-gaps -- --patients       # แสดงรายผู้ป่วย (HN) ด้วย — ระวังข้อมูลส่วนบุคคล
 *
 * ใช้ชุดเกณฑ์ที่ certified เท่านั้น (NFR-04) เหมือนการประเมินความเสี่ยง
 * หมายเหตุ: เป็นสคริปต์ทดลองสำหรับข้อมูลตัวอย่าง จึงไม่บันทึก audit log ของการอ่านข้อมูลผู้ป่วย (NFR-05)
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const showPatients = args.includes("--patients");
  const dateArg = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
  const now = new Date();
  const asOf =
    dateArg ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const setIdx = args.indexOf("--set");
  const setCode = setIdx >= 0 ? args[setIdx + 1] : undefined;
  const set = setCode ? await loadCriteriaSetByCodeUnchecked(setCode) : await loadActiveCriteriaSet();
  if (!set) throw new Error(setCode ? `ไม่พบชุดเกณฑ์รหัส ${setCode}` : "ยังไม่มีชุดเกณฑ์ ncd_* ที่ผ่านการรับรอง — ไม่ประเมิน (NFR-04)");
  if (set.status !== "certified") console.log(`*** DRAFT: ชุด ${set.code} ยังไม่ผ่านการรับรองจากแพทย์ — ผลนี้เป็นการทดลอง ไม่ใช่ผลที่ใช้จริง (NFR-04) ***`);
  console.log(`ชุดเกณฑ์: ${set.code} (${set.status}) · วันที่ประเมิน ${asOf} · นิยาม care gap ${set.careGaps.length} รายการ`);
  if (!set.careGapParams) {
    console.log("⚠ ชุดเกณฑ์นี้ไม่มีค่านิยาม care gap (ตาราง ncd_care_gap_params) — รายการที่ต้องใช้ค่านั้นจะเป็น 'ไม่ทราบ' (ไม่ fallback เป็นค่าตายตัว)");
  }
  console.log("");

  const [patients] = await hosxpPool.query<RowDataPacket[]>("SELECT hn FROM patient ORDER BY hn");
  const results: CareGapResult[] = [];
  for (const p of patients) {
    const input = await getCareGapInputs(String(p.hn), asOf, set.careGapParams?.upcrEquivalentMgPerG ?? null);
    if (input) results.push(assessCareGaps(input, set.careGaps, set.careGapParams));
  }

  const inPop = results.filter((r) => r.inPopulation);
  console.log(`ผู้ป่วยทั้งหมด ${results.length} ราย · อยู่ในประชากรเกณฑ์ (เบาหวาน/ความดัน) ${inPop.length} ราย (เบาหวาน ${inPop.filter((r) => r.isDiabetes).length})\n`);

  console.log("รายการ care gap | ขาด | ไม่ทราบ | ปกติ | ไม่เข้าข่าย");
  for (const def of set.careGaps) {
    const c = { gap: 0, unknown: 0, ok: 0, not_applicable: 0 };
    inPop.forEach((r) => c[r.items.find((i) => i.code === def.code)!.status]++);
    console.log(`${def.code.padEnd(15)} | ${String(c.gap).padStart(3)} | ${String(c.unknown).padStart(7)} | ${String(c.ok).padStart(4)} | ${c.not_applicable}`);
  }

  const dist = new Map<number, number>();
  inPop.forEach((r) => dist.set(r.gapCount, (dist.get(r.gapCount) ?? 0) + 1));
  console.log("\nจำนวน care gap ที่ยืนยันได้ต่อผู้ป่วย (ไม่นับ 'ไม่ทราบ'):");
  [...dist.entries()].sort((a, b) => a[0] - b[0]).forEach(([n, c]) => console.log(`  ${n} รายการ: ${c} ราย`));
  console.log(`  เข้าเกณฑ์ระดับรวม 'ปานกลาง' จาก care gap ≥ 2: ${inPop.filter((r) => r.gapCount >= 2).length} ราย`);
  console.log(`  ต้องแสดงป้ายเตือนค่าเทียบ uPCR (ยังไม่ยืนยันโดยแพทย์): ${inPop.filter((r) => r.upcrWarning).length} ราย`);

  if (showPatients) {
    console.log("\nรายผู้ป่วย (HN: ขาด | ไม่ทราบ)");
    inPop.forEach((r) =>
      console.log(
        `  ${r.hn}: ${r.items.filter((i) => i.status === "gap").map((i) => i.code).join(",") || "-"} | ${r.items.filter((i) => i.status === "unknown").map((i) => i.code).join(",") || "-"}`
      )
    );
  }
  await Promise.all([hosxpPool.end(), mysqlPool.end()].map((p) => p.catch(() => undefined)));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
