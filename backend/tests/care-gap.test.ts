import { describe, it, expect } from "vitest";
import { assessCareGaps, classifyDrug, upcrToMgPerG, isUpcrEquivalenceConfirmed, CareGapInput } from "../src/services/careGapAssessment.service";
import type { CareGapDefinition, CareGapParams } from "../src/repositories/ncdRiskCriteria.repository";

const def = (code: string, appliesTo: "all" | "diabetes", extra: Partial<CareGapDefinition> = {}): CareGapDefinition => ({
  code, nameTh: code, missingConditionTh: "", appliesTo, lookbackMonths: 12, ageMin: null, ...extra,
});

const DEFS: CareGapDefinition[] = [
  def("HBA1C", "diabetes"), def("EGFR", "all"), def("UACR", "diabetes"), def("LIPID", "all"),
  def("EYE_SCREEN", "diabetes"), def("FOOT_SCREEN", "diabetes"), def("STATIN", "diabetes", { lookbackMonths: null, ageMin: 40 }),
  def("ACEI_ARB", "all", { lookbackMonths: null }), def("SGLT2I", "diabetes", { lookbackMonths: null }), def("APPT_ADHERENCE", "all", { lookbackMonths: null }),
];

const ASOF = "2026-12-14";

/** ค่านิยามของชุดทดสอบ (ในระบบจริงมาจากชุดเกณฑ์ที่แพทย์รับรอง ไม่ใช่ค่าตายตัวในโค้ด) */
const PARAMS: CareGapParams = {
  lookbackMonths: 12, medWindowDays: 180, apptGraceDays: 7, statinAgeMin: 40, upcrEquivalentMgPerG: 150, upcrConfirmation: null,
};
const CONFIRMED = { confirmedBy: "นพ.ทดสอบ", confirmedAt: "2026-12-20T09:00:00Z", confirmedValue: 150 };

function patient(over: Partial<CareGapInput> = {}): CareGapInput {
  return {
    hn: "000001", asOf: ASOF, age: 55, diagnosisCodes: ["E11"],
    labs: { hba1c: [], egfr: [], creatinine: [], ldl: [], totalCholesterol: [] },
    upcrTests: [], urineMicroalbuminDates: [], eyeScreenDate: null, footScreenDate: null,
    lastDispensed: { statin: null, acei_arb: null, sglt2i: null }, appointments: [], visitDates: [],
    ...over,
  };
}

const status = (r: ReturnType<typeof assessCareGaps>, code: string) => r.items.find((i) => i.code === code)!.status;

describe("care gap — ประชากรและการใช้กับกลุ่มโรค", () => {
  it("ไม่มีรหัสเบาหวาน/ความดัน → ไม่เข้าข่ายทุกรายการ ไม่นับขาด", () => {
    const r = assessCareGaps(patient({ diagnosisCodes: ["J00"] }), DEFS, PARAMS);
    expect(r.inPopulation).toBe(false);
    expect(r.items.every((i) => i.status === "not_applicable")).toBe(true);
    expect(r.gapCount).toBe(0);
  });

  it("ความดันอย่างเดียว → รายการเฉพาะเบาหวานไม่เข้าข่าย แต่ eGFR/ไขมันยังใช้", () => {
    const r = assessCareGaps(patient({ diagnosisCodes: ["I10"] }), DEFS, PARAMS);
    expect(r.inPopulation).toBe(true);
    expect(r.isDiabetes).toBe(false);
    expect(status(r, "HBA1C")).toBe("not_applicable");
    expect(status(r, "EGFR")).toBe("gap");
    expect(status(r, "LIPID")).toBe("gap");
  });
});

