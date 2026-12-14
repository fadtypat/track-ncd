import { describe, expect, it } from "vitest";
import { buildPatientSummary, SUMMARY_DISCLAIMER } from "../src/services/patientSummary.service";
import type { NcdRiskAssessment } from "../src/services/ncdRiskAssessment.service";

function assessment(over: Partial<NcdRiskAssessment> = {}): NcdRiskAssessment {
  return {
    hn: "000001",
    criteriaSet: { code: "ncd_v1", name: "ชุดเกณฑ์ทดสอบ", status: "certified", isDraft: false },
    trafficLight: { band: "yellow", bandNameTh: "เหลือง", bp: "เขียว", hba1c: "เหลือง", fbs: null },
    complications: [],
    organRisks: [
      { organ: "kidney", level: "high", matched: ["eGFR ล่าสุด < 30"], unevaluable: [] },
      { organ: "foot", level: "unknown", matched: [], unevaluable: ["ผลคัดกรองเท้า/monofilament/ABI"] },
    ],
    overall: { level: "low", matched: [], proposedActionTh: "ห้ามแสดง", incomplete: true, unevaluable: ["UACR ≥ 30"] },
    ...over,
  };
}

describe("buildPatientSummary (FR-24–FR-26)", () => {
  it("ผู้ป่วยนอกกลุ่มโรค → ไม่ประกอบ ไม่มีข้อความและคำเตือน (ไม่ใช่ error)", () => {
    const s = buildPatientSummary(assessment(), ["J44.1", "I20.0"]);
    expect(s).toEqual({ status: "not_composed_out_of_scope", text: null, disclaimer: null });
  });

  it("เบาหวาน E11 และความดัน I15 → ประกอบข้อความพร้อมคำเตือนเสมอ", () => {
    const s = buildPatientSummary(assessment(), ["E119", "I15"]);
    expect(s.status).toBe("composed");
    expect(s.text).toContain("สรุปผลประเมินความเสี่ยงโรคแทรกซ้อน");
    expect(s.disclaimer).toBe(SUMMARY_DISCLAIMER);
  });

  it("I15 อย่างเดียวก็ได้รับข้อความสรุป (ช่วง I10-I15)", () => {
    expect(buildPatientSummary(assessment(), ["I15"]).status).toBe("composed");
  });

  it("รายการข้อมูลไม่พอระบุ 'ข้อมูลไม่เพียงพอสำหรับประเมิน' และไม่ทำให้รายการอื่นหาย (FR-25 ข)", () => {
    const text = buildPatientSummary(assessment(), ["E11"]).text!;
    expect(text).toContain("- เท้า: ข้อมูลไม่เพียงพอสำหรับประเมิน");
    expect(text).toContain("- ไต: ความเสี่ยงสูง — eGFR ล่าสุด < 30");
      });

  it("ระดับรวมต่ำแต่ข้อมูลไม่ครบ ห้ามสรุปว่าไม่เสี่ยง/ปกติ (FR-25 ข)", () => {
    const text = buildPatientSummary(assessment(), ["E11"]).text!;
    expect(text).toContain("ระดับความเสี่ยงรวม: ต่ำ ตามเกณฑ์ที่ระบบใช้ (บางเงื่อนไขยังประเมินไม่ได้)");
    expect(text).not.toMatch(/ไม่เสี่ยง|ปกติ/);
  });

  it("ไม่มีสีปิงปองเลย → ระบุข้อมูลไม่เพียงพอ ไม่ระบุสี (FR-25)", () => {
    const text = buildPatientSummary(
      assessment({ trafficLight: { band: null, bandNameTh: null, bp: null, hba1c: null, fbs: null } }),
      ["E11"]
    ).text!;
    expect(text).toContain("ปิงปองจราจร: ข้อมูลไม่เพียงพอสำหรับประเมิน ·");
  });

  it("ไม่ระบุการคัดแยก และไม่คัดลอก proposedActionTh (FR-26)", () => {
    const text = buildPatientSummary(assessment({ overall: { ...assessment().overall, level: "very_high", matched: ["กลุ่มสีดำ"] } }), ["E11"]).text!;
    expect(text).not.toMatch(/ควรพบแพทย์|พยาบาลตรวจแทน|ห้ามแสดง/);
  });

  it("ประกอบไม่สำเร็จ → not_composed_failed ไม่ throw ไม่มีข้อความ/คำเตือนลอยๆ (FR-24)", () => {
    const broken = { ...assessment(), organRisks: null } as unknown as NcdRiskAssessment;
    const s = buildPatientSummary(broken, ["E11"]);
    expect(s).toEqual({ status: "not_composed_failed", text: null, disclaimer: null });
  });
});
