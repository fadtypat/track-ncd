import {
  PatientAccessGrant,
  createGrant,
  findActiveGrant,
  getGrantById,
  listAllGrants,
  revokeGrant,
  updateGrantScope,
} from "../repositories/patientAccessGrants.repository";
import { findUserByEmail } from "../repositories/users.repository";

/**
 * OP-12 มอบสิทธิ์ / OP-13 ปรับปรุงขอบเขตสิทธิ์ / OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย
 * (api-spec.md § OP-12–OP-14) — self-service เต็มรูปแบบ (ไม่มี hierarchy พิเศษ, ใครก็ตามที่ login
 * อยู่มอบ/ปรับปรุง/เพิกถอนสิทธิ์ของใครก็ได้ ตามสมมติฐานที่ยืนยันไว้แล้วใน api-spec.md § 5)
 *
 * "ผู้ใช้ที่จะรับสิทธิ์" รับเป็น email แล้ว lookup เป็น uid เอง เพราะปัจจุบันมีแค่บัญชี email/password
 * เท่านั้นที่ login ได้จริงในเฟสนี้ (OP-01–03 ยังไม่ implement) — email จึงเป็น identifier เดียวที่ใช้ได้จริง
 */

export class ValidationError extends Error {}

export interface GrantResult extends PatientAccessGrant {
  id: string;
}

export async function grantAccess(
  granteeEmail: string,
  grantorUserId: string,
  patientHN: string,
  scope: string
): Promise<GrantResult> {
  if (!granteeEmail || !patientHN || !scope) {
    throw new ValidationError('ต้องระบุ "ผู้ใช้ที่จะรับสิทธิ์ (email)", "HN ผู้ป่วย", และ "ขอบเขตสิทธิ์" ให้ครบ');
  }

  const grantee = await findUserByEmail(granteeEmail);
  if (!grantee) {
    throw new ValidationError(`ไม่พบผู้ใช้ที่มี email "${granteeEmail}" ในระบบ`);
  }

  const existing = await findActiveGrant(grantee.id, patientHN);
  if (existing) {
    throw new ValidationError(
      `มีสิทธิ์ที่มีผลใช้งานอยู่แล้วสำหรับผู้ใช้และ HN คู่นี้ — กรุณาใช้ "ปรับปรุงขอบเขตสิทธิ์" (OP-13) แทน`
    );
  }

  const id = await createGrant({
    granteeUserId: grantee.id,
    grantorUserId,
    patientHN,
    scope,
  });
  const created = await getGrantById(id);
  return created as GrantResult;
}

export async function updateGrant(grantId: string, scope: string): Promise<GrantResult> {
  if (!scope) {
    throw new ValidationError('ต้องระบุ "ขอบเขตสิทธิ์" ค่าใหม่');
  }
  const grant = await getGrantById(grantId);
  if (!grant) {
    throw new ValidationError(`ไม่พบสิทธิ์รหัส "${grantId}"`);
  }
  if (grant.status === "revoked") {
    throw new ValidationError(
      `สิทธิ์รหัส "${grantId}" ถูกเพิกถอนไปแล้ว (เป็นสถานะสุดท้าย) ไม่สามารถปรับปรุงได้ — สร้างสิทธิ์ใหม่แทนหากต้องการ`
    );
  }
  await updateGrantScope(grantId, scope);
  return { ...grant, scope };
}

export async function revokeAccess(grantId: string, revokedByUserId: string): Promise<GrantResult> {
  const grant = await getGrantById(grantId);
  if (!grant) {
    throw new ValidationError(`ไม่พบสิทธิ์รหัส "${grantId}"`);
  }
  if (grant.status === "revoked") {
    throw new ValidationError(`สิทธิ์รหัส "${grantId}" ถูกเพิกถอนไปแล้วก่อนหน้านี้ ไม่สามารถเพิกถอนซ้ำได้`);
  }
  await revokeGrant(grantId, revokedByUserId);
  return { ...grant, status: "revoked", revokedByUserId };
}

export async function listGrants(): Promise<GrantResult[]> {
  return listAllGrants();
}