describe("care gap — การตรวจตามช่วง 12 เดือน", () => {
  it("ผลตรวจภายใน 12 เดือนไม่ขาด, เก่ากว่า 12 เดือนขาด, ผลลงวันที่อนาคตไม่นับ", () => {
    const r = assessCareGaps(
      patient({
        labs: {
          hba1c: [{ date: "2026-01-10", value: 7 }],
          egfr: [{ date: "2025-12-13", value: 80 }], // เก่ากว่า 12 เดือนหนึ่งวัน
          creatinine: [],
          ldl: [{ date: "2027-01-01", value: 90 }], // อนาคต
          totalCholesterol: [],
        },
      }),
      DEFS,
      PARAMS
    );
    expect(status(r, "HBA1C")).toBe("ok");
    expect(status(r, "EGFR")).toBe("gap");
    expect(status(r, "LIPID")).toBe("gap");
  });

  it("ขอบ 12 เดือนพอดีนับว่าไม่ขาด", () => {
    const r = assessCareGaps(patient({ labs: { hba1c: [{ date: "2025-12-14", value: 7 }], egfr: [], creatinine: [], ldl: [], totalCholesterol: [] } }), DEFS, PARAMS);
    expect(status(r, "HBA1C")).toBe("ok");
  });

  it("Creatinine อย่างเดียวหรือ Total cholesterol อย่างเดียวก็นับว่าตรวจแล้ว", () => {
    const r = assessCareGaps(
      patient({ labs: { hba1c: [], egfr: [], creatinine: [{ date: "2026-06-01", value: 1 }], ldl: [], totalCholesterol: [{ date: "2026-06-01", value: 190 }] } }),
      DEFS,
      PARAMS
    );
    expect(status(r, "EGFR")).toBe("ok");
    expect(status(r, "LIPID")).toBe("ok");
  });

  it("คัดกรองตา/เท้า: ภายใน 12 เดือนไม่ขาด, ไม่มีหรือเก่าขาด", () => {
    const r = assessCareGaps(patient({ eyeScreenDate: "2026-03-01", footScreenDate: "2024-01-01" }), DEFS, PARAMS);
    expect(status(r, "EYE_SCREEN")).toBe("ok");
    expect(status(r, "FOOT_SCREEN")).toBe("gap");
    expect(status(assessCareGaps(patient(), DEFS, PARAMS), "EYE_SCREEN")).toBe("gap");
  });

  it("UACR: Urine Microalbumin ที่ตรวจแล้วนับว่าตรวจ แต่เหตุผลระบุว่าไม่ใช่ UACR จริง", () => {
    const r = assessCareGaps(patient({ urineMicroalbuminDates: ["2026-05-01"] }), DEFS, PARAMS);
    expect(status(r, "UACR")).toBe("ok");
    expect(r.items.find((i) => i.code === "UACR")!.reason).toContain("ไม่ใช่ UACR");
    expect(status(assessCareGaps(patient(), DEFS, PARAMS), "UACR")).toBe("gap");
  });

  it("UACR: uPCR ที่ตรวจแล้วนับว่าตรวจ (ใช้แทน UACR) แม้แปลงหน่วยไม่ได้ แต่เก่ากว่า 12 เดือนไม่นับ", () => {
    const r = assessCareGaps(patient({ upcrTests: [{ date: "2026-05-01", mgPerG: null }] }), DEFS, PARAMS);
    expect(status(r, "UACR")).toBe("ok");
    expect(r.items.find((i) => i.code === "UACR")!.reason).toContain("uPCR");
    expect(status(assessCareGaps(patient({ upcrTests: [{ date: "2025-01-01", mgPerG: 50 }] }), DEFS, PARAMS), "UACR")).toBe("gap");
  });
});

describe("care gap — uPCR แทน UACR ในเงื่อนไข UACR ≥ 30", () => {
  const upcr = (mgPerG: number | null, date = "2026-09-01") => ({ upcrTests: [{ date, mgPerG }] });
  const egfr = (v: number) => ({ hba1c: [], egfr: [{ date: "2026-09-01", value: v }], creatinine: [], ldl: [], totalCholesterol: [] });

  it("ACEi/ARB: uPCR ≥ 150 และไม่ได้รับยา = ขาด, < 150 = ไม่เข้าเงื่อนไข, ไม่มีผล/แปลงไม่ได้ = ไม่ทราบ, ได้รับยา = ปกติ", () => {
    expect(status(assessCareGaps(patient(upcr(150)), DEFS, PARAMS), "ACEI_ARB")).toBe("gap");
    expect(status(assessCareGaps(patient(upcr(149)), DEFS, PARAMS), "ACEI_ARB")).toBe("ok");
    expect(status(assessCareGaps(patient(upcr(null)), DEFS, PARAMS), "ACEI_ARB")).toBe("unknown");
    expect(status(assessCareGaps(patient(upcr(500, "2025-01-01")), DEFS, PARAMS), "ACEI_ARB")).toBe("unknown"); // เก่าเกิน 12 เดือน
    expect(status(assessCareGaps(patient({ ...upcr(500), lastDispensed: { statin: null, acei_arb: "2026-11-01", sglt2i: null } }), DEFS, PARAMS), "ACEI_ARB")).toBe("ok");
  });

  it("SGLT2i: eGFR ปกติแต่ uPCR ≥ 150 = ขาด, eGFR และ uPCR ปกติ = ไม่เข้าเงื่อนไข, ขาดอย่างใดอย่างหนึ่ง = ไม่ทราบ", () => {
    expect(status(assessCareGaps(patient({ labs: egfr(90), ...upcr(300) }), DEFS, PARAMS), "SGLT2I")).toBe("gap");
    expect(status(assessCareGaps(patient({ labs: egfr(90), ...upcr(30) }), DEFS, PARAMS), "SGLT2I")).toBe("ok");
    expect(status(assessCareGaps(patient({ labs: egfr(90) }), DEFS, PARAMS), "SGLT2I")).toBe("unknown");
    expect(status(assessCareGaps(patient({ ...upcr(30) }), DEFS, PARAMS), "SGLT2I")).toBe("unknown"); // ไม่มี eGFR
    expect(status(assessCareGaps(patient({ labs: egfr(45), ...upcr(30) }), DEFS, PARAMS), "SGLT2I")).toBe("gap"); // eGFR 20–59 ยังขาดเหมือนเดิม
  });
});

