import { loadActiveCriteriaSet } from "../repositories/ncdRiskCriteria.repository";
import { getCareGapInputs } from "../repositories/careGapInputs.repository";
import { assessCareGaps, CareGapItem } from "./careGapAssessment.service";
import { CriteriaNotCertifiedError } from "./ncdRiskAssessment.service";

/**
 * OP-22 ดูผล care gap ของผู้ป่วย (api-spec § OP-22, detailed-design/care-gap-patient-detail.md)
 * คำนวณสดทุกครั้ง ไม่ persist; ใช้เฉพาะชุดเกณฑ์ ncd_* ที่ certified (NFR-04) ชุดเดียวกับการประเมินความเสี่ยง
 */
export interface PatientCareGapResult {
  hn: string;
  asOf: string;
  /** อยู่ในประชากรเกณฑ์ (เบาหวาน E10–E14 / ความดัน I10–I15) หรือไม่ — นอกประชากร = ทุกรายการ "ไม่เข้าข่าย" */
  inPopulation: boolean;
  items: CareGapItem[];
  /** จำนวนรายการ "ขาด" (ไม่นับ "ไม่ทราบ") */
  gapCount: number;
  unknownCount: number;
  /** ต้องแสดงป้ายเตือนค่าเทียบ uPCR (FR-23) */
  upcrWarning: boolean;
  /** ข้อความป้ายเตือน (ค่าเทียบอ่านจากชุดเกณฑ์ ไม่ฝังตายตัว) — null เมื่อไม่ต้องแสดง */
  upcrWarningText: string | null;
  /** บันทึกยืนยันค่าเทียบของชุดที่ใช้ — null เมื่อชุดไม่มีบันทึกครบ */
  upcrConfirmation: { confirmedBy: string; confirmedAt: string; confirmedValue: number } | null;
  /** false = ชุดที่ใช้ไม่มีค่านิยาม care gap (รายการที่ต้องใช้ค่านั้นเป็น "ไม่ทราบ") */
  definitionsAvailable: boolean;
  criteriaSet: { code: string; name: string; certifiedAt: string | null };
}

const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** @returns null เมื่อไม่พบผู้ป่วย; throw CriteriaNotCertifiedError เมื่อไม่มีชุดเกณฑ์ที่รับรองแล้ว (NFR-04) */
export async function assessPatientCareGaps(hn: string, asOf: string = today()): Promise<PatientCareGapResult | null> {
  const set = await loadActiveCriteriaSet();
  if (!set) throw new CriteriaNotCertifiedError();
  const params = set.careGapParams;
  const input = await getCareGapInputs(hn, asOf, params?.upcrEquivalentMgPerG ?? null);
  if (!input) return null;
  const r = assessCareGaps(input, set.careGaps, params);
  return {
    hn: r.hn,
    asOf: r.asOf,
    inPopulation: r.inPopulation,
    items: r.items,
    gapCount: r.gapCount,
    unknownCount: r.unknownCount,
    upcrWarning: r.upcrWarning,
    upcrWarningText:
      r.upcrWarning && params
        ? `รายการที่ตัดสินด้วย uPCR ใช้ uPCR แทน UACR (ค่าเทียบ ≥ ${params.upcrEquivalentMgPerG} mg/g ≈ UACR ≥ 30) ซึ่งยังไม่ผ่านการยืนยันจากแพทย์ — ใช้ประกอบการพิจารณาเท่านั้น`
        : null,
    upcrConfirmation: params?.upcrConfirmation ?? null,
    definitionsAvailable: params !== null,
    criteriaSet: { code: set.code, name: set.name, certifiedAt: set.certifiedAt },
  };
}
