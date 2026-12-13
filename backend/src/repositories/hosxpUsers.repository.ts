import type { RowDataPacket } from "mysql2";
import { hosxpPool } from "../config/mysql";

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

/** เพดานรอผลของการ login (NFR-08: ให้ผู้ใช้รู้เร็วว่า HOSXP ใช้ไม่ได้ จึงสั้นกว่าเพดาน query ทั่วไป) */
const TIMEOUT_MS = 5000;

class ConnectionTimeout extends Error {}

/**
 * ค้นหา opduser ด้วย loginname — retry 2 ครั้งเมื่อเชื่อมต่อไม่ได้ทำใน hosxpPool แล้ว (config/mysql.ts)
 * ที่นี่จึงเหลือแค่เพดาน 5 วินาทีของคำขอ login (technology-stack.md § 2.10)
 */
export async function findHosxpUser(loginname: string): Promise<HosxpUserRow | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const rows = await Promise.race([
      hosxpPool.query<RowDataPacket[]>(
        "SELECT loginname, passweb, name, entryposition, groupname, account_disable FROM opduser WHERE loginname = ? LIMIT 1",
        [loginname]
      ),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ConnectionTimeout()), TIMEOUT_MS);
      }),
    ]);
    return (rows[0][0] as HosxpUserRow | undefined) ?? null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
