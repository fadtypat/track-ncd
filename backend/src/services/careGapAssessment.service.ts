import type { CareGapDefinition } from "../repositories/ncdRiskCriteria.repository";
import type { DatedValue } from "../repositories/hosxpPatients.repository";

/**
 * ประเมิน care gap (ช่องว่างการดูแล) ของผู้ป่วยตามนิยามในชุดเกณฑ์ ncd_* (ตาราง ncd_care_gaps)
 *
 * ฟังก์ชันหลัก assessCareGaps เป็น pure function (ไม่แตะฐานข้อมูล) เพื่อทดสอบได้ — ส่วนดึงข้อมูลอยู่ที่
 * careGapInputs.repository.ts รอบการทำงานนี้เป็นการทดลองบนข้อมูลตัวอย่าง (ยังไม่มี endpoint/หน้าจอ
 * และยังไม่ได้ผ่านกระบวนการ requirement — ดู docs 05-log)
 *
 * หลักการ: ไม่เดาว่า "ไม่ขาด" เมื่อข้อมูลไม่พอ — คืนสถานะ "unknown" พร้อมเหตุผลแทน
 *  - UACR: HOSXP ไม่มี UACR (mg/g) — ใช้ uPCR (Urine Protein/Creatinine Ratio) แทน โดยถือว่า uPCR ≥ 150 mg/g
 *    เทียบเท่า UACR ≥ 30 mg/g (ค่าเทียบตามแนวทาง KDIGO — ยังไม่ผ่านการยืนยันจากแพทย์) ผล uPCR ต้องมีหน่วยที่
 *    แปลงเป็น mg/g ได้ ถ้าแปลงไม่ได้จะนับเป็น "เคยตรวจ" แต่ตัดสินเงื่อนไขตัวเลขไม่ได้
 *  - ถ้าไม่มี uPCR จึงถอยไปใช้ Urine Microalbumin (mg/L, ผลกึ่งปริมาณ) ซึ่งตอบได้แค่ว่า "เคยตรวจหรือไม่"
 */

/** uPCR (mg/g) ที่ถือว่าเทียบเท่า UACR ≥ 30 mg/g */
export const UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G = 150;

/**
 * แปลงผล uPCR เป็น mg/g จากข้อความผลแล็บและหน่วย — คืน null เมื่อแปลงไม่ได้ (ไม่ใช่ตัวเลข / หน่วยไม่รู้จัก)
 * รองรับ "mg/g", "mg/gCr", "g/g" และ "mg/mg" (×1000) และผลรูป "<150" (ต่ำกว่าเกณฑ์) / ">500"
 */
export function upcrToMgPerG(result: unknown, unit: unknown): number | null {
  const text = String(result ?? "").trim();
  const m = /^([<>]?)\s*(\d+(?:\.\d+)?)$/.exec(text.replace(/,/g, ""));
  if (!m) return null;
  const u = String(unit ?? "").toLowerCase().replace(/\s+/g, "");
  let factor: number;
  if (/^mg\/g(m|cr|creat\w*)?$/.test(u)) factor = 1;
  else if (/^(g\/g(m|cr|creat\w*)?|mg\/mg)$/.test(u)) factor = 1000;
  else return null;
  const value = Number(m[2]) * factor;
  if (m[1] === "<") return value <= UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G ? 0 : null; // "<x" ตัดสินได้เฉพาะเมื่อ x ไม่เกินเกณฑ์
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
  /** นัดหมายพร้อมสถานะว่ามาตามนัดหรือไม่ (มี visit ภายใน ±7 วันจากวันนัด) */
  appointments: { date: string; attended: boolean }[];
}

/** ยาที่ยังใช้อยู่ = จ่ายภายใน 180 วัน (ncd_data_windows) */
export const ACTIVE_MED_WINDOW_DAYS = 180;
/** ช่วงที่ถือว่า "มาตามนัด" = ±7 วันจากวันนัด (นิยาม care gap APPT_ADHERENCE) */
export const APPOINTMENT_GRACE_DAYS = 7;
const DEFAULT_LOOKBACK_MONTHS = 12;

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

