import * as fs from "fs";

/**
 * Parser เฉพาะรูปแบบ dump ของ trackncd.sql (Navicat Premium Data Transfer, MySQL/MariaDB)
 * ยืนยันแล้วว่าทุกแถวอยู่ใน `INSERT INTO \`table\` VALUES (...);` บรรทัดละ 1 tuple เสมอ
 * (ไม่มี multi-row insert) จึงพาร์สแบบ per-line ได้โดยไม่ต้องเขียน SQL parser เต็มรูปแบบ
 */

const INSERT_LINE = /^INSERT INTO `([a-zA-Z0-9_]+)` VALUES \((.*)\);$/;

// มาตรฐาน escape sequence ของ MySQL ในค่า string (ดู MySQL docs § String Literals)
const MYSQL_ESCAPES: Record<string, string> = {
  "'": "'",
  "\\": "\\",
  "0": "\0",
  "n": "\n",
  "r": "\r",
  "t": "\t",
  "b": "\b",
  "Z": "\x1a",
};

export type SqlValue = string | number | null;

/**
 * แปลง string ของ 1 tuple (เนื้อหาในวงเล็บของ VALUES) เป็น array ของค่า JS ดิบ
 * รองรับ NULL, ตัวเลข, และ string ที่ครอบด้วย '...' (escape \' และ \\)
 */
function parseTuple(tuple: string): SqlValue[] {
  const values: SqlValue[] = [];
  let i = 0;
  const len = tuple.length;

  while (i < len) {
    // ข้าม whitespace และ comma คั่นค่า
    while (i < len && (tuple[i] === " " || tuple[i] === ",")) i++;
    if (i >= len) break;

    if (tuple[i] === "'") {
      // ค่า string — อ่านจนกว่าจะเจอ ' ที่ไม่ได้ escape
      i++; // ข้าม opening quote
      let str = "";
      while (i < len) {
        const ch = tuple[i];
        if (ch === "\\" && i + 1 < len) {
          const next = tuple[i + 1];
          const decoded = MYSQL_ESCAPES[next];
          if (decoded !== undefined) {
            str += decoded;
            i += 2;
            continue;
          }
          str += ch;
          i++;
          continue;
        }
        if (ch === "'") {
          i++; // ข้าม closing quote
          break;
        }
        str += ch;
        i++;
      }
      values.push(str);
    } else {
      // ค่า NULL หรือตัวเลข — อ่านจนกว่าจะเจอ comma ถัดไป
      let raw = "";
      while (i < len && tuple[i] !== ",") {
        raw += tuple[i];
        i++;
      }
      raw = raw.trim();
      if (raw === "NULL") {
        values.push(null);
      } else {
        values.push(Number(raw));
      }
    }
  }

  return values;
}

/**
 * อ่านไฟล์ dump ทั้งหมด คืนค่าเป็น map ของ ชื่อตาราง -> array ของ tuple ที่พาร์สแล้ว
 */
export function parseSqlDump(filePath: string): Record<string, SqlValue[][]> {
  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);
  const tables: Record<string, SqlValue[][]> = {};

  for (const line of lines) {
    const match = INSERT_LINE.exec(line);
    if (!match) continue;

    const [, tableName, tupleContent] = match;
    if (!tables[tableName]) tables[tableName] = [];
    tables[tableName].push(parseTuple(tupleContent));
  }

  return tables;
}
