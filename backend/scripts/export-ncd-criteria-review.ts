import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../src/config/mysql";

/**
 * สร้างเอกสาร "ชุดเกณฑ์ ncd_* สำหรับทีมแพทย์ตรวจ" จากข้อมูลในฐานข้อมูลโดยตรง (read-only)
 * เพื่อให้เนื้อหาตรงกับชุดที่ระบบใช้จริงเสมอ — รันซ้ำได้เมื่อแก้ชุดเกณฑ์แล้ว
 *
 *   npm run export:ncd-criteria-review [-- <set_id> <output.md>]
 *
 * ค่าเริ่มต้น: ชุดล่าสุด -> docs/03-testing/02-test-result/{วันนี้}-01-ncd-criteria-clinical-review.md
 */

const esc = (v: unknown): string =>
  v === null || v === undefined || v === "" ? "–" : String(v).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const BOX = "☐ ถูกต้อง  ☐ แก้เป็น: ……………";
const LEVEL_TH: Record<string, string> = {
  very_high: "สูงมาก", high: "สูง", moderate: "ปานกลาง", low: "ต่ำ", unknown: "ไม่ทราบ (ข้อมูลไม่พอ)",
};
const ORGAN_ORDER = ["kidney", "cardio", "eye", "foot", "hypoglycemia"];
const APPLIES_TH: Record<string, string> = { all: "ทุกราย", diabetes: "เฉพาะเบาหวาน" };

async function rows(sql: string, params: unknown[] = []): Promise<RowDataPacket[]> {
  const [r] = await mysqlPool.query<RowDataPacket[]>(sql, params);
  return r;
}