describe("upcrToMgPerG — แปลงผล uPCR เป็น mg/g", () => {
  it("mg/g คงค่าเดิม, g/g และ mg/mg คูณ 1000", () => {
    expect(upcrToMgPerG("320", "mg/g")).toBe(320);
    expect(upcrToMgPerG("320", "mg/gCr")).toBe(320);
    expect(upcrToMgPerG("0.32", "g/g")).toBe(320);
    expect(upcrToMgPerG("0.15", "mg/mg")).toBe(150);
    expect(upcrToMgPerG("1,250.5", "mg/g")).toBe(1250.5);
  });

  it("หน่วยไม่รู้จัก/ไม่มีหน่วย หรือผลไม่ใช่ตัวเลข = แปลงไม่ได้ (null) ไม่เดาหน่วย", () => {
    expect(upcrToMgPerG("0.32", null)).toBeNull();
    expect(upcrToMgPerG("0.32", "mg/mmol")).toBeNull();
    expect(upcrToMgPerG("Negative", "mg/g")).toBeNull();
    expect(upcrToMgPerG("", "mg/g")).toBeNull();
  });

  it("ผลรูป <x ตัดสินได้เฉพาะเมื่อ x ไม่เกินเกณฑ์ 150, >x ใช้ค่า x", () => {
    expect(upcrToMgPerG("<100", "mg/g")).toBe(0);
    expect(upcrToMgPerG("<500", "mg/g")).toBeNull();
    expect(upcrToMgPerG(">3000", "mg/g")).toBe(3000);
  });
});

