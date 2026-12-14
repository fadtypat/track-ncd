import "dotenv/config";
import * as mysql from "mysql2/promise";

/**
 * Connection pool ไปยัง MySQL/MariaDB — แยกเป็น 2 pool ตามหน้าที่:
 *
 * 1) `mysqlPool` — ฐานข้อมูลของระบบเอง (ค่าเริ่มต้น localhost, ฐาน trackncd): เก็บตารางที่ระบบนี้เป็นเจ้าของและ
 *    เขียนได้ คือ ClinicalCriteria (`clinical_criteria`), ชุดเกณฑ์ความเสี่ยง `ncd_*` และ (ตั้งแต่ 2026-12-14) ข้อมูลของระบบ:
 *    `audit_log_entries`, `login_sessions`, `hosxp_login_attempts`, `ncd_groups` (backend/sql/app-data-schema.sql)
 *    ค่าอ่านจาก MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE
 * 2) `hosxpPool` — ฐานข้อมูล HOSXP (ตาราง patient, opdscreen, vn_stat, lab, oapp, clinic, opduser ฯลฯ): ระบบนี้ **อ่านอย่างเดียว**
 *    ค่าอ่านจาก HOSXP_MYSQL_HOST, HOSXP_MYSQL_PORT, HOSXP_MYSQL_USER, HOSXP_MYSQL_PASSWORD, HOSXP_MYSQL_DATABASE
 *    ถ้าไม่ได้ตั้ง HOSXP_MYSQL_HOST จะใช้ pool เดียวกับ `mysqlPool` (ฐานเดียวเหมือนเดิม) — ตั้งเมื่อต้องการชี้ไปฐาน
 *    HOSXP จริง/ฐานสำรอง โดยให้ user ของ pool นี้มีสิทธิ์ SELECT อย่างเดียว
 *
 * บัญชีผู้ใช้ (ตาราง `users`) และการเข้าสู่ระบบก็อยู่ในฐานนี้ — ระบบเลิกใช้ Firebase/Firestore แล้ว (2026-12-14)
 *
 * - charset utf8mb4: คอลัมน์ในฐานข้อมูลเป็น tis620 แต่ MySQL แปลงเป็น utf8mb4 ให้ตอนส่งออก
 * - timezone "Z": DATETIME เก็บ/อ่านเป็นเวลา UTC
 * - dateStrings: คืนค่า DATE เป็นสตริง "YYYY-MM-DD" ตรงกับรูปแบบเดิมที่ API ส่งออก
 */
const commonOptions = {
  charset: "utf8mb4",
  dateStrings: true,
  timezone: "Z",
  connectionLimit: 10,
  // NFR-08 / technology-stack.md § 2.10: รอเชื่อมต่อฐานข้อมูลไม่เกิน 5 วินาที (ไม่ให้ค้างจนกว่า OS ตัดเอง)
  connectTimeout: 5000,
} as const;

export const mysqlPool = mysql.createPool({
  host: process.env.MYSQL_HOST ?? "localhost",
  port: Number(process.env.MYSQL_PORT ?? 3306),
  user: process.env.MYSQL_USER ?? "root",
  password: process.env.MYSQL_PASSWORD ?? "",
  database: process.env.MYSQL_DATABASE ?? "trackncd",
  ...commonOptions,
});

const rawHosxpPool: mysql.Pool = process.env.HOSXP_MYSQL_HOST
  ? mysql.createPool({
      host: process.env.HOSXP_MYSQL_HOST,
      port: Number(process.env.HOSXP_MYSQL_PORT ?? 3306),
      user: process.env.HOSXP_MYSQL_USER ?? "root",
      password: process.env.HOSXP_MYSQL_PASSWORD ?? "",
      database: process.env.HOSXP_MYSQL_DATABASE ?? "hosxp",
      ...commonOptions,
    })
  : mysqlPool;

/** true เมื่อ HOSXP ถูกตั้งเป็นฐานแยกจากฐานของระบบ (ใช้แสดงในรายงานสุขภาพระบบ) */
export const hosxpIsSeparate = rawHosxpPool !== mysqlPool;

