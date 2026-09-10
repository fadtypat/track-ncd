import "dotenv/config";
import * as path from "path";
import { db } from "../src/config/firebase";
import { parseSqlDump, SqlValue } from "./lib/sql-dump-parser";

/**
 * แปลง trackncd.sql (dump แบบ HOSXP, ดู docs/02-design/02-technical/detailed-design/firestore-data-model.md
 * บรรทัด 13-16 สำหรับข้อจำกัดที่การ import ครั้งนี้เบี่ยงเบนไปโดยตั้งใจ — ผู้ใช้ยืนยันให้ import
 * ตรงๆ เข้า Firestore แทนการอ่านสดจาก HOSXP) ให้เป็นโครงสร้าง NoSQL:
 *
 *   hosxpPatients/{hn}
 *     .clinicMemberships: [{ clinicmemberId, clinic, regDate }]
 *     visits/{vn}
 *       labOrders/{labOrderNumber}
 *         .results: [{ labItemCode, labItemNameRef, normalValueRef, subGroupCode, result }]
 *   hosxpClinics/{clinic}
 *   hosxpLabItems/{labItemsCode}
 *
 * รันซ้ำได้ปลอดภัย (idempotent) — ทุก document ID มาจาก natural key ของข้อมูลเดิม
 */

type Row = Record<string, SqlValue>;

const DUMP_PATH = path.resolve(__dirname, "../../trackncd.sql");

// ลำดับ column ต้องตรงกับ CREATE TABLE ใน trackncd.sql เป๊ะ
const COLUMNS: Record<string, string[]> = {
  t_clinic: [
    "clinic", "name", "labparam", "icd10", "chronic", "clinic_guid", "pcu_code",
    "oapp_activity_id", "disable_dialog", "jhcis", "hos_guid", "no_export", "active_status",
    "hosxp_clinic_type_id", "online_register_type_id", "online_ncd_segment_id", "online_ncd_key",
    "depcode", "location", "phone", "oldcode", "open_time", "close_time", "app_limit_qty",
    "limit_access", "sss_clinic_code", "use_app_qs_slot", "queue_prefix", "kiosk_opd_qs_room_id",
    "opd_kios_dep_menu_id", "opd_qs_schedule_tmpl_type_id", "moph_vaccine_ncd_id", "phr_skip",
  ],
  t_clinicmember: ["clinicmember_id", "hn", "regdate", "clinic"],
  t_lab_head: [
    "lab_order_number", "vn", "hn", "order_date", "report_date", "report_time",
    "confirm_report", "sub_group_list",
  ],
  t_lab_items: [
    "lab_items_code", "lab_items_name", "lab_items_unit", "lab_items_normal_value",
    "sub_group_list", "range_check", "range_check_min", "range_check_max", "tmlt_code",
  ],
  t_lab_order: [
    "lab_order_number", "lab_items_code", "lab_items_name_ref", "lab_items_normal_value_ref",
    "lab_items_sub_group_code", "lab_order_result",
  ],
  t_opdscreen: [
    "vn", "hn", "vstdate", "vsttime", "bpd", "bps", "bw", "height", "cc", "pe", "hpi", "pmh",
    "symptom", "waist", "bmi",
  ],
  t_ovst: ["vn", "hn", "vstdate", "vsttime", "doctor", "diag_text"],
  t_patient: ["hn", "pname", "fname", "lname", "birthday", "drugallergy", "nationality", "sex"],
  t_vn_stat: [
    "vn", "hn", "pdx", "dx0", "dx1", "dx2", "dx3", "dx4", "dx5", "age_y", "age_m", "age_d", "vstdate",
  ],
};

function toRows(tuples: SqlValue[][], columns: string[]): Row[] {
  return tuples.map((tuple) => {
    const row: Row = {};
    columns.forEach((col, i) => {
      row[col] = tuple[i] ?? null;
    });
    return row;
  });
}

function toCamel(snakeCase: string): string {
  return snakeCase.replace(/_([a-z0-9])/g, (_match, c: string) => c.toUpperCase());
}

/** แปลงทุก key ของ object จาก snake_case เป็น camelCase (ใช้กับตาราง lookup ที่เก็บทั้งแถว) */
function camelizeRow(row: Row, skipKeys: string[] = []): Record<string, SqlValue> {
  const out: Record<string, SqlValue> = {};
  for (const [key, value] of Object.entries(row)) {
    if (skipKeys.includes(key)) continue;
    out[toCamel(key)] = value;
  }
  return out;
}

