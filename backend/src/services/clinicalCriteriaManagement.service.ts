import * as admin from "firebase-admin";
import {
  ClinicalCriteria,
  createCriteria,
  getCriteriaById,
  updateCriteria,
} from "../repositories/clinicalCriteria.repository";
import { listNcdGroups } from "../repositories/ncdGroups.repository";

/**
 * OP-09 กำหนด/ปรับปรุงเกณฑ์ทางคลินิก + OP-10 รับรองเกณฑ์ทางคลินิก
 * (docs/02-design/02-technical/detailed-design/clinical-risk-criteria.md, api-spec.md § OP-09/OP-10)
 *
 * ยังไม่มี OP-01–OP-04 (login/authorization) implement จริงในเฟสนี้ — "ผู้รับรอง" จึงรับเป็น
 * userId แบบ string ตรงๆ จาก caller ไม่ได้ตรวจสอบสิทธิ์ใดๆ เพิ่มเติม (เหมือน OP-06/OP-07 ที่ผ่านมา)
 */

export type CriteriaInput = Omit<
  ClinicalCriteria,
  "certificationStatus" | "certifiedByUserId" | "certifiedAt" | "lastUpdatedAt"
>;

export class ValidationError extends Error {}

const REQUIRED_FIELDS: Array<keyof CriteriaInput> = [
  "ncdGroupId",
  "labParameter",
  "comparisonOperator",
  "thresholdValue",
  "unit",
  "relatedComplicationName",
];
const VALID_OPERATORS = ["gt", "lt", "gte", "lte"];

async function validateCriteriaInput(input: Partial<CriteriaInput>): Promise<void> {
  for (const field of REQUIRED_FIELDS) {
    if (input[field] === undefined || input[field] === null || input[field] === "") {
      throw new ValidationError(`ฟิลด์ "${field}" จำเป็นต้องระบุ`);
    }
  }
  if (!VALID_OPERATORS.includes(input.comparisonOperator as string)) {
    throw new ValidationError(`ตัวดำเนินการเปรียบเทียบต้องเป็นหนึ่งใน ${VALID_OPERATORS.join(", ")}`);
  }
  if (typeof input.thresholdValue !== "number" || Number.isNaN(input.thresholdValue)) {
    throw new ValidationError('ค่า "threshold" ต้องเป็นตัวเลข');
  }

  const ncdGroups = await listNcdGroups();
  if (!ncdGroups.some((g) => g.id === input.ncdGroupId)) {
    throw new ValidationError(`ไม่พบกลุ่มโรค NCDs "${input.ncdGroupId}" (ต้องเป็น 1 ใน 6 กลุ่มที่มีอยู่จริง)`);
  }
}

/**
 * OP-09 — ไม่มี criteriaId = สร้างใหม่, มี criteriaId = ปรับปรุงเกณฑ์เดิม
 * สถานะการรับรองถูกตั้ง/รีเซ็ตเป็น "pending" เสมอไม่ว่าก่อนหน้าจะเป็นสถานะใด (db-spec.md § Business Rules)
 */
export async function upsertCriteria(
  criteriaId: string | null,
  input: Partial<CriteriaInput>
): Promise<ClinicalCriteria & { id: string }> {
  await validateCriteriaInput(input);

  const data: ClinicalCriteria = {
    ncdGroupId: input.ncdGroupId!,
    labParameter: input.labParameter!,
    comparisonOperator: input.comparisonOperator!,
    thresholdValue: input.thresholdValue!,
    unit: input.unit!,
    relatedComplicationName: input.relatedComplicationName!,
    certificationStatus: "pending",
    certifiedByUserId: null,
    certifiedAt: null,
    lastUpdatedAt: admin.firestore.Timestamp.now(),
  };

  if (criteriaId) {
    const existing = await getCriteriaById(criteriaId);
    if (!existing) throw new ValidationError(`ไม่พบเกณฑ์รหัส "${criteriaId}"`);
    await updateCriteria(criteriaId, data);
    return { id: criteriaId, ...data };
  }

  const id = await createCriteria(data);
  return { id, ...data };
}

export interface CertifyResult {
  criteria: ClinicalCriteria & { id: string };
  feedback: string | null;
}

/**
 * OP-10 — ผลการทบทวน "ผ่าน" -> certified (บันทึกผู้รับรอง + เวลาที่รับรอง)
 * ผลการทบทวน "ไม่ผ่าน" -> สถานะยังคง pending (ไม่เปลี่ยนแปลง) ต้องมี feedback เสมอ
 * (feedback ไม่ persist ลง ClinicalCriteria — ไม่มี attribute นี้ตาม db-spec.md — ส่งกลับให้ client แสดงเท่านั้น)
 */
export async function reviewCriteria(
  criteriaId: string,
  reviewResult: "pass" | "fail",
  feedback: string | null,
  certifiedByUserId: string | null
): Promise<CertifyResult> {
  const existing = await getCriteriaById(criteriaId);
  if (!existing) throw new ValidationError(`ไม่พบเกณฑ์รหัส "${criteriaId}"`);

  if (reviewResult === "fail") {
    if (!feedback) throw new ValidationError('ต้องระบุ "ข้อเสนอแนะ" เมื่อผลการทบทวน = ไม่ผ่าน');
    return { criteria: existing, feedback };
  }

  if (!certifiedByUserId) throw new ValidationError('ต้องระบุ "ผู้รับรอง" เมื่อผลการทบทวน = ผ่าน');

  const update: Partial<ClinicalCriteria> = {
    certificationStatus: "certified",
    certifiedByUserId,
    certifiedAt: admin.firestore.Timestamp.now(),
  };
  await updateCriteria(criteriaId, update);
  return { criteria: { ...existing, ...update }, feedback: null };
}
