import { getPatientRiskInputs, PatientRiskInputs, DatedValue } from "../repositories/hosxpPatients.repository";
import { UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G } from "./careGapAssessment.service";
import { buildPatientSummary, PatientSummary } from "./patientSummary.service";
import { loadActiveCriteriaSet, NcdCriteriaSet, TrafficLightBand } from "../repositories/ncdRiskCriteria.repository";

/**
 * ประเมินความเสี่ยงผู้ป่วยตามเกณฑ์ชุด ncd_* (ปิงปองจราจร / ภาวะแทรกซ้อน / ความเสี่ยงรายระบบ / ระดับรวม)
 * ประเมินเท่าที่ข้อมูลใน trackncd มี — UACR ไม่มีใน HOSXP จึงใช้ uPCR ≥ 150 mg/g แทน UACR ≥ 30 (ค่าเทียบตาม KDIGO
 * ยังไม่ผ่านแพทย์) เงื่อนไขที่ไม่มีข้อมูลต้นทาง (ยา, ผลคัดกรองตา/เท้า,
 * Thai CV Risk, การสูบบุหรี่, K, care gap) ไม่ถูกเดาว่าปกติ แต่ระบุใน unevaluable และให้ระดับเป็น
 * "unknown" เมื่อไม่มีเงื่อนไขอื่นยืนยันระดับได้ (สอดคล้อง FR-15)
 */
export type Level = "very_high" | "high" | "moderate" | "low" | "unknown";

export interface OrganRisk {
  organ: string;
  level: Level;
  matched: string[];
  /** เงื่อนไขที่ประเมินไม่ได้เพราะไม่มีข้อมูลต้นทาง */
  unevaluable: string[];
}

export interface NcdRiskAssessment {
  hn: string;
  criteriaSet: { code: string; name: string; status: "draft" | "certified"; isDraft: boolean };
  trafficLight: {
    band: string | null;
    bandNameTh: string | null;
    bp: string | null;
    hba1c: string | null;
    fbs: string | null;
  };
  complications: { code: string; nameTh: string; makesBlack: boolean }[];
  organRisks: OrganRisk[];
  overall: {
    level: Level;
    matched: string[];
    proposedActionTh: string | null;
    /** true = ระดับรวมเป็นขอบล่าง เพราะมีเงื่อนไขที่ประเมินไม่ได้ */
    incomplete: boolean;
    unevaluable: string[];
  };
  /** ข้อความสรุปจากแม่แบบ (FR-24–26) — มีเฉพาะผลจาก assessPatientByNcdCriteria */
  summary?: PatientSummary;
}

const last = <T>(list: T[]): T | undefined => list[list.length - 1];

/** index ของ band ที่ค่าตกอยู่ (ช่วงครึ่งเปิด [from,to)) หรือ -1 ถ้าไม่พบ/ไม่มีค่า */
function bandIndexFor(
  bands: TrafficLightBand[],
  from: (b: TrafficLightBand) => number | null,
  to: (b: TrafficLightBand) => number | null,
  v: number
): number {
  return bands.findIndex((b) => {
    const f = from(b);
    const t = to(b);
    if (f === null && t === null) return false; // แถวสีดำไม่มีช่วงตัวเลข
    return (f === null || v >= f) && (t === null || v < t);
  });
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

/** eGFR < threshold ต่อเนื่อง ≥ days วัน (ทุกผลในช่วงล่าสุดต้อง < threshold) */
function egfrLowForDays(series: DatedValue[], threshold: number, days: number): boolean {
  if (series.length === 0 || series[series.length - 1].value >= threshold) return false;
  let runStart = series[series.length - 1].date;
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i].value >= threshold) break;
    runStart = series[i].date;
  }
  return daysBetween(runStart, series[series.length - 1].date) >= days;
}

/** eGFR ลดลง (หน่วย/ปี) — ต้องมีผล ≥ 3 ครั้ง ห่างกัน ≥ 1 ปี; null = ประเมินไม่ได้ */
function egfrDeclinePerYear(series: DatedValue[]): number | null {
  if (series.length < 3) return null;
  if (daysBetween(series[0].date, series[series.length - 1].date) < 365) return null;
  const xs = series.map((p) => daysBetween(series[0].date, p.date) / 365);
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = series.reduce((a, p) => a + p.value, 0) / series.length;
  const num = xs.reduce((a, x, i) => a + (x - meanX) * (series[i].value - meanY), 0);
  const den = xs.reduce((a, x) => a + (x - meanX) ** 2, 0);
  return den === 0 ? null : -(num / den);
}