function groupBy<T>(rows: T[], keyFn: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyFn(row);
    const bucket = map.get(key);
    if (bucket) bucket.push(row);
    else map.set(key, [row]);
  }
  return map;
}

class BatchWriter {
  private batch = db.batch();
  private pending = 0;
  private committed = 0;
  private static readonly MAX_OPS_PER_BATCH = 500;

  async set(ref: FirebaseFirestore.DocumentReference, data: FirebaseFirestore.DocumentData) {
    this.batch.set(ref, data, { merge: true });
    this.pending++;
    if (this.pending >= BatchWriter.MAX_OPS_PER_BATCH) {
      await this.flush();
    }
  }

  async flush() {
    if (this.pending === 0) return;
    await this.batch.commit();
    this.committed += this.pending;
    this.batch = db.batch();
    this.pending = 0;
  }

  get totalCommitted() {
    return this.committed;
  }
}

async function main() {
  console.log(`อ่านไฟล์ ${DUMP_PATH} ...`);
  const dump = parseSqlDump(DUMP_PATH);

  const patientRows = toRows(dump.t_patient ?? [], COLUMNS.t_patient);
  const clinicRows = toRows(dump.t_clinic ?? [], COLUMNS.t_clinic);
  const clinicMemberRows = toRows(dump.t_clinicmember ?? [], COLUMNS.t_clinicmember);
  const labItemRows = toRows(dump.t_lab_items ?? [], COLUMNS.t_lab_items);
  const labOrderRows = toRows(dump.t_lab_order ?? [], COLUMNS.t_lab_order);
  const labHeadRows = toRows(dump.t_lab_head ?? [], COLUMNS.t_lab_head);
  const ovstRows = toRows(dump.t_ovst ?? [], COLUMNS.t_ovst);
  const opdscreenRows = toRows(dump.t_opdscreen ?? [], COLUMNS.t_opdscreen);
  const vnStatRows = toRows(dump.t_vn_stat ?? [], COLUMNS.t_vn_stat);

  console.log(
    `พาร์สแล้ว: patient=${patientRows.length} clinic=${clinicRows.length} ` +
      `clinicmember=${clinicMemberRows.length} lab_items=${labItemRows.length} ` +
      `lab_order=${labOrderRows.length} lab_head=${labHeadRows.length} ovst=${ovstRows.length} ` +
      `opdscreen=${opdscreenRows.length} vn_stat=${vnStatRows.length}`
  );

  // --- Group ข้อมูลในหน่วยความจำตาม key ธรรมชาติ ---
  const clinicMembersByHn = groupBy(clinicMemberRows, (r) => String(r.hn));
  const opdscreenByVn = new Map(opdscreenRows.map((r) => [String(r.vn), r]));
  const vnStatByVn = new Map(vnStatRows.map((r) => [String(r.vn), r]));
  const ovstByHn = groupBy(ovstRows, (r) => String(r.hn));
  const labHeadByHn = groupBy(labHeadRows, (r) => String(r.hn));
  const labOrderItemsByOrderNumber = groupBy(labOrderRows, (r) => String(r.lab_order_number));

  const allHns = new Set<string>([
    ...patientRows.map((r) => String(r.hn)),
    ...clinicMembersByHn.keys(),
    ...ovstByHn.keys(),
    ...labHeadByHn.keys(),
  ]);
  const patientByHn = new Map(patientRows.map((r) => [String(r.hn), r]));

  const writer = new BatchWriter();
  const counts = { patients: 0, visits: 0, labOrders: 0, clinics: 0, labItems: 0 };

  // --- hosxpClinics, hosxpLabItems (top-level lookup, เก็บทั้งแถว) ---
  for (const row of clinicRows) {
    const ref = db.collection("hosxpClinics").doc(String(row.clinic));
    await writer.set(ref, camelizeRow(row, ["clinic"]));
    counts.clinics++;
  }
  for (const row of labItemRows) {
    const ref = db.collection("hosxpLabItems").doc(String(row.lab_items_code));
    await writer.set(ref, camelizeRow(row, ["lab_items_code"]));
    counts.labItems++;
  }

  // --- hosxpPatients/{hn} (+ visits/{vn} + labOrders/{labOrderNumber} ซ้อนข้างใน) ---
  for (const hn of allHns) {
    const patientRow = patientByHn.get(hn);
    const clinicMemberships = (clinicMembersByHn.get(hn) ?? []).map((r) => ({
      clinicmemberId: r.clinicmember_id,
      clinic: r.clinic,
      regDate: r.regdate,
    }));

    const patientRef = db.collection("hosxpPatients").doc(hn);
    await writer.set(patientRef, {
      pname: patientRow?.pname ?? null,
      fname: patientRow?.fname ?? null,
      lname: patientRow?.lname ?? null,
      birthday: patientRow?.birthday ?? null,
      drugAllergy: patientRow?.drugallergy ?? null,
      nationality: patientRow?.nationality ?? null,
      sex: patientRow?.sex ?? null,
      clinicMemberships,
    });
    counts.patients++;

    // visits/{vn} — รวม t_ovst + t_opdscreen + t_vn_stat ที่ key เดียวกัน (vn)
    for (const ovst of ovstByHn.get(hn) ?? []) {
      const vn = String(ovst.vn);
      const opdscreen = opdscreenByVn.get(vn);
      const vnStat = vnStatByVn.get(vn);

      const dx = vnStat
        ? [vnStat.dx0, vnStat.dx1, vnStat.dx2, vnStat.dx3, vnStat.dx4, vnStat.dx5].filter(
            (code): code is string => code !== null && code !== ""
          )
        : [];

      const visitRef = patientRef.collection("visits").doc(vn);
      await writer.set(visitRef, {
        vstDate: ovst.vstdate,
        vstTime: ovst.vsttime,
        doctor: ovst.doctor,
        diagText: ovst.diag_text,
        bpd: opdscreen?.bpd ?? null,
        bps: opdscreen?.bps ?? null,
        bw: opdscreen?.bw ?? null,
        height: opdscreen?.height ?? null,
        cc: opdscreen?.cc ?? null,
        pe: opdscreen?.pe ?? null,
        hpi: opdscreen?.hpi ?? null,
        pmh: opdscreen?.pmh ?? null,
        symptom: opdscreen?.symptom ?? null,
        waist: opdscreen?.waist ?? null,
        bmi: opdscreen?.bmi ?? null,
        pdx: vnStat?.pdx ?? null,
        dx,
        ageY: vnStat?.age_y ?? null,
        ageM: vnStat?.age_m ?? null,
        ageD: vnStat?.age_d ?? null,
      });
      counts.visits++;
    }

    // labOrders/{labOrderNumber} — จาก t_lab_head ทั้งหมดของผู้ป่วยนี้ ใช้ vn ของ lab_head เอง
    // เป็น path เสมอ (ไม่กรองผ่าน visit จาก t_ovst) เพราะพบว่า lab_head บางแถวใช้เลข vn คนละชุดกับ
    // t_ovst (เช่น order ที่มาจากใบสั่ง lab ล้วนๆ ไม่ผูกกับ visit OPD) — ถ้ากรองผ่าน visit ก่อน จะทำ
    // ให้ผลแล็บ 19 รายการ (จาก 850) หายไปเงียบๆ
    for (const labHead of labHeadByHn.get(hn) ?? []) {
      const vn = String(labHead.vn);
      const labOrderNumber = String(labHead.lab_order_number);
      const results = (labOrderItemsByOrderNumber.get(labOrderNumber) ?? []).map((r) => ({
        labItemCode: r.lab_items_code,
        labItemNameRef: r.lab_items_name_ref,
        normalValueRef: r.lab_items_normal_value_ref,
        subGroupCode: r.lab_items_sub_group_code,
        result: r.lab_order_result,
      }));

      const labOrderRef = patientRef.collection("visits").doc(vn).collection("labOrders").doc(labOrderNumber);
      await writer.set(labOrderRef, {
        orderDate: labHead.order_date,
        reportDate: labHead.report_date,
        reportTime: labHead.report_time,
        confirmed: labHead.confirm_report === "Y",
        subGroupList: labHead.sub_group_list,
        results,
      });
      counts.labOrders++;
    }
  }

  await writer.flush();

  console.log("เสร็จสิ้น — เขียนเข้า Firestore แล้ว:");
  console.log(`  hosxpPatients: ${counts.patients}`);
  console.log(`  hosxpPatients/*/visits: ${counts.visits}`);
  console.log(`  hosxpPatients/*/visits/*/labOrders: ${counts.labOrders}`);
  console.log(`  hosxpClinics: ${counts.clinics}`);
  console.log(`  hosxpLabItems: ${counts.labItems}`);
  console.log(`  รวม write operation ทั้งหมด: ${writer.totalCommitted}`);
}

main().catch((error) => {
  console.error("import ล้มเหลว:", error);
  process.exit(1);
});
