import type { CareGapDefinition, CareGapParams } from "../repositories/ncdRiskCriteria.repository";
import type { DatedValue } from "../repositories/hosxpPatients.repository";

/**
 * ประเมิน care gap (ช่องว่างการดูแล) ของผู้ป่วยตามนิยามในชุดเกณฑ์ ncd_* (ตาราง ncd_care_gaps + ncd_care_gap_params)
 *
 * ฟังก์ชันหลัก assessCareGaps เป็น pure function (ไม่แตะฐานข้อมูล) เพื่อทดสอบได้ — ส่วนดึงข้อมูลอยู่ที่
 * careGapInputs.repository.ts (ยังไม่มี endpoint/หน้าจอ — ดู spec FR-21–FR-23 และ detailed-design/care-gap-patient-detail.md)
 *
 * ค่านิยามตัวเลขทุกตัว (ช่วงย้อนหลังตรวจ, ช่วงยา, ช่วงนัด, อายุขั้นต่ำ statin, ค่าเทียบ uPCR) อ่านจากชุดเกณฑ์ที่แพทย์รับรอง
 * (CareGapParams) — ห้ามกำหนดตายตัวในโค้ด: ชุดที่ไม่มีค่านั้นให้รายการที่ต้องใช้เป็น "unknown" พร้อมเหตุผล ไม่ fallback
 *
 * หลักการ: ไม่เดาว่า "ไม่ขาด" เมื่อข้อมูลไม่พอ — คืนสถานะ "unknown" พร้อมเหตุผลแทน
 *  - UACR: HOSXP ไม่มี UACR (mg/g) — ใช้ uPCR (Urine Protein/Creatinine Ratio) แทน โดยใช้ค่าเทียบจากชุดเกณฑ์
 *    (ปัจจุบัน uPCR ≥ 150 mg/g ≈ UACR ≥ 30 ตามแนวทาง KDIGO) ระบบแสดงป้ายเตือน (upcrWarning) เมื่อนำค่าเทียบมาตัดสิน
 *    และชุดที่ใช้ยังไม่มีบันทึกการยืนยันจากแพทย์ครบ ผล uPCR ต้องมีหน่วยที่แปลงเป็น mg/g ได้ ถ้าแปลงไม่ได้จะนับเป็น
 *    "เคยตรวจ" แต่ตัดสินเงื่อนไขตัวเลขไม่ได้
 *  - ถ้าไม่มี uPCR จึงถอยไปใช้ Urine Microalbumin (mg/L, ผลกึ่งปริมาณ) ซึ่งตอบได้แค่ว่า "เคยตรวจหรือไม่"
 *  - ประชากร: อ่านรหัสวินิจฉัยดิบ E10–E14 / I10–I15 ของผู้ป่วยโดยตรง ไม่ผ่านการจัดกลุ่มโรคของผลประเมินความเสี่ยง (NCDGroup ซึ่งขยายเป็น I10–I15 แล้ว 2026-12-14)
 */

/**
 * ค่าเทียบ uPCR ที่ใช้เฉพาะ **ผลประเมินความเสี่ยงหลัก** (ncdRiskAssessment.service.ts) — ไม่ใช่เส้นทาง care gap
 * (care gap อ่านค่าเทียบจากชุดเกณฑ์ CareGapParams.upcrEquivalentMgPerG) เส้นทางความเสี่ยงหลักยังไม่ได้ย้ายไปอ่านจากชุดเกณฑ์
 */
export const UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G = 150;

/**
 * แปลงผล uPCR เป็น mg/g จากข้อความผลแล็บและหน่วย — คืน null เมื่อแปลงไม่ได้ (ไม่ใช่ตัวเลข / หน่วยไม่รู้จัก)
 * รองรับ "mg/g", "mg/gCr", "g/g" และ "mg/mg" (×1000) และผลรูป "<150" (ต่ำกว่าเกณฑ์) / ">500"
 * @param equivalentMgPerG ค่าเทียบที่ใช้ตัดสินผลรูป "<x" (null = ไม่ทราบค่าเทียบ จึงตัดสิน "<x" ไม่ได้) ค่าเริ่มต้น = ค่าของเส้นทางความเสี่ยงหลัก
 */