const emptyMatches = (): Record<Level, string[]> => ({
  very_high: [],
  high: [],
  moderate: [],
  low: [],
  unknown: [],
});

function pickOrganLevel(
  organ: string,
  matches: Record<Level, string[]>,
  unevaluable: string[],
  lowAllowed: boolean
): OrganRisk {
  for (const lv of ["very_high", "high", "moderate"] as Level[]) {
    if (matches[lv].length) return { organ, level: lv, matched: matches[lv], unevaluable };
  }
  return { organ, level: lowAllowed ? "low" : "unknown", matched: [], unevaluable };
}

/** ระดับความเสี่ยงเท้าจากข้อความผลตรวจของ HOSXP: 0 = ไม่ได้ตรวจ, 1 = ต่ำ, 2 = ปานกลาง, 3 = สูง, 4 = พบแผล (Very High) */
function footGrade(text: string | null): number {
  if (!text || text.startsWith("ไม่ได้ตรวจ")) return 0;
  if (/Very High|พบแผล/i.test(text)) return 4;
  if (/High Risk|เสี่ยงสูง/i.test(text)) return 3;
  if (/Moderrate|Moderate|ปานกลาง/i.test(text)) return 2;
  if (/Low Risk|เสี่ยงต่ำ/i.test(text)) return 1;
  return 0;
}

/**
 * ระดับ Thai CV Risk (1–5) จากตาราง ncd_cvd_colorchart_thai: 1 <10%, 2 10–<20%, 3 20–<30%, 4 30–<40%, 5 ≥40%
 * จัดค่าเข้าช่องของตาราง: อายุตามทศวรรษ (40–49→40 … ≥70→70), ความดันตัวบนปัดลงเป็น 120/140/160/180
 * (<140→120), Total cholesterol เข้าช่องที่ใกล้ที่สุด (160/200/240/280/320) — ไม่มีผล cholesterol หรืออายุ < 40 = null
 */
export function cvdChartLevel(
  inputs: PatientRiskInputs,
  isDiabetes: boolean,
  systolic: number | undefined,
  totalChol: number | undefined
): number | null {
  if (inputs.age === null || inputs.age < 40 || !inputs.sexCode || systolic === undefined || totalChol === undefined) return null;
  if (!inputs.smoking) return null;
  const age = Math.min(70, Math.floor(inputs.age / 10) * 10);
  const bps = systolic >= 180 ? 180 : systolic >= 160 ? 160 : systolic >= 140 ? 140 : 120;
  const chol = [160, 200, 240, 280, 320].reduce((best, c) => (Math.abs(c - totalChol) < Math.abs(best - totalChol) ? c : best));
  const smoker = inputs.smoking.status !== "never";
  const row = inputs.cvdChart.find(
    (r) => r.hasCholesterol && r.dm === isDiabetes && r.sexCode === inputs.sexCode && r.age === age && r.bps === bps && r.cholesterol === chol && r.smoker === smoker
  );
  return row?.level ?? null;
}

