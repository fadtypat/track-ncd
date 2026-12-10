import type { RowDataPacket } from "mysql2";
import { mysqlPool } from "../config/mysql";

/**
 * ตาราง opduser ของ HOSXP (read-only — NFR-01) ใช้ตรวจ credential ของ OP-03
 * passweb เก็บเป็น MD5 hex ตามที่ HOSXP ใช้
 */
export interface HosxpUserRow {
  loginname: string;
  passweb: string;
  name: string;
  entryposition: string | null;
  groupname: string | null;
  account_disable: string;
}

const TIMEOUT_MS = 5000;
const RETRIES = 2;

class ConnectionTimeout extends Error {}

/** ค้นหา opduser ด้วย loginname — timeout 5 วินาที/retry 2 ครั้ง (technology-stack.md § 2.10) */
export async function findHosxpUser(loginname: string): Promise<HosxpUserRow | null> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const query = mysqlPool.query<RowDataPacket[]>(
        "SELECT loginname, passweb, name, entryposition, groupname, account_disable FROM opduser WHERE loginname = ? LIMIT 1",
        [loginname]
      );
      const rows = await Promise.race([
        query,
        new Promise<never>((_, reject) => setTimeout(() => reject(new ConnectionTimeout()), TIMEOUT_MS)),
      ]);
      return (rows[0][0] as HosxpUserRow | undefined) ?? null;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