async function main(): Promise<void> {
  const setIdArg = process.argv[2] ? Number(process.argv[2]) : null;
  const [set] = setIdArg
    ? await rows("SELECT * FROM ncd_criteria_sets WHERE id = ?", [setIdArg])
    : await rows("SELECT * FROM ncd_criteria_sets ORDER BY id DESC LIMIT 1");
  if (!set) throw new Error("ไม่พบชุดเกณฑ์");
  const id = set.id;

  const bands = await rows("SELECT * FROM ncd_traffic_light_bands WHERE set_id = ? ORDER BY severity_rank", [id]);
  const comps = await rows(
    `SELECT d.*, (SELECT GROUP_CONCAT(icd10_prefix ORDER BY icd10_prefix) FROM ncd_complication_icd10_codes WHERE definition_id = d.id) AS prefixes
       FROM ncd_complication_definitions d WHERE d.set_id = ? ORDER BY d.id`, [id]);
  const rules = await rows("SELECT * FROM ncd_organ_risk_rules WHERE set_id = ? ORDER BY organ, eval_order", [id]);
  const conds = await rows(
    `SELECT c.* FROM ncd_organ_risk_conditions c JOIN ncd_organ_risk_rules r ON r.id = c.rule_id WHERE r.set_id = ? ORDER BY c.rule_id, c.seq`, [id]);
  const levels = await rows("SELECT * FROM ncd_overall_risk_levels WHERE set_id = ? ORDER BY eval_order", [id]);
  const lvConds = await rows(
    `SELECT c.* FROM ncd_overall_risk_conditions c JOIN ncd_overall_risk_levels l ON l.id = c.level_id WHERE l.set_id = ? ORDER BY c.level_id, c.seq`, [id]);
  const targets = await rows("SELECT * FROM ncd_control_targets WHERE set_id = ? ORDER BY id", [id]);
  const gaps = await rows("SELECT * FROM ncd_care_gaps WHERE set_id = ? ORDER BY id", [id]);
  const notes = await rows("SELECT * FROM ncd_criteria_notes WHERE set_id = ? ORDER BY id", [id]);
  const decisions = await rows("SELECT * FROM ncd_decision_items WHERE set_id = ? ORDER BY item_no", [id]);
  const windows = await rows("SELECT * FROM ncd_data_windows WHERE set_id = ? ORDER BY id", [id]);
  const [{ n: chartRows }] = await rows("SELECT COUNT(*) AS n FROM ncd_cvd_colorchart_thai");

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const out: string[] = [];
  const p = (...l: string[]) => out.push(...l);

  p(
    `# ชุดเกณฑ์ความเสี่ยง NCDs (ncd_*) — เอกสารสำหรับทีมแพทย์ตรวจสอบ`,
    ``,
    `> สร้างอัตโนมัติจากฐานข้อมูลเมื่อ ${today} (สคริปต์ \`backend/scripts/export-ncd-criteria-review.ts\`) — เนื้อหาในหัวข้อ 3–9 คือค่าที่ระบบใช้ประเมินผู้ป่วยจริง ณ ตอนนี้`,
    ``,
    `## 1. ทำไมต้องตรวจ และขอให้แพทย์ทำอะไร`,
    ``,
    `ชุดเกณฑ์นี้ใช้จัด **ระดับความเสี่ยงรวม ปิงปองจราจร ภาวะแทรกซ้อน และความเสี่ยงรายระบบ** ของผู้ป่วยในหน้ารายละเอียดผู้ป่วย (FR-07/08/09/15, NFR-04) ` +
      `ข้อกำหนดของระบบคือใช้ได้เฉพาะชุดที่ **แพทย์รับรองแล้ว** แต่ชุดนี้:`,
    ``,
    `- ร่างโดย AI (Claude) จากความรู้ทั่วไป ยังไม่ได้เทียบกับแนวทางฉบับล่าสุด และ **ยังไม่ผ่านการยืนยันจากทีมแพทย์** (ข้อความจากต้นฉบับ: “${esc(set.source_note)}”)`,
    `- ในระบบถูกกดสถานะ **“${set.status}”** แล้วโดยผู้ดูแลระบบเมื่อ ${esc(set.certified_at instanceof Date ? set.certified_at.toISOString() : set.certified_at)} ` +
      `แต่ระบบไม่ได้เก็บว่าแพทย์ท่านใดตรวจ — การตรวจในเอกสารนี้จึงเป็นการตรวจจริงครั้งแรก`,
    ``,
    `**สิ่งที่ขอ**: (ก) ตอบ 10 ประเด็นตัดสินใจในหัวข้อ 2.1 (ข) พิจารณาข้อสังเกตในหัวข้อ 2.2 (ค) ไล่ดูตารางเกณฑ์หัวข้อ 3–9 ทีละแถว ติ๊ก “ถูกต้อง” หรือเขียนค่าที่ถูก ` +
      `(ง) อ่านหัวข้อ 10 เพื่อทราบว่าระบบยังประเมินข้อใดไม่ได้ (ไม่ต้องแก้เกณฑ์ แต่ต้องรู้ว่าผลที่เห็นอาจเป็นขอบล่าง)`,
    ``,
    `| รายการ | ค่า |`,
    `|---|---|`,
    `| ชุดเกณฑ์ | ${esc(set.name)} (รหัส \`${esc(set.code)}\`, id ${id}) |`,
    `| สถานะในระบบ | ${esc(set.status)} |`,
    `| แหล่งอ้างอิงที่ร่างระบุไว้ | ${esc(set.source_note).slice(0, 400)} |`,
    ``,
    `**แนวทางที่ควรใช้เทียบ** (ตามที่ร่างอ้างไว้): แนวทางเวชปฏิบัติโรคเบาหวาน พ.ศ. 2566 · แนวทางโรคความดันโลหิตสูงของสมาคมความดันโลหิตสูงแห่งประเทศไทย · KDIGO (โรคไตเรื้อรัง) · Thai CV Risk Score · ปิงปองจราจร`,
    ``
  );

  // ---- 2.1 ประเด็นตัดสินใจ ----
  p(`## 2. ประเด็นที่ต้องการคำตอบจากแพทย์`, ``, `### 2.1 ประเด็นตัดสินใจ 10 ข้อของร่าง`, ``,
    `คอลัมน์ “สถานะในระบบ” คือที่บันทึกไว้เดิม (ทุกข้อเป็น “ใช้ตามร่าง” ยกเว้นข้อ 10) — ไม่มีบันทึกว่าใครตัดสิน จึงขอให้แพทย์ยืนยันใหม่`, ``,
    `| # | ประเด็น | ค่าตามร่าง (ที่ระบบใช้) | ทางเลือกอื่น | สถานะในระบบ | คำตอบของแพทย์ |`, `|---|---|---|---|---|---|`);
  for (const d of decisions) {
    p(`| ${d.item_no} | ${esc(d.topic_th)}${d.note_th ? ` <br>⚠ ${esc(d.note_th)}` : ""} | ${esc(d.draft_value_th)} | ${esc(d.alternative_th)} | ${esc(d.decision)} | ☐ ตามร่าง  ☐ ทางเลือกอื่น  ☐ อื่นๆ ……… |`);
  }
  p(``, `> ข้อ 4 มีผลต่อจำนวนผู้ป่วยกลุ่มสีดำมากที่สุด (ระบบนับ eGFR < 60 ต่อเนื่อง ≥ 90 วัน เป็นภาวะแทรกซ้อนสีดำ = นับ CKD ระยะ G3a แล้ว) · ข้อ 10 ในระบบสถานะ “แก้ไขแล้ว” แต่ข้อความยังเป็นของเดิม ไม่ทราบว่าแก้เป็นอะไร`, ``);

  // ---- 2.2 ข้อสังเกต ----
  p(`### 2.2 ข้อสังเกตจากการอ่านเกณฑ์ (ขอให้แพทย์พิจารณา — ไม่ใช่ข้อสรุปว่าผิด)`, ``,
    `ข้อสังเกตเหล่านี้ได้จากการเทียบเกณฑ์กันเองและกับโค้ด ไม่ใช่การรับรองทางคลินิก`, ``,
    `| # | ข้อสังเกต | คำตอบของแพทย์ |`, `|---|---|---|`,
    `| O1 | ร่างระบุอ้างอิง “ปิงปองจราจร 7 สี” แต่ชุดนี้มี **5 สี** (เขียวเข้ม เหลือง ส้ม แดง ดำ) — ตั้งใจใช้ 5 สี หรือต้องแยกสีเพิ่ม (เช่น ขาว/เขียวอ่อน/แดงเข้ม) ตามแนวทางที่หน่วยบริการใช้? | ☐ 5 สีถูกต้อง  ☐ ต้องแก้ |`,
    `| O2 | ภาวะแทรกซ้อนไต (สีดำ) นับรหัส **N18 ทุกระยะ** (รวม N18.1–N18.2) และ **E1x.2 ทุกรหัส** — ต้องการนับทุกระยะ หรือเฉพาะ CKD ระยะที่กำหนด (เกี่ยวกับข้อ 4) | ☐ ตามร่าง  ☐ แก้ |`,
    `| O3 | เป้า LDL < 70 mg/dL ในผู้ที่มีโรคหัวใจ/สมอง/PAD — ยืนยันเทียบกับแนวทางที่ใช้ (บางแนวทางตั้งเป้าต่ำกว่านี้ในกลุ่มเสี่ยงสูงมาก) | ☐ ตามร่าง  ☐ แก้ |`,
    `| O4 | สูตร eGFR ใช้ CKD-EPI **2009** (ข้อ 7) — ฉบับ 2021 ไม่มีสัมประสิทธิ์เชื้อชาติ และหน่วยบริการบางแห่งใช้ค่าที่ห้องแล็บรายงาน | ☐ 2009  ☐ 2021  ☐ ค่าแล็บ |`,
    `| O5 | ความเสี่ยงตา ปัจจัย “ความดันเกินเป้า” — เป้าความดันของผู้ป่วยเบาหวานในตารางเป้าหมายคือ < 130/80 แต่ระบบนับ “เกินเป้า” เมื่ออยู่สีเหลืองขึ้นไป (≥ 140/90) | ☐ ใช้ ≥ 140/90  ☐ ใช้ ≥ 130/80 |`,
    `| O6 | ความเสี่ยงหัวใจ “สูง” ทันทีเมื่อ eGFR < 45, LDL ≥ 190 หรือสูบบุหรี่ร่วมกับเบาหวาน และมีผลให้ระดับรวม “สูงมาก” (ข้อ 5) — ยืนยันว่าเข้มเหมาะสม | ☐ ตามร่าง  ☐ แก้ |`,
    `| O7 | ระดับรวม “ปานกลาง” เมื่อสีเหลือง **หรือ** care gap ≥ 2 จาก 10 รายการ — ยืนยันว่า 2 รายการเหมาะสมกับภาระงานของคลินิก | ☐ ตามร่าง  ☐ แก้ |`,
    `| O8 | น้ำตาลต่ำนับเฉพาะรหัส E16.0–E16.2 ภายใน 2 ปี — ต้องการรวมรหัสอื่นหรือไม่ | ☐ ตามร่าง  ☐ แก้ |`,
    ``
  );

  // ---- 3 ปิงปอง ----
  p(`## 3. ปิงปองจราจร (สีของผู้ป่วย)`, ``,
    `ผู้ป่วยได้สีเดียว = สีที่แย่ที่สุดระหว่างความดันครั้งล่าสุด กับระดับน้ำตาล; มีภาวะแทรกซ้อนสีดำ = สีดำทันที`, ``,
    `| ลำดับ | สี | ความดัน (mmHg) | HbA1c (%) | FBS (mg/dL) | หมายเหตุ | ตรวจ |`, `|---|---|---|---|---|---|---|`);
  for (const b of bands) {
    p(`| ${b.severity_rank} | ${esc(b.name_th)} | ${esc(b.bp_text)} | ${esc(b.hba1c_text)} | ${esc(b.fbs_text)} | ${esc(b.note)} | ${BOX} |`);
  }
  p(``);

  // ---- 4 ภาวะแทรกซ้อน ----
  p(`## 4. ภาวะแทรกซ้อน (รหัส ICD-10 / ผลแล็บ / ผลคัดกรอง)`, ``,
    `“สีดำ” = ถ้ามีข้อนี้ ผู้ป่วยเป็นสีดำทันที; ข้อที่ไม่ใช่สีดำจะไปนับในความเสี่ยงรายระบบที่ระบุ`, ``,
    `| รหัส | ภาวะ | แหล่งข้อมูล | นับสีดำ | นับในความเสี่ยง | ย้อนหลัง | รหัส ICD-10 ที่ใช้ (prefix) | ตรวจ |`, `|---|---|---|---|---|---|---|---|`);
  for (const c of comps) {
    p(`| ${esc(c.code)} | ${esc(c.name_th)}${c.note ? ` <br>_${esc(c.note)}_` : ""} | ${esc(c.source_type)} | ${c.makes_black ? "**ใช่**" : "ไม่"} | ${esc(c.counted_in)} | ${c.lookback_months ? c.lookback_months + " เดือน" : "–"} | ${esc(c.codes_text ?? c.prefixes)} | ${BOX} |`);
  }
  p(``);

  // ---- 5 รายระบบ ----
  p(`## 5. ความเสี่ยงรายระบบ`, ``,
    `ตรวจจากบนลงล่าง เข้าเงื่อนไขแรกที่ตรงก็จัดระดับนั้น`, ``);
  const organTh: Record<string, string> = {};
  for (const r of rules) organTh[r.organ] = r.organ_name_th;
  for (const organ of ORGAN_ORDER.filter((o) => organTh[o])) {
    p(`### 5.${ORGAN_ORDER.indexOf(organ) + 1} ${organTh[organ]} (\`${organ}\`)`, ``,
      `| ระดับ | ใช้กับ | เงื่อนไข (ข้อใดข้อหนึ่ง ยกเว้นระบุไว้) | ตรวจ |`, `|---|---|---|---|`);
    for (const r of rules.filter((x) => x.organ === organ)) {
      const list = conds.filter((c) => c.rule_id === r.id).map((c) => `• ${esc(c.description_th)}`).join("<br>");
      p(`| **${LEVEL_TH[r.risk_level] ?? r.risk_level}** <br>${esc(r.summary_th)} | ${APPLIES_TH[r.applies_to] ?? r.applies_to} | ${list} | ${BOX} |`);
    }
    p(``);
  }

  // ---- 6 ระดับรวม ----
  p(`## 6. ระดับความเสี่ยงรวม และข้อเสนอการดูแล`, ``,
    `ตรวจจากสูงมากลงมา เข้าเงื่อนไขแรกที่ตรงก็จัดระดับนั้น`, ``,
    `| ระดับ | เงื่อนไข (ข้อใดข้อหนึ่ง) | ข้อเสนอการดูแลที่ระบบแสดง | ตรวจ |`, `|---|---|---|---|`);
  for (const l of levels) {
    const list = lvConds.filter((c) => c.level_id === l.id).map((c) => `• ${esc(c.description_th)}`).join("<br>");
    p(`| **${LEVEL_TH[l.risk_level] ?? l.risk_level}** | ${list} | ${esc(l.proposed_action_th)} | ${BOX} |`);
  }
  p(``);

  // ---- 7 เป้าหมาย ----
  p(`## 7. เป้าหมายการควบคุม`, ``,
    `| ตัวชี้วัด | กลุ่มผู้ป่วย | เป้า | ฐานค่าที่ใช้ | ตรวจ |`, `|---|---|---|---|---|`);
  for (const t of targets) {
    const target = `${t.comparator === "lt" ? "<" : t.comparator} ${Number(t.target_value)}${t.target_value_secondary ? "/" + Number(t.target_value_secondary) : ""} ${esc(t.unit)}`;
    p(`| ${esc(t.indicator)} | ${esc(t.population_th)}${t.condition_th ? ` (${esc(t.condition_th)})` : ""} | ${target} | ${esc(t.basis_th)} | ${BOX} |`);
  }
  p(``);

  // ---- 8 care gap ----
  p(`## 8. ช่องว่างการดูแล (care gap) — 1 รายการ = 1 คะแนน`, ``,
    `| รหัส | รายการ | ถือว่าขาดเมื่อ | ใช้กับ | ตรวจ |`, `|---|---|---|---|---|`);
  for (const g of gaps) {
    p(`| ${esc(g.code)} | ${esc(g.name_th)} | ${esc(g.missing_condition_th)} | ${APPLIES_TH[g.applies_to] ?? g.applies_to} | ${BOX} |`);
  }
  p(``);

  // ---- 9 สมมติฐาน ----
  p(`## 9. สมมติฐาน ช่วงเวลาข้อมูล และหมายเหตุของเกณฑ์`, ``, `### 9.1 หมายเหตุ`, ``, `| หัวข้อ | ข้อความ | ตรวจ |`, `|---|---|---|`);
  for (const n of notes) p(`| ${esc(n.topic)} | ${esc(n.note_th)} | ${BOX} |`);
  p(``, `### 9.2 ช่วงเวลาของข้อมูลที่ใช้`, ``, `| ข้อมูล | ช่วงเวลา | ตารางต้นทาง | ตรวจ |`, `|---|---|---|---|`);
  for (const w of windows) p(`| ${esc(w.data_item_th)} | ${esc(w.window_th)} | ${esc(w.hosxp_tables)} | ${BOX} |`);
  p(``, `### 9.3 ตารางสี Thai CV Risk`, ``,
    `ระบบใช้ตารางค้นหา \`ncd_cvd_colorchart_thai\` จำนวน ${chartRows} แถว (อายุ × เพศ × เบาหวาน × ความดัน × cholesterol × สูบบุหรี่ → ระดับ 1–5) ` +
      `**ยังไม่มีบันทึกแหล่งที่มาของตารางนี้** — ขอให้ยืนยันว่าตรงกับตารางสี Thai CV Risk ที่หน่วยบริการยอมรับ  ☐ ตรงกัน  ☐ ต้องเปลี่ยนตาราง`, ``);

  // ---- 10 ----
  p(`## 10. ระบบประเมินจริงอย่างไร — ข้อที่แตกต่างจากเกณฑ์ข้างต้น`, ``,
    `ได้จากการอ่านโค้ดประเมิน (\`backend/src/services/ncdRiskAssessment.service.ts\`) เทียบกับเกณฑ์ ณ ${today} ` +
      `ข้อเหล่านี้ **ไม่ใช่เรื่องที่แพทย์ต้องแก้เกณฑ์** แต่มีผลต่อการอ่านผลของระบบ และทีมพัฒนาต้องตัดสินใจว่าจะแก้ระบบหรือแก้เกณฑ์`, ``,
    `| # | เกณฑ์ระบุ | ระบบทำจริง |`, `|---|---|---|`,
    `| D1 | Thai CV Risk ใช้ความดันตัวบน **เฉลี่ย 3 ครั้ง**; ถ้าไม่มีข้อมูลสูบบุหรี่ให้คิดเหมือนไม่สูบ | ใช้ความดัน **ครั้งล่าสุด**; ถ้าไม่มีข้อมูลสูบบุหรี่ อายุ < 40 หรือไม่มี Total cholesterol จะ **ไม่คำนวณ** (แสดงว่าประเมินไม่ได้) และจับค่าเข้าช่องตาราง (อายุตามทศวรรษ, cholesterol ช่องที่ใกล้ที่สุด) |`,
    `| D2 | ระดับน้ำตาลใช้ HbA1c ถ้าไม่มีใน 12 เดือนจึงใช้ FBS; ใช้เฉพาะเบาหวาน | ใช้สีที่แย่ที่สุดระหว่าง HbA1c ล่าสุดกับ FBS ล่าสุด **และใช้กับทุกราย** ไม่ตรวจว่าเป็นเบาหวานหรือไม่ |`,
    `| D3 | ข้อมูลจำกัดช่วงเวลา (12 เดือน / 3 ปี / 180 วัน ตามหัวข้อ 9.2) | ชั้นประเมินและชั้นดึงข้อมูลไม่พบการกรองตามช่วงเวลา — ใช้ค่าล่าสุดเท่าที่มี |`,
    `| D4 | ความเสี่ยงไต: eGFR ลดลง ≥ 25% และเปลี่ยนระยะ | **ไม่ได้ประเมิน** (ประเมินเฉพาะ eGFR ลดลง ≥ 5 หน่วย/ปี) |`,
    `| D5 | เบาหวาน ≥ 10 ปี, ABI, monofilament, เท้าผิดรูป, การใช้ insulin/sulfonylurea, Potassium, care gap, เป้าหมายการควบคุม | **ยังไม่ถูกนำมาประเมิน** (UACR: HOSxP ไม่มี จึงใช้ **uPCR ≥ 150 mg/g แทน UACR ≥ 30** — ค่าเทียบนี้อ้างแนวทาง KDIGO **โปรดแพทย์ยืนยัน**; ถ้าไม่มีผล uPCR จะแสดงว่าประเมินไม่ได้) — ความเสี่ยงน้ำตาลต่ำแสดง “ไม่ทราบ” เสมอ; ระดับรวมที่ไม่ใช่ “สูงมาก” ถูกติดป้าย **ไม่ครบ (เป็นขอบล่าง)** |`,
    `| D6 | ความเสี่ยงเท้าตามเกณฑ์ย่อย | ใช้ **ระดับที่ผู้ตรวจบันทึกไว้ใน HOSxP** (ต่ำ/ปานกลาง/สูง/พบแผล) แทน; ความเสี่ยงตาใช้ผลคัดกรอง NPDR/PDR ขึ้นไป |`,
    `| D7 | หมายเหตุ \`data_availability\` ระบุว่าไม่มีตาราง ovstdiag/iptdiag/opitemrece | ล้าสมัย: ฐานข้อมูลปัจจุบันมีตาราง ovstdiag และ opitemrece แล้ว (และมีผล Urine Microalbumin) แต่ระบบยังไม่ใช้ข้อมูลยาในการประเมินความเสี่ยง (ใช้ uPCR แทน UACR แล้ว) |`,
    `| D8 | — | ฐานข้อมูลที่ใช้ตอนนี้เป็นชุดตัวอย่าง **40 ผู้ป่วย** จึงยังไม่ใช่การพิสูจน์ว่าเกณฑ์เหมาะกับข้อมูลจริงของหน่วยบริการ |`,
    ``
  );

  // ---- 11 ลงนาม ----
  p(`## 11. ผลการตรวจและการดำเนินการต่อ`, ``,
    `| ผู้ตรวจ (ชื่อ-สกุล / เลขที่ใบอนุญาต) | ตำแหน่ง/สาขา | วันที่ตรวจ | ลายมือชื่อ |`, `|---|---|---|---|`,
    `| | | | |`, `| | | | |`, ``,
    `**ผลโดยรวม**: ☐ ใช้ตามร่างทั้งหมด  ☐ ใช้ได้เมื่อแก้ตามที่ระบุ  ☐ ยังใช้ไม่ได้`, ``,
    `**หลังแพทย์ตรวจเสร็จ ทีมพัฒนาต้องทำ**: (1) แก้ค่าตามที่แพทย์ระบุในตารางเกณฑ์ (2) อัปเดต \`source_note\` ให้ระบุชื่อผู้ตรวจ/วันที่/แนวทางที่ใช้เทียบ ` +
      `(3) ยืนยันสถานะ “certified” ของชุดที่แก้แล้วในหน้ารับรองชุดเกณฑ์ (ผู้ดูแลระบบเท่านั้น) (4) รันเอกสารนี้ซ้ำเพื่อเก็บฉบับที่ตรวจแล้ว`, ``
  );

  const outPath = process.argv[3]
    ? path.resolve(process.argv[3])
    : path.resolve(__dirname, "../../docs/03-testing/02-test-result", `${today.replace(/-/g, "")}-01-ncd-criteria-clinical-review.md`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, out.join("\n"), "utf8");
  console.log(`เขียนเอกสารแล้ว: ${outPath} (${out.length} บรรทัด)`);
  await mysqlPool.end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