describe("care gap — ยา", () => {
  it("statin: เบาหวานอายุ ≥ 40 ที่ไม่ได้รับยาขาด, ได้รับภายใน 180 วันไม่ขาด, เกิน 180 วันขาด", () => {
    expect(status(assessCareGaps(patient(), DEFS, PARAMS), "STATIN")).toBe("gap");
    expect(status(assessCareGaps(patient({ lastDispensed: { statin: "2026-07-01", acei_arb: null, sglt2i: null } }), DEFS, PARAMS), "STATIN")).toBe("ok");
    expect(status(assessCareGaps(patient({ lastDispensed: { statin: "2026-06-01", acei_arb: null, sglt2i: null } }), DEFS, PARAMS), "STATIN")).toBe("gap");
  });

  it("statin: อายุ < 40 ไม่เข้าข่าย, ไม่ทราบอายุ → ไม่ทราบ (ไม่เดา)", () => {
    expect(status(assessCareGaps(patient({ age: 39 }), DEFS, PARAMS), "STATIN")).toBe("not_applicable");
    expect(status(assessCareGaps(patient({ age: null }), DEFS, PARAMS), "STATIN")).toBe("unknown");
  });

  it("ACEi/ARB: ถ้าได้รับยาแล้วไม่ขาด, ถ้าไม่ได้รับ → ไม่ทราบ เพราะไม่มีผล UACR mg/g (ไม่ถือว่าปกติ)", () => {
    expect(status(assessCareGaps(patient({ lastDispensed: { statin: null, acei_arb: "2026-11-01", sglt2i: null } }), DEFS, PARAMS), "ACEI_ARB")).toBe("ok");
    expect(status(assessCareGaps(patient(), DEFS, PARAMS), "ACEI_ARB")).toBe("unknown");
  });

  it("SGLT2i: eGFR 20–59 หรือหัวใจล้มเหลวแล้วไม่ได้รับยา = ขาด, eGFR ปกติ = ไม่ทราบ (เพราะ UACR), ได้รับยา = ปกติ", () => {
    const egfr = (v: number) => ({ hba1c: [], egfr: [{ date: "2026-09-01", value: v }], creatinine: [], ldl: [], totalCholesterol: [] });
    expect(status(assessCareGaps(patient({ labs: egfr(45) }), DEFS, PARAMS), "SGLT2I")).toBe("gap");
    expect(status(assessCareGaps(patient({ labs: egfr(60) }), DEFS, PARAMS), "SGLT2I")).toBe("unknown");
    expect(status(assessCareGaps(patient({ labs: egfr(15) }), DEFS, PARAMS), "SGLT2I")).toBe("unknown"); // < 20 อยู่นอกช่วงของเกณฑ์
    expect(status(assessCareGaps(patient({ diagnosisCodes: ["E11", "I50"] }), DEFS, PARAMS), "SGLT2I")).toBe("gap");
    expect(status(assessCareGaps(patient({ labs: egfr(45), lastDispensed: { statin: null, acei_arb: null, sglt2i: "2026-10-01" } }), DEFS, PARAMS), "SGLT2I")).toBe("ok");
  });
});

describe("care gap — การมาตามนัด", () => {
  /** สร้างนัด + วัน visit: มา = มี visit ในวันนัด, ไม่มา = ไม่มี visit ใกล้วันนัด */
  const appts = (list: [string, boolean][]) => ({
    appointments: list.map(([date]) => ({ date })),
    visitDates: list.filter(([, attended]) => attended).map(([date]) => date),
  });

  it("ขาด 2 นัดล่าสุดติดกัน = ขาด", () => {
    const r = assessCareGaps(patient(appts([["2026-08-01", true], ["2026-10-01", false], ["2026-11-01", false]])), DEFS, PARAMS);
    expect(status(r, "APPT_ADHERENCE")).toBe("gap");
  });

  it("ขาดแค่นัดเดียว หรือขาดไม่ติดกัน = ไม่ขาด", () => {
    expect(status(assessCareGaps(patient(appts([["2026-10-01", true], ["2026-11-01", false]])), DEFS, PARAMS), "APPT_ADHERENCE")).toBe("ok");
    expect(status(assessCareGaps(patient(appts([["2026-09-01", false], ["2026-10-01", true], ["2026-11-01", false]])), DEFS, PARAMS), "APPT_ADHERENCE")).toBe("ok");
  });

  it("นัดที่ช่วง ±7 วันยังไม่ปิด หรือนัดในอนาคต ยังไม่นับว่าขาด", () => {
    const r = assessCareGaps(patient(appts([["2026-10-01", false], ["2026-12-10", false], ["2027-01-05", false]])), DEFS, PARAMS);
    expect(status(r, "APPT_ADHERENCE")).toBe("not_applicable"); // เหลือนัดที่ปิดแล้วเพียง 1 นัด
  });

  it("มี visit ห่างวันนัดไม่เกิน 7 วันนับว่ามาตามนัด (ขอบพอดี), เกิน 7 วันไม่นับ", () => {
    const base = { appointments: [{ date: "2026-10-01" }, { date: "2026-11-01" }] };
    expect(status(assessCareGaps(patient({ ...base, visitDates: ["2026-10-08", "2026-11-08"] }), DEFS, PARAMS), "APPT_ADHERENCE")).toBe("ok");
    expect(status(assessCareGaps(patient({ ...base, visitDates: ["2026-10-09", "2026-11-09"] }), DEFS, PARAMS), "APPT_ADHERENCE")).toBe("gap");
  });
});