export function assessCareGaps(input: CareGapInput, defs: CareGapDefinition[]): CareGapResult {
  const { asOf, labs } = input;
  const has = (prefixes: string[]) => input.diagnosisCodes.some((c) => prefixes.some((p) => c.startsWith(p)));
  const isDiabetes = has(["E10", "E11", "E12", "E13", "E14"]);
  const isHt = has(["I10", "I11", "I12", "I13", "I14", "I15"]);
  const inPopulation = isDiabetes || isHt;

  const heart = has(["I50"]);
  const onDrug = (cls: DrugClass): boolean => {
    const last = input.lastDispensed[cls];
    return last !== null && withinDays(last, asOf, ACTIVE_MED_WINDOW_DAYS);
  };

  const latestEgfr = (months: number): number | undefined =>
    [...labs.egfr].filter((p) => withinMonths(p.date, asOf, months)).sort((a, b) => a.date.localeCompare(b.date)).pop()?.value;

  /** uPCR ล่าสุดที่แปลงเป็น mg/g ได้ภายในช่วง — ใช้ตัดสินเงื่อนไข "UACR ≥ 30" แทน UACR */
  const latestUpcr = (months: number): { date: string; mgPerG: number } | undefined =>
    input.upcrTests
      .filter((t): t is { date: string; mgPerG: number } => t.mgPerG !== null && withinMonths(t.date, asOf, months))
      .sort((a, b) => a.date.localeCompare(b.date))
      .pop();
  const upcrHigh = (u: { mgPerG: number }) => u.mgPerG >= UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G;
  const noUpcr = "ไม่มีผล uPCR (mg/g) ที่แปลงหน่วยได้ จึงตัดสินเงื่อนไข UACR ≥ 30 ไม่ได้";

  const items: CareGapItem[] = defs.map((def) => {
    const months = def.lookbackMonths ?? DEFAULT_LOOKBACK_MONTHS;
    const mk = (status: GapStatus, reason: string): CareGapItem => ({ code: def.code, nameTh: def.nameTh, status, reason });

    if (!inPopulation) return mk("not_applicable", "ไม่มีรหัสเบาหวาน/ความดัน (อยู่นอกประชากรของเกณฑ์)");
    if (def.appliesTo === "diabetes" && !isDiabetes) return mk("not_applicable", "ใช้กับผู้ป่วยเบาหวานเท่านั้น");
    if (def.ageMin !== null) {
      if (input.age === null) return mk("unknown", "ไม่ทราบอายุ");
      if (input.age < def.ageMin) return mk("not_applicable", `อายุต่ำกว่า ${def.ageMin} ปี`);
    }

    const lacked = (what: string) => mk("gap", `ไม่พบ${what}ใน ${months} เดือน`);
    const found = (what: string) => mk("ok", `พบ${what}ใน ${months} เดือน`);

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
        return onDrug("statin")
          ? mk("ok", `มีการจ่าย statin ภายใน ${ACTIVE_MED_WINDOW_DAYS} วัน`)
          : mk("gap", `ไม่พบการจ่าย statin ภายใน ${ACTIVE_MED_WINDOW_DAYS} วัน (ร่างเกณฑ์ยังไม่ยกเว้นผู้มีข้อห้ามใช้ยา)`);
      case "ACEI_ARB":
        // เงื่อนไข: UACR ≥ 30 (ใช้ uPCR ≥ 150 mg/g แทน) และไม่ได้รับยา — ถ้าได้รับยาอยู่แล้วไม่ขาดแน่นอน
        if (onDrug("acei_arb")) return mk("ok", "ได้รับ ACEi/ARB อยู่แล้ว");
        {
          const u = latestUpcr(months);
          if (!u) return mk("unknown", `ไม่ได้รับ ACEi/ARB แต่${noUpcr}`);
          return upcrHigh(u)
            ? mk("gap", `uPCR ${u.mgPerG} mg/g (≥ ${UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G} ใช้แทน UACR ≥ 30) และไม่ได้รับ ACEi/ARB`)
            : mk("ok", `uPCR ${u.mgPerG} mg/g (< ${UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G}) ไม่เข้าเงื่อนไข UACR ≥ 30`);
        }
      case "SGLT2I": {
        if (onDrug("sglt2i")) return mk("ok", "ได้รับ SGLT2i อยู่แล้ว");
        const egfr = latestEgfr(months);
        if (heart) return mk("gap", "มีรหัสหัวใจล้มเหลว (I50) และไม่ได้รับ SGLT2i");
        if (egfr !== undefined && egfr >= 20 && egfr < 60) return mk("gap", `eGFR ${egfr} (20–59) และไม่ได้รับ SGLT2i`);
        const u = latestUpcr(months);
        if (u && upcrHigh(u)) return mk("gap", `uPCR ${u.mgPerG} mg/g (≥ ${UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G} ใช้แทน UACR ≥ 30) และไม่ได้รับ SGLT2i`);
        if (u && egfr !== undefined) return mk("ok", `eGFR ${egfr} และ uPCR ${u.mgPerG} mg/g ไม่เข้าเงื่อนไข`);
        return mk("unknown", `${egfr === undefined ? "ไม่มี eGFR ใน 12 เดือน และ" : "eGFR ไม่เข้าเงื่อนไข แต่"}${noUpcr}`);
      }
      case "APPT_ADHERENCE": {
        // เฉพาะนัดที่ช่วง ±7 วันปิดแล้ว (ยังไม่ถึงวันตัดสินจะยังไม่นับว่าขาด) ดู 2 นัดล่าสุด
        const closed = input.appointments
          .filter((a) => toUtc(asOf) - toUtc(a.date) > APPOINTMENT_GRACE_DAYS * DAY)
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
  };
}