export function assessAgainstCriteria(inputs: PatientRiskInputs, set: NcdCriteriaSet): NcdRiskAssessment {
  const th = (key: string): number => {
    const t = set.thresholds.get(key);
    if (!t) throw new Error(`ชุดเกณฑ์ ${set.code} ไม่มี threshold ${key}`);
    return t.threshold;
  };
  const days = (key: string): number => set.thresholds.get(key)?.durationDays ?? 0;
  const hasCode = (prefixes: string[]) =>
    inputs.diagnosisCodes.some((c) => prefixes.some((p) => c.startsWith(p)));
  const isDiabetes = hasCode(["E10", "E11", "E12", "E13", "E14"]);
  const { labs } = inputs;
  const egfr = last(labs.egfr)?.value;
  const ldl = last(labs.ldl)?.value;
  const hba1c = last(labs.hba1c)?.value;
  const fbs = last(labs.fbs)?.value;
  // UACR ≥ 30 ประเมินด้วย uPCR ล่าสุด (mg/g) — ไม่มีผล uPCR = ประเมินไม่ได้ (ไม่เดาว่าปกติ)
  const upcrLatest = last(inputs.upcr);
  const upcrHigh = upcrLatest !== undefined && upcrLatest.value >= UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G;
  const upcrText = upcrLatest ? `uPCR ${upcrLatest.value} mg/g (≥ ${UPCR_EQUIVALENT_TO_UACR_30_MG_PER_G} ใช้แทน UACR ≥ 30)` : "";
  const noUacr = "UACR (ไม่มีผล uPCR ในฐานข้อมูล)";

  // ---- ภาวะแทรกซ้อน ----
  const complications = set.complications.filter((d) => {
    if (d.sourceType === "icd10") return hasCode(d.icd10Prefixes);
    if (d.code === "LAB_EGFR_LT60_90D") {
      return egfrLowForDays(labs.egfr, th("kidney:high:egfr"), days("kidney:high:egfr"));
    }
    return false; // screening: ไม่มีข้อมูลใน trackncd
  });
  const has = (code: string) => complications.some((c) => c.code === code);
  const isBlack = complications.some((c) => c.makesBlack);

  // ---- ปิงปองจราจร: สีที่แย่ที่สุดระหว่างความดัน / HbA1c / FBS (และสีดำถ้ามีภาวะแทรกซ้อนสีดำ) ----
  const bands = set.bands;
  const bpIdx = (r: { systolic: number | null; diastolic: number | null }) => {
    const a = r.systolic === null ? -1 : bandIndexFor(bands, (b) => b.sysFrom, (b) => b.sysTo, r.systolic);
    const d = r.diastolic === null ? -1 : bandIndexFor(bands, (b) => b.diaFrom, (b) => b.diaTo, r.diastolic);
    return Math.max(a, d);
  };
  const bpReadings = inputs.bpReadings.filter((b) => b.systolic !== null && b.diastolic !== null);
  const bpLatest = bpReadings[0];
  const idxBp = bpLatest ? bpIdx(bpLatest) : -1;
  const idxA1c = hba1c === undefined ? -1 : bandIndexFor(bands, (b) => b.hba1cFrom, (b) => b.hba1cTo, hba1c);
  const idxFbs = fbs === undefined ? -1 : bandIndexFor(bands, (b) => b.fbsFrom, (b) => b.fbsTo, fbs);
  const blackIdx = bands.findIndex((b) => b.bandCode === "black");
  const orangeIdx = bands.findIndex((b) => b.bandCode === "orange");
  const yellowIdx = bands.findIndex((b) => b.bandCode === "yellow");
  const worst = isBlack && blackIdx >= 0 ? blackIdx : Math.max(idxBp, idxA1c, idxFbs);
  const bandName = (i: number) => (i >= 0 ? bands[i].nameTh : null);

  // ---- ความเสี่ยงรายระบบ ----
  const organRisks: OrganRisk[] = [];

  {
    const m = emptyMatches();
    if (egfr !== undefined && egfr < th("kidney:very_high:egfr_latest")) m.very_high.push("eGFR ล่าสุด < 30");
    if (has("LAB_EGFR_LT60_90D")) m.high.push("eGFR < 60 ต่อเนื่อง ≥ 90 วัน");
    const decline = egfrDeclinePerYear(labs.egfr);
    if (decline !== null && decline >= th("kidney:high:egfr_decline_per_year")) {
      m.high.push(`eGFR ลดลง ${decline.toFixed(1)} หน่วย/ปี`);
    }
    if (has("CKD") || has("ESRD")) m.high.push("มีรหัสโรคไต");
    if (upcrHigh) m.high.push(upcrText);
    const noKidneyLabs = labs.creatinine.length === 0 && labs.egfr.length === 0;
    organRisks.push(pickOrganLevel("kidney", m, upcrLatest ? [] : [noUacr], !noKidneyLabs));
  }

  {
    const m = emptyMatches();
    if (has("IHD") || has("STROKE_TIA")) m.high.push("เคยเป็นโรคหัวใจขาดเลือด/อัมพาต/TIA");
    if (has("AF")) m.high.push("AF");
    if (has("HYPERTENSIVE_HEART")) m.high.push("โรคหัวใจจากความดัน (I11)");
    if (bpLatest && ((bpLatest.systolic ?? 0) >= th("cardio:high:bp_latest_systolic") || (bpLatest.diastolic ?? 0) >= 110)) {
      m.high.push("ความดันล่าสุด ≥ 180/110");
    }
    if (ldl !== undefined && ldl >= th("cardio:high:ldl")) m.high.push("LDL ≥ 190");
    if (egfr !== undefined && egfr < th("cardio:high:egfr_latest")) m.high.push("eGFR < 45");
    // สูบบุหรี่ร่วมกับเบาหวาน (HOSXP รหัส 2–4 = สูบ ไม่ว่ามากน้อย) — ตามร่างเกณฑ์ข้อ 5: ความเสี่ยงหัวใจสูงทันที
    if (isDiabetes && inputs.smoking && inputs.smoking.status !== "never") m.high.push("สูบบุหรี่ร่วมกับเบาหวาน");
    const cvdLevel = cvdChartLevel(inputs, isDiabetes, bpLatest?.systolic ?? undefined, last(labs.totalCholesterol)?.value);
    const cvdLabel = ["", "< 10%", "10–19.9%", "20–29.9%", "30–39.9%", "≥ 40%"];
    if (cvdLevel !== null) {
      const txt = `Thai CV Risk ระดับ ${cvdLevel} (${cvdLabel[cvdLevel]})`;
      if (cvdLevel >= 3) m.high.push(txt);
      else if (cvdLevel === 2) m.moderate.push(txt);
    }
    organRisks.push(
      pickOrganLevel(
        "cardio",
        m,
        [
          ...(cvdLevel === null ? ["Thai CV Risk (ต้องมีอายุ ≥ 40, ความดัน, Total cholesterol และข้อมูลสูบบุหรี่)"] : []),
          ...(inputs.smoking ? [] : ["สูบบุหรี่ร่วมกับเบาหวาน (ไม่มีข้อมูลสูบบุหรี่)"]),
        ],
        cvdLevel === 1
      )
    );
  }

  if (isDiabetes) {
    const m = emptyMatches();
    if (has("DM_RETINOPATHY")) m.high.push("มีรหัสเบาหวานขึ้นจอประสาทตา");
    // ผลคัดกรองจอประสาทตาใน HOSXP: Mild NPDR ขึ้นไป (ผลไม่ใช่ NO DR) = พบเบาหวานขึ้นจอประสาทตา
    const eye = inputs.eyeScreening;
    if (eye) {
      const when = eye.screenDate ? ` (${eye.screenDate.slice(0, 10)})` : "";
      const found = [eye.left, eye.right].filter((r): r is string => !!r && /NPDR|PDR/i.test(r));
      if (found.length) m.high.push(`ผลคัดกรองจอประสาทตา${when}: ${found.join(" / ")}`);
    }
    let factors = 0;
    if (hba1c !== undefined && hba1c >= th("eye:moderate:hba1c")) factors++;
    if (bpLatest && yellowIdx >= 0 && idxBp >= yellowIdx) factors++; // ความดันเกินเป้า (ตั้งแต่สีเหลืองขึ้นไป)
    if ((egfr !== undefined && egfr < 60) || upcrHigh) factors++; // ปัจจัยที่ 4: eGFR < 60 หรือ UACR ≥ 30
    if (!m.high.length && factors >= 2) m.moderate.push(`มีปัจจัยเสี่ยง ${factors} ข้อ`);
    organRisks.push(
      pickOrganLevel("eye", m, ["ระยะเวลาเป็นเบาหวาน ≥ 10 ปี", ...(upcrLatest ? [] : ["UACR ≥ 30"]), ...(eye ? [] : ["ผลคัดกรองจอประสาทตา"])], false)
    );

    const f = emptyMatches();
    if (has("FOOT_ULCER_AMPUT")) f.high.push("มีรหัสแผลที่เท้า/ตัดนิ้วขา");
    if (has("NEUROPATHY")) f.moderate.push("มีรหัสปลายประสาทเสื่อม");
    if (has("PAD")) f.moderate.push("มีรหัส PAD");
    // ผลตรวจเท้าที่ HOSXP บันทึกไว้ (ใช้ระดับที่ผู้ตรวจจัดไว้เอง ไม่ตั้งเกณฑ์ใหม่): เสี่ยงต่ำ/ปานกลาง/สูง/พบแผล (Very High)
    const foot = inputs.footScreening;
    let footLowEvidence = false;
    if (foot) {
      const when = foot.screenDate ? ` (${foot.screenDate.slice(0, 10)})` : "";
      const grade = [foot.left, foot.right].map(footGrade);
      const worstGrade = Math.max(...grade);
      const text = [foot.left, foot.right].filter((t): t is string => !!t && !t.startsWith("ไม่ได้ตรวจ"))[grade.indexOf(worstGrade)] ?? "";
      const label = text.replace(/\(.*\)/, "").trim();
      if (worstGrade >= 3) f.high.push(`ผลตรวจเท้า${when}: ${label}`);
      else if (worstGrade === 2) f.moderate.push(`ผลตรวจเท้า${when}: ${label}`);
      else if (worstGrade === 1) footLowEvidence = true;
    }
    organRisks.push(
      pickOrganLevel("foot", f, foot ? ["ABI (ไม่มีผลในฐานข้อมูล)"] : ["ผลคัดกรองเท้า/monofilament/ABI"], footLowEvidence)
    );

    organRisks.push({
      organ: "hypoglycemia",
      level: "unknown",
      matched: [],
      unevaluable: ["ข้อมูลการใช้ insulin/sulfonylurea (ไม่มีตารางยาในฐานข้อมูล)"],
    });
  }

  // ---- ระดับรวม ----
  const organLevel = (name: string) => organRisks.find((o) => o.organ === name)?.level;
  const lastTwoBp = bpReadings.slice(0, 2);
  const lastTwoA1c = labs.hba1c.slice(-2);
  const sustainedHigh =
    (lastTwoBp.length === 2 && orangeIdx >= 0 && lastTwoBp.every((b) => bpIdx(b) >= orangeIdx)) ||
    (lastTwoA1c.length === 2 && lastTwoA1c.every((p) => p.value >= th("eye:moderate:hba1c")));
  const declineFast = (egfrDeclinePerYear(labs.egfr) ?? 0) >= th("kidney:high:egfr_decline_per_year");

  const veryHigh: string[] = [];
  if (isBlack) veryHigh.push("กลุ่มสีดำ");
  if (egfr !== undefined && egfr < th("kidney:very_high:egfr_latest")) veryHigh.push("eGFR < 30");
  if (organLevel("cardio") === "high" || organLevel("cardio") === "very_high") veryHigh.push("ความเสี่ยงหัวใจระดับสูง");
  if (organLevel("foot") === "high") veryHigh.push("ความเสี่ยงเท้าระดับสูง");
  const high: string[] = [];
  if (sustainedHigh) high.push("ส้ม/แดงต่อเนื่อง");
  if (declineFast) high.push("eGFR ลดเร็ว");
  if (upcrHigh) high.push(upcrText);
  const moderate: string[] = [];
  if (worst >= 0 && worst === yellowIdx) moderate.push("สีเหลือง");

  let level: Level = "low";
  let matched: string[] = [];
  if (veryHigh.length) {
    level = "very_high";
    matched = veryHigh;
  } else if (high.length) {
    level = "high";
    matched = high;
  } else if (moderate.length) {
    level = "moderate";
    matched = moderate;
  }

  const incomplete = level !== "very_high";
  const overallUnevaluable = [
    ...(upcrLatest ? [] : ["UACR ≥ 30"]),
    "ความเสี่ยงหัวใจระดับปานกลาง (ต้องใช้ Thai CV Risk)",
    "ความเสี่ยงน้ำตาลต่ำ",
    "Potassium > 5.5",
    "care gap",
  ];
  return {
    hn: inputs.hn,
    criteriaSet: { code: set.code, name: set.name, status: set.status, isDraft: set.status === "draft" },
    trafficLight: {
      band: worst >= 0 ? bands[worst].bandCode : null,
      bandNameTh: bandName(worst),
      bp: bandName(idxBp),
      hba1c: bandName(idxA1c),
      fbs: bandName(idxFbs),
    },
    complications: complications.map((c) => ({ code: c.code, nameTh: c.nameTh, makesBlack: c.makesBlack })),
    organRisks,
    overall: {
      level,
      matched,
      proposedActionTh: set.overallLevels.find((l) => l.riskLevel === level)?.proposedActionTh ?? null,
      incomplete,
      unevaluable: incomplete ? overallUnevaluable : [],
    },
  };
}

export class CriteriaNotCertifiedError extends Error {
  constructor() {
    super("ยังไม่มีชุดเกณฑ์ ncd_* ที่ผ่านการรับรอง (certified) — ห้ามใช้ชุด draft วิเคราะห์ผู้ป่วย (NFR-04)");
  }
}

/** @returns null เมื่อไม่พบผู้ป่วย; throw CriteriaNotCertifiedError เมื่อไม่มีชุดเกณฑ์ที่ใช้งานได้ (NFR-04) */
export async function assessPatientByNcdCriteria(hn: string): Promise<NcdRiskAssessment | null> {
  const inputs = await getPatientRiskInputs(hn);
  if (!inputs) return null;
  const set = await loadActiveCriteriaSet();
  if (!set) throw new CriteriaNotCertifiedError();
  const assessment = assessAgainstCriteria(inputs, set);
  // FR-24: ข้อความสรุปมากับการเรียกเดียวกัน (ไม่ persist, ไม่ throw)
  return { ...assessment, summary: buildPatientSummary(assessment, inputs.diagnosisCodes) };
}