describe("care gap — สรุปผล", () => {
  it("นับ gap และ unknown แยกกัน ไม่รวม unknown เป็น gap", () => {
    const r = assessCareGaps(patient(), DEFS, PARAMS);
    expect(r.gapCount).toBe(r.items.filter((i) => i.status === "gap").length);
    expect(r.unknownCount).toBe(2); // ACEI_ARB, SGLT2I
    expect(r.gapCount).toBeGreaterThan(0);
  });

  it("รหัส care gap ที่ไม่รู้จัก → unknown ไม่ใช่ปกติ", () => {
    const r = assessCareGaps(patient(), [def("NEW_THING", "all")], PARAMS);
    expect(status(r, "NEW_THING")).toBe("unknown");
  });

  it("ใช้ช่วงย้อนหลังจากชุดเกณฑ์ (แก้เป็น 6 เดือนแล้วผลเปลี่ยน)", () => {
    const labs = { hba1c: [{ date: "2026-03-01", value: 7 }], egfr: [], creatinine: [], ldl: [], totalCholesterol: [] };
    const defs = [def("HBA1C", "diabetes")];
    expect(status(assessCareGaps(patient({ labs }), defs, { ...PARAMS, lookbackMonths: 12 }), "HBA1C")).toBe("ok");
    expect(status(assessCareGaps(patient({ labs }), defs, { ...PARAMS, lookbackMonths: 6 }), "HBA1C")).toBe("gap");
  });
});

describe("care gap — ค่านิยามต้องมาจากชุดเกณฑ์ (ไม่ fallback เป็นค่าตายตัว)", () => {
  it("ชุดไม่มีค่านิยาม care gap (params = null) → ทุกรายการในประชากรเป็นไม่ทราบ ไม่ใช่ปกติ/ขาด", () => {
    const r = assessCareGaps(patient(), DEFS, null);
    expect(r.items.every((i) => i.status === "unknown")).toBe(true);
    expect(r.gapCount).toBe(0);
    expect(r.upcrWarning).toBe(false);
  });

  it("params = null แต่ผู้ป่วยนอกประชากร/ความดันอย่างเดียว ยังเป็นไม่เข้าข่ายตามเดิม", () => {
    expect(assessCareGaps(patient({ diagnosisCodes: ["J00"] }), DEFS, null).items.every((i) => i.status === "not_applicable")).toBe(true);
    expect(status(assessCareGaps(patient({ diagnosisCodes: ["I10"] }), DEFS, null), "HBA1C")).toBe("not_applicable");
  });

  it("ช่วงยา/ช่วงนัด/อายุ statin ตามชุด: เปลี่ยนค่าแล้วผลเปลี่ยน", () => {
    const lastDispensed = { statin: "2026-06-01", acei_arb: null, sglt2i: null }; // 196 วันก่อน asOf
    expect(status(assessCareGaps(patient({ lastDispensed }), DEFS, PARAMS), "STATIN")).toBe("gap");
    expect(status(assessCareGaps(patient({ lastDispensed }), DEFS, { ...PARAMS, medWindowDays: 200 }), "STATIN")).toBe("ok");
    expect(status(assessCareGaps(patient({ age: 45 }), DEFS, { ...PARAMS, statinAgeMin: 50 }), "STATIN")).toBe("not_applicable");
    // ติดตามนัด: นัด 2 ครั้ง วัน visit ห่าง 10 วัน → grace 7 = ขาด, grace 14 = มา
    const appointments = [{ date: "2026-10-01" }, { date: "2026-11-01" }];
    const visitDates = ["2026-10-11", "2026-11-11"];
    expect(status(assessCareGaps(patient({ appointments, visitDates }), DEFS, PARAMS), "APPT_ADHERENCE")).toBe("gap");
    expect(status(assessCareGaps(patient({ appointments, visitDates }), DEFS, { ...PARAMS, apptGraceDays: 14 }), "APPT_ADHERENCE")).toBe("ok");
  });

  it("ค่าเทียบ uPCR ตามชุด: เปลี่ยนเป็น 200 แล้ว uPCR 150 ไม่เข้าเงื่อนไข", () => {
    const withUpcr = patient({ upcrTests: [{ date: "2026-09-01", mgPerG: 150 }] });
    expect(status(assessCareGaps(withUpcr, DEFS, PARAMS), "ACEI_ARB")).toBe("gap");
    expect(status(assessCareGaps(withUpcr, DEFS, { ...PARAMS, upcrEquivalentMgPerG: 200 }), "ACEI_ARB")).toBe("ok");
  });
});