export function upcrToMgPerG(
  result: unknown,
  unit: unknown,
  equivalentMgPerG: number | null = UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G
): number | null {
  const text = String(result ?? "").trim();
  const m = /^([<>]?)\s*(\d+(?:\.\d+)?)$/.exec(text.replace(/,/g, ""));
  if (!m) return null;
  const u = String(unit ?? "").toLowerCase().replace(/\s+/g, "");
  let factor: number;
  if (/^mg\/g(m|cr|creat\w*)?$/.test(u)) factor = 1;
  else if (/^(g\/g(m|cr|creat\w*)?|mg\/mg)$/.test(u)) factor = 1000;
  else return null;
  const value = Number(m[2]) * factor;
  if (m[1] === "<") return equivalentMgPerG !== null && value <= equivalentMgPerG ? 0 : null; // "<x" ตัดสินได้เฉพาะเมื่อ x ไม่เกินเกณฑ์
  return value;
}

export type GapStatus = "gap" | "ok" | "unknown" | "not_applicable";

export interface CareGapItem {
  code: string;
  nameTh: string;
  status: GapStatus;
  reason: string;
}

export interface CareGapResult {
  hn: string;
  asOf: string;
  /** ผู้ป่วยอยู่ในประชากรของเกณฑ์ (มีรหัสเบาหวาน E10–E14 หรือความดัน I10–I15) */
  inPopulation: boolean;
  isDiabetes: boolean;
  items: CareGapItem[];
  gapCount: number;
  unknownCount: number;
  /**
   * ต้องแสดงป้ายเตือน "ใช้ uPCR แทน UACR ซึ่งยังไม่ผ่านการยืนยันจากแพทย์" (FR-23) — true เมื่อมีรายการที่ใช้ค่าเทียบ uPCR ตัดสิน
   * และชุดที่ใช้ไม่มีบันทึกการยืนยันครบ/ค่าที่ยืนยันไม่ตรงกับค่าเทียบที่ใช้ (ไม่มีค่าตั้งระบบแยกเพื่อปิดป้าย)
   */
  upcrWarning: boolean;
}

export type DrugClass = "statin" | "acei_arb" | "sglt2i";

export interface CareGapInput {
  hn: string;
  /** วันที่ประเมิน YYYY-MM-DD */
  asOf: string;
  age: number | null;
  diagnosisCodes: string[];
  labs: {
    hba1c: DatedValue[];
    egfr: DatedValue[];
    creatinine: DatedValue[];
    ldl: DatedValue[];
    totalCholesterol: DatedValue[];
  };
  /** ผล uPCR ที่มีผล พร้อมค่าที่แปลงเป็น mg/g แล้ว (null = แปลงไม่ได้) */
  upcrTests: { date: string; mgPerG: number | null }[];
  /** วันที่ตรวจ Urine Microalbumin ที่มีผล (ไม่ใช่ UACR — ใช้เป็นตัวสำรองเมื่อไม่มี uPCR) */
  urineMicroalbuminDates: string[];
  eyeScreenDate: string | null;
  footScreenDate: string | null;
  /** วันที่จ่ายยาล่าสุดของแต่ละกลุ่มยา (null = ไม่เคยจ่าย) */
  lastDispensed: Record<DrugClass, string | null>;
  /** วันนัดหมาย (YYYY-MM-DD) — การมาตามนัดตัดสินในฟังก์ชันประเมินด้วยช่วง grace จากชุดเกณฑ์ */
  appointments: { date: string }[];
  /** วันที่มา visit (YYYY-MM-DD) ใช้เทียบกับวันนัด */
  visitDates: string[];
}