/**
 * นโยบาย timeout/retry ของการเรียก HOSXP (NFR-08, technology-stack.md § 2.10: retry 2 ครั้ง):
 * - retry เฉพาะข้อผิดพลาดด้านการเชื่อมต่อ (เครือข่าย/เชื่อมต่อไม่ได้) ไม่ retry error ของ SQL และไม่ retry เมื่อ
 *   query รันนานเกินกำหนด (กันยิง query หนักซ้ำ) — ปลอดภัยเพราะ pool นี้ใช้ SELECT เท่านั้น
 * - query ที่รันเกินเพดานเวลา 5 วินาที (technology-stack.md § 2.10; ปรับได้ด้วย HOSXP_QUERY_TIMEOUT_MS) ถูกตัดทิ้งฝั่งแอป เพื่อไม่ให้หน้าจอ
 *   ค้างไม่รู้จบ — วัดแล้ว query ของ dashboard/รายชื่อ/ผู้ป่วยใช้ราว 0.1-0.2 วินาทีบนฐาน trackncd ปัจจุบัน; ถ้าชี้ไปฐาน HOSXP จริงที่ข้อมูลมาก
 *   แล้ว query สรุปช้ากว่านี้ ให้วัดใหม่และพิจารณาเพิ่มค่านี้
 */
const HOSXP_RETRIES = 2;
const HOSXP_QUERY_TIMEOUT_MS = Number(process.env.HOSXP_QUERY_TIMEOUT_MS ?? 5000);
const TRANSIENT_CODES = new Set([
  "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH", "ENOTFOUND", "EPIPE",
  "PROTOCOL_CONNECTION_LOST", "PROTOCOL_SEQUENCE_TIMEOUT",
]);

class HosxpQueryTimeout extends Error {
  code = "HOSXP_QUERY_TIMEOUT";
}

/**
 * ฐาน HOSXP ใช้ไม่ได้ (เชื่อมต่อไม่ได้ครบรอบ retry / query หมดเวลา / ถูกปฏิเสธสิทธิ์) — NFR-08: ข้อความนี้ตั้งใจให้ผู้ใช้เห็น
 * (ไม่มีรายละเอียดภายใน; สาเหตุจริงอยู่ใน `cause` สำหรับ log ฝั่งเซิร์ฟเวอร์) route ตอบเป็น 503 ผ่าน internalError
 */
export class HosxpUnavailableError extends Error {
  constructor(message = "เชื่อมต่อฐานข้อมูล HOSXP ไม่ได้ กรุณาลองใหม่ภายหลัง หรือติดต่อผู้ดูแลระบบ", cause?: unknown) {
    super(message);
    this.cause = cause;
  }
}

/** error ที่แปลว่า "ใช้ฐานนี้ไม่ได้" แต่ไม่ควร retry (retry ไปก็ไม่หาย หรือซ้ำภาระ) */
const UNAVAILABLE_NO_RETRY = new Set(["HOSXP_QUERY_TIMEOUT", "ER_ACCESS_DENIED_ERROR", "ER_DBACCESS_DENIED_ERROR", "ER_CON_COUNT_ERROR"]);

const isTransient = (error: unknown): boolean =>
  typeof error === "object" && error !== null && TRANSIENT_CODES.has((error as { code?: string }).code ?? "");

async function queryWithPolicy(...args: unknown[]): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        (rawHosxpPool.query as (...a: unknown[]) => Promise<unknown>)(...args),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new HosxpQueryTimeout("HOSXP query timeout")), HOSXP_QUERY_TIMEOUT_MS);
        }),
      ]);
    } catch (error) {
      const code = (error as { code?: string } | null)?.code ?? "";
      if (isTransient(error) && attempt < HOSXP_RETRIES) continue;
      if (isTransient(error) || UNAVAILABLE_NO_RETRY.has(code)) throw new HosxpUnavailableError(undefined, error);
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}

/** ฐาน HOSXP (อ่านอย่างเดียว) — ใช้ได้เฉพาะ `query` (ผ่านนโยบาย timeout/retry ข้างบน) กับ `end` */
export const hosxpPool: Pick<mysql.Pool, "query" | "end"> = {
  query: queryWithPolicy as unknown as mysql.Pool["query"],
  end: () => rawHosxpPool.end(),
};