describe("care gap — ประชากรอ่านรหัสดิบ I10–I15", () => {
  it("รหัส I15 อย่างเดียวอยู่ในประชากร (ไม่ผ่านกลุ่มโรค I10–I14), I16 และรหัสนอกช่วงไม่เข้าข่าย", () => {
    expect(assessCareGaps(patient({ diagnosisCodes: ["I15"] }), DEFS, PARAMS).inPopulation).toBe(true);
    expect(status(assessCareGaps(patient({ diagnosisCodes: ["I15"] }), DEFS, PARAMS), "EGFR")).toBe("gap");
    expect(assessCareGaps(patient({ diagnosisCodes: ["I16"] }), DEFS, PARAMS).inPopulation).toBe(false);
    expect(assessCareGaps(patient({ diagnosisCodes: ["I09"] }), DEFS, PARAMS).inPopulation).toBe(false);
  });
});

describe("care gap — ป้ายเตือนค่าเทียบ uPCR (FR-23)", () => {
  const high = patient({ upcrTests: [{ date: "2026-09-01", mgPerG: 300 }] });

  it("นำค่าเทียบมาตัดสินและชุดไม่มีบันทึกยืนยัน → แสดงป้ายเตือน", () => {
    expect(assessCareGaps(high, DEFS, PARAMS).upcrWarning).toBe(true);
  });

  it("ชุดมีบันทึกยืนยันครบและค่าตรงกับค่าเทียบ → ไม่แสดงป้ายเตือน", () => {
    expect(assessCareGaps(high, DEFS, { ...PARAMS, upcrConfirmation: CONFIRMED }).upcrWarning).toBe(false);
  });

  it("บันทึกยืนยันไม่ครบ หรือค่าที่ยืนยันไม่ตรงกับค่าเทียบที่ใช้ → ยังแสดงป้ายเตือน", () => {
    expect(assessCareGaps(high, DEFS, { ...PARAMS, upcrConfirmation: { ...CONFIRMED, confirmedBy: "  " } }).upcrWarning).toBe(true);
    expect(assessCareGaps(high, DEFS, { ...PARAMS, upcrConfirmation: { ...CONFIRMED, confirmedAt: "" } }).upcrWarning).toBe(true);
    expect(assessCareGaps(high, DEFS, { ...PARAMS, upcrConfirmation: { ...CONFIRMED, confirmedValue: 100 } }).upcrWarning).toBe(true);
    expect(isUpcrEquivalenceConfirmed({ ...PARAMS, upcrConfirmation: CONFIRMED })).toBe(true);
    expect(isUpcrEquivalenceConfirmed(PARAMS)).toBe(false);
  });

  it("ไม่ได้ใช้ค่าเทียบตัดสินรายการใดเลย (ไม่มีผล uPCR / ได้รับยาแล้ว) → ไม่แสดงป้ายเตือน", () => {
    expect(assessCareGaps(patient(), DEFS, PARAMS).upcrWarning).toBe(false);
    const onDrugs = patient({ upcrTests: [{ date: "2026-09-01", mgPerG: 300 }], lastDispensed: { statin: null, acei_arb: "2026-11-01", sglt2i: "2026-11-01" } });
    expect(assessCareGaps(onDrugs, DEFS, PARAMS).upcrWarning).toBe(false);
  });

  it("UACR ที่นับ uPCR ว่าตรวจแล้ว (ไม่เทียบค่า) ไม่ทำให้เกิดป้ายเตือนเอง", () => {
    const r = assessCareGaps(patient({ upcrTests: [{ date: "2026-05-01", mgPerG: null }] }), [def("UACR", "diabetes")], PARAMS);
    expect(r.upcrWarning).toBe(false);
  });
});

describe("classifyDrug", () => {
  it.each([
    ["Simvastatin (B)", "Simvastatin", "statin"],
    ["ATORVASTATIN (B)", "ATORVASTATIN", "statin"],
    ["Enalapril (B)", "ENALAPRIL", "acei_arb"],
    ["LoSARtan  Potassium", "Lorsartan", "acei_arb"], // ชื่อสามัญในฐานข้อมูลสะกดผิด
    ["Forxiga", "dapagliflozin", "sglt2i"],
    ["metFORMIN  (B)", "METFORMIN", null],
    ["AMLOdipine (B)", "amlodipine", null],
  ])("%s → %s", (name, generic, expected) => {
    expect(classifyDrug(name, generic)).toBe(expected);
  });
});