const DRUG_PATTERNS: [DrugClass, RegExp][] = [
  ["statin", /(simva|atorva|rosuva|prava|pitava|lova|fluva)statin/i],
  [
    "acei_arb",
    /(enalapril|captopril|lisinopril|perindopril|ramipril|benazepril|quinapril|imidapril|fosinopril|lo[r]?sartan|valsartan|irbesartan|candesartan|telmisartan|olmesartan|azilsartan|eprosartan)/i,
  ],
  ["sglt2i", /(dapagliflozin|empagliflozin|canagliflozin|ertugliflozin|sotagliflozin)/i],
];

/** จัดกลุ่มยาจากชื่อการค้า/ชื่อสามัญ (ไม่ตรงกลุ่มใดเลย = null) */
export function classifyDrug(name: string | null, genericName: string | null): DrugClass | null {
  const text = `${name ?? ""} ${genericName ?? ""}`;
  for (const [cls, re] of DRUG_PATTERNS) if (re.test(text)) return cls;
  return null;
}

const toUtc = (d: string): number => Date.parse(`${d}T00:00:00Z`);
const DAY = 86400000;

function subtractMonths(date: string, months: number): string {
  const d = new Date(toUtc(date));
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

/** วันที่อยู่ในช่วง [asOf - months, asOf] (นับเฉพาะผลที่ไม่เกินวันประเมิน) */
const withinMonths = (date: string, asOf: string, months: number): boolean =>
  date <= asOf && date >= subtractMonths(asOf, months);

const withinDays = (date: string, asOf: string, days: number): boolean =>
  date <= asOf && toUtc(asOf) - toUtc(date) <= days * DAY;

const anyWithin = (dates: string[], asOf: string, months: number): boolean =>
  dates.some((d) => withinMonths(d, asOf, months));

/** บันทึกยืนยันค่าเทียบของชุด "ครบและตรงกับค่าเทียบที่ใช้ตัดสิน" หรือไม่ — ถ้าไม่ครบ/ไม่ตรง ถือว่ายังไม่ยืนยัน (ป้ายเตือนยังแสดง) */
export function isUpcrEquivalenceConfirmed(params: CareGapParams): boolean {
  const c = params.upcrConfirmation;
  return (
    c !== null &&
    c.confirmedBy.trim() !== "" &&
    c.confirmedAt.trim() !== "" &&
    Number.isFinite(c.confirmedValue) &&
    c.confirmedValue === params.upcrEquivalentMgPerG
  );
}

export function assessCareGaps(input: CareGapInput, defs: CareGapDefinition[], params: CareGapParams | null): CareGapResult {
  const { asOf, labs } = input;
  // ประชากรอ่านจากรหัสวินิจฉัยดิบ (ไม่ผ่าน NCDGroup ที่กลุ่มความดันคือ I10–I15 เช่นกัน) — ตามคำตัดสิน 2026-12-14
  const has = (prefixes: string[]) => input.diagnosisCodes.some((c) => prefixes.some((p) => c.startsWith(p)));
  const isDiabetes = has(["E10", "E11", "E12", "E13", "E14"]);
  const isHt = has(["I10", "I11", "I12", "I13", "I14", "I15"]);
  const inPopulation = isDiabetes || isHt;

  const heart = has(["I50"]);
  let usedUpcrEquivalence = false;

  const items: CareGapItem[] = defs.map((def) => {
    const mk = (status: GapStatus, reason: string): CareGapItem => ({ code: def.code, nameTh: def.nameTh, status, reason });

    if (!inPopulation) return mk("not_applicable", "ไม่มีรหัสเบาหวาน/ความดัน (อยู่นอกประชากรของเกณฑ์)");
    if (def.appliesTo === "diabetes" && !isDiabetes) return mk("not_applicable", "ใช้กับผู้ป่วยเบาหวานเท่านั้น");
    // ห้าม fallback เป็นค่าตายตัว: ชุดที่ไม่มีค่านิยาม care gap → ตัดสินไม่ได้
    if (!params) return mk("unknown", "ชุดเกณฑ์ที่ใช้ไม่มีค่านิยาม care gap (ช่วงย้อนหลัง/ช่วงยา/ช่วงนัด/อายุ statin/ค่าเทียบ uPCR) จึงตัดสินไม่ได้");

    const months = params.lookbackMonths;
    const medDays = params.medWindowDays;
    const equiv = params.upcrEquivalentMgPerG;

    const onDrug = (cls: DrugClass): boolean => {
      const last = input.lastDispensed[cls];
      return last !== null && withinDays(last, asOf, medDays);
    };
    const latestEgfr = (): number | undefined =>
      [...labs.egfr].filter((p) => withinMonths(p.date, asOf, months)).sort((a, b) => a.date.localeCompare(b.date)).pop()?.value;
    /** uPCR ล่าสุดที่แปลงเป็น mg/g ได้ภายในช่วง — ใช้ตัดสินเงื่อนไข "UACR ≥ 30" แทน UACR */
    const latestUpcr = (): { date: string; mgPerG: number } | undefined =>
      input.upcrTests
        .filter((t): t is { date: string; mgPerG: number } => t.mgPerG !== null && withinMonths(t.date, asOf, months))
        .sort((a, b) => a.date.localeCompare(b.date))
        .pop();
    const upcrHigh = (u: { mgPerG: number }) => u.mgPerG >= equiv;
    const noUpcr = "ไม่มีผล uPCR (mg/g) ที่แปลงหน่วยได้ จึงตัดสินเงื่อนไข UACR ≥ 30 ไม่ได้";

    const lacked = (what: string) => mk("gap", `ไม่พบ${what} ใน ${months} เดือน`);
    const found = (what: string) => mk("ok", `พบ${what} ใน ${months} เดือน`);

    switch (def.code) {
      case "HBA1C":
        return anyWithin(labs.hba1c.map((p) => p.date), asOf, months) ? found("ผล HbA1c") : lacked("ผล HbA1c");
      case "EGFR":
        return anyWithin([...labs.creatinine, ...labs.egfr].map((p) => p.date), asOf, months)
          ? found("ผล Creatinine/eGFR")
          : lacked("ผล Creatinine/eGFR");
      case "UACR":
        // HOSXP ไม่มี UACR: ใช้ uPCR แทน; ถ้าไม่มี uPCR ถอยไปใช้ Urine Microalbumin (ตอบได้แค่ว่าเคยตรวจ)
        if (anyWithin(input.upcrTests.map((t) => t.date), asOf, months)) return found("ผล uPCR (ใช้แทน UACR)");
        return anyWithin(input.urineMicroalbuminDates, asOf, months)
          ? mk("ok", `พบผล Urine Microalbumin ใน ${months} เดือน (ไม่ใช่ UACR mg/g — ใช้แทนเพื่อตอบว่าตรวจแล้วเท่านั้น)`)
          : lacked("ผล uPCR/Urine Microalbumin");
      case "LIPID":
        return anyWithin([...labs.ldl, ...labs.totalCholesterol].map((p) => p.date), asOf, months)
          ? found("ผลไขมัน (LDL/Total cholesterol)")
          : lacked("ผลไขมัน (LDL/Total cholesterol)");
      case "EYE_SCREEN":
        return input.eyeScreenDate && withinMonths(input.eyeScreenDate, asOf, months) ? found("การคัดกรองตา") : lacked("การคัดกรองตา");
      case "FOOT_SCREEN":
        return input.footScreenDate && withinMonths(input.footScreenDate, asOf, months) ? found("การคัดกรองเท้า") : lacked("การคัดกรองเท้า");
      case "STATIN":
        if (input.age === null) return mk("unknown", "ไม่ทราบอายุ");
        if (input.age < params.statinAgeMin) return mk("not_applicable", `อายุต่ำกว่า ${params.statinAgeMin} ปี`);
        return onDrug("statin")
          ? mk("ok", `มีการจ่าย statin ภายใน ${medDays} วัน`)
          : mk("gap", `ไม่พบการจ่าย statin ภายใน ${medDays} วัน (ร่างเกณฑ์ยังไม่ยกเว้นผู้มีข้อห้ามใช้ยา)`);
      case "ACEI_ARB": {
        // เงื่อนไข: UACR ≥ 30 (ใช้ uPCR ≥ ค่าเทียบของชุดแทน) และไม่ได้รับยา — ถ้าได้รับยาอยู่แล้วไม่ขาดแน่นอน
        if (onDrug("acei_arb")) return mk("ok", "ได้รับ ACEi/ARB อยู่แล้ว");
        const u = latestUpcr();
        if (!u) return mk("unknown", `ไม่ได้รับ ACEi/ARB แต่${noUpcr}`);
        usedUpcrEquivalence = true;
        return upcrHigh(u)
          ? mk("gap", `uPCR ${u.mgPerG} mg/g (≥ ${equiv} ใช้แทน UACR ≥ 30) และไม่ได้รับ ACEi/ARB`)
          : mk("ok", `uPCR ${u.mgPerG} mg/g (< ${equiv}) ไม่เข้าเงื่อนไข UACR ≥ 30`);
      }
      case "SGLT2I": {
        if (onDrug("sglt2i")) return mk("ok", "ได้รับ SGLT2i อยู่แล้ว");
        const egfr = latestEgfr();
        if (heart) return mk("gap", "มีรหัสหัวใจล้มเหลว (I50) และไม่ได้รับ SGLT2i");
        if (egfr !== undefined && egfr >= 20 && egfr < 60) return mk("gap", `eGFR ${egfr} (20–59) และไม่ได้รับ SGLT2i`);
        const u = latestUpcr();
        if (u && upcrHigh(u)) {
          usedUpcrEquivalence = true;
          return mk("gap", `uPCR ${u.mgPerG} mg/g (≥ ${equiv} ใช้แทน UACR ≥ 30) และไม่ได้รับ SGLT2i`);
        }
        if (u && egfr !== undefined) {
          usedUpcrEquivalence = true;
          return mk("ok", `eGFR ${egfr} และ uPCR ${u.mgPerG} mg/g ไม่เข้าเงื่อนไข`);
        }
        return mk("unknown", `${egfr === undefined ? `ไม่มี eGFR ใน ${months} เดือน และ` : "eGFR ไม่เข้าเงื่อนไข แต่"}${noUpcr}`);
      }
      case "APPT_ADHERENCE": {
        // เฉพาะนัดที่ช่วง ± grace ปิดแล้ว (ยังไม่ถึงวันตัดสินจะยังไม่นับว่าขาด) ดู 2 นัดล่าสุด
        const grace = params.apptGraceDays;
        const visitTimes = input.visitDates.map(toUtc);
        const closed = input.appointments
          .filter((a) => toUtc(asOf) - toUtc(a.date) > grace * DAY)
          .map((a) => ({ date: a.date, attended: visitTimes.some((v) => Math.abs(v - toUtc(a.date)) <= grace * DAY) }))
          .sort((a, b) => a.date.localeCompare(b.date));
        if (closed.length < 2) return mk("not_applicable", "มีนัดที่ครบกำหนดแล้วน้อยกว่า 2 ครั้ง");
        const [a, b] = closed.slice(-2);
        return !a.attended && !b.attended
          ? mk("gap", `ขาด 2 นัดล่าสุดติดกัน (${a.date}, ${b.date})`)
          : mk("ok", "ไม่ได้ขาด 2 นัดล่าสุดติดกัน");
      }
      default:
        return mk("unknown", "ยังไม่มีตรรกะประเมินสำหรับรหัส care gap นี้");
    }
  });

  return {
    hn: input.hn,
    asOf,
    inPopulation,
    isDiabetes,
    items,
    gapCount: items.filter((i) => i.status === "gap").length,
    unknownCount: items.filter((i) => i.status === "unknown").length,
    upcrWarning: usedUpcrEquivalence && params !== null && !isUpcrEquivalenceConfirmed(params),
  };
}
