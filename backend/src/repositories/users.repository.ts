import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ตาราง users ใน MySQL trackncd (backend/sql/app-data-schema.sql, db-spec.md § 2.1) — ย้ายจาก Firestore เมื่อ 2026-12-14
 * (ระบบเลิกใช้ Firebase Authentication/Firestore) id = UUID (บัญชี email/password) / hosxp_<loginname> / pid_<providerId>
 *
 * ฟีเจอร์ 8 (FR-16–FR-19/NFR-09): userRole/email/approvalStatus/rejectionReason/reviewedByUserId/reviewedAt/
 * failedLoginAttempts/lockedUntil — เป็น null สำหรับบัญชี Provider ID/HOSXP ที่ไม่เกี่ยวข้อง (userRole มีค่าเสมอ)
 * password_hash (scrypt) เก็บเฉพาะบัญชี email/password และไม่อยู่ใน interface User เพื่อไม่ให้หลุดไปกับ response
 */
export interface User {
  fullName: string;
  clinicalRole: string;
  providerId: string | null;
  hosxpUsername: string | null;
  accountStatus: "active" | "suspended";
  userRole: "clinician" | "admin";
  email: string | null;
  approvalStatus: "pending_approval" | "approved" | "rejected" | null;
  rejectionReason: string | null;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  failedLoginAttempts: number | null;
  lockedUntil: Date | null;
}

/** คอลัมน์ในตาราง ↔ field ของ User (ใช้สร้าง INSERT/UPDATE แบบ partial) */
const COLUMNS: Record<keyof User, string> = {
  fullName: "full_name",
  clinicalRole: "clinical_role",
  providerId: "provider_id",
  hosxpUsername: "hosxp_username",
  accountStatus: "account_status",
  userRole: "user_role",
  email: "email",
  approvalStatus: "approval_status",
  rejectionReason: "rejection_reason",
  reviewedByUserId: "reviewed_by_user_id",
  reviewedAt: "reviewed_at",
  failedLoginAttempts: "failed_login_attempts",
  lockedUntil: "locked_until",
};

const SELECT_COLUMNS = `id, ${Object.values(COLUMNS).join(", ")}`;

const toDate = (v: unknown): Date | null =>
  v === null || v === undefined ? null : new Date(`${String(v).replace(" ", "T")}Z`);

function fromRow(r: RowDataPacket): User & { id: string } {
  return {
    id: r.id,
    fullName: r.full_name,
    clinicalRole: r.clinical_role,
    providerId: r.provider_id,
    hosxpUsername: r.hosxp_username,
    accountStatus: r.account_status,
    userRole: r.user_role,
    email: r.email,
    approvalStatus: r.approval_status,
    rejectionReason: r.rejection_reason,
    reviewedByUserId: r.reviewed_by_user_id,
    reviewedAt: toDate(r.reviewed_at),
    failedLoginAttempts: r.failed_login_attempts === null ? null : Number(r.failed_login_attempts),
    lockedUntil: toDate(r.locked_until),
  };
}

async function findOne(where: string, value: string): Promise<(User & { id: string }) | null> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT ${SELECT_COLUMNS} FROM users WHERE ${where} LIMIT 1`,
    [value]
  );
  return rows[0] ? fromRow(rows[0]) : null;
}

export const getUser = (userId: string) => findOne("id = ?", userId);

/** สร้างหรือแก้ไขเฉพาะ field ที่ส่งมา (field ที่ไม่ส่งไม่ถูกแตะ) */
export async function upsertUser(userId: string, data: Partial<User>): Promise<void> {
  const entries = (Object.keys(data) as (keyof User)[]).filter((k) => k in COLUMNS && data[k] !== undefined);
  const cols = entries.map((k) => COLUMNS[k]);
  const vals = entries.map((k) => data[k] as unknown);
  const update = cols.length ? cols.map((c) => `${c} = VALUES(${c})`).join(", ") : "id = id";
  await mysqlPool.query(
    `INSERT INTO users (id${cols.map((c) => `, ${c}`).join("")}) VALUES (?${cols.map(() => ", ?").join("")})
     ON DUPLICATE KEY UPDATE ${update}`,
    [userId, ...vals]
  );
}

/** OP-16 ค้นหาบัญชีด้วย email (natural key เฉพาะบัญชี email/password) — email เก็บและเทียบแบบตัวพิมพ์เล็ก */
export const findUserByEmail = (email: string) => findOne("email = ?", email.trim().toLowerCase());

/** OP-03 ค้นหาบัญชีด้วยชื่อผู้ใช้ HOSXP ที่ผูกไว้ */
export const findUserByHosxpUsername = (name: string) => findOne("hosxp_username = ?", name);

/** OP-02 ค้นหาบัญชีด้วย Provider ID ที่ผูกไว้ */
export const findUserByProviderId = (providerId: string) => findOne("provider_id = ?", providerId);

/** OP-17 ดึงรายการบัญชีที่รอการอนุมัติ (approvalStatus = "pending_approval") */
export async function listPendingApprovalUsers(): Promise<Array<User & { id: string }>> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>(
    `SELECT ${SELECT_COLUMNS} FROM users WHERE approval_status = 'pending_approval' ORDER BY created_at`
  );
  return rows.map(fromRow);
}

/** hash รหัสผ่านของบัญชี email/password (null = ไม่มี/ยังไม่ได้ตั้ง) */
export async function getPasswordHash(userId: string): Promise<string | null> {
  const [rows] = await mysqlPool.query<RowDataPacket[]>("SELECT password_hash FROM users WHERE id = ?", [userId]);
  return rows[0]?.password_hash ?? null;
}

export async function setPasswordHash(userId: string, passwordHash: string): Promise<void> {
  await mysqlPool.query("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, userId]);
}

/** สร้างบัญชีพร้อม password hash ในคำสั่งเดียว (ใช้ตอนสมัครด้วย email/password) */
export async function createEmailUser(userId: string, data: User, passwordHash: string): Promise<void> {
  await upsertUser(userId, data);
  await setPasswordHash(userId, passwordHash);
}

/** ตรวจว่าอ่านตาราง users ได้ — ใช้กับ GET /health */
export async function pingUsersStore(): Promise<void> {
  await mysqlPool.query("SELECT 1 FROM users LIMIT 1");
}
