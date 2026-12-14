import { describe, it, expect } from "vitest";
import { assessAgainstCriteria } from "../src/services/ncdRiskAssessment.service";
import type { PatientRiskInputs } from "../src/repositories/hosxpPatients.repository";
import type { NcdCriteriaSet } from "../src/repositories/ncdRiskCriteria.repository";
import { upcrToMgPerG } from "../src/services/careGapAssessment.service";

// ชุดเกณฑ์ขั้นต่ำ: เฉพาะ threshold ที่ assessAgainstCriteria อ่าน (ไม่มี band/ภาวะแทรกซ้อน)
const T = (threshold: number) => ({ threshold, durationDays: null });
const SET: NcdCriteriaSet = {
  id: 1, code: "t", name: "t", status: "certified", careGaps: [], bands: [], complications: [],
  overallLevels: [{ riskLevel: "high", proposedActionTh: "x" }, { riskLevel: "low", proposedActionTh: "y" }],
  thresholds: new Map([
    ["kidney:very_high:egfr_latest", T(30)], ["kidney:high:egfr", { threshold: 60, durationDays: 90 }],
    ["kidney:high:egfr_decline_per_year", T(5)], ["cardio:high:bp_latest_systolic", T(180)],
    ["cardio:high:ldl", T(190)], ["cardio:high:egfr_latest", T(45)], ["eye:moderate:hba1c", T(8)],
  ]),
};

function inputs(over: Partial<PatientRiskInputs> = {}): PatientRiskInputs {
  return {
    hn: "000001", age: 55, sexCode: "1", diagnosisCodes: ["E11"], bpReadings: [],
    labs: { hba1c: [], fbs: [], creatinine: [{ date: "2026-06-01", value: 1 }], egfr: [{ date: "2026-06-01", value: 90 }], ldl: [], totalCholesterol: [] },
    upcr: [], footScreening: null, eyeScreening: null, smoking: null, cvdChart: [], ...over,
  };
}
const kidney = (a: ReturnType<typeof assessAgainstCriteria>) => a.organRisks.find((o) => o.organ === "kidney")!;

describe("ประเมินความเสี่ยง — uPCR ใช้แทน UACR ≥ 30", () => {
  it("ไม่มีผล uPCR: ไม่เดาว่าปกติ ระบุ UACR เป็นเงื่อนไขที่ประเมินไม่ได้ (พฤติกรรมเดิม)", () => {
    const a = assessAgainstCriteria(inputs(), SET);
    expect(kidney(a).unevaluable.join()).toContain("UACR");
    expect(a.overall.unevaluable).toContain("UACR ≥ 30");
  });

  it("uPCR ≥ 150 mg/g: ไตเสี่ยงสูง ระดับรวมสูง และ UACR ไม่ค้างเป็น unevaluable", () => {
    const a = assessAgainstCriteria(inputs({ upcr: [{ date: "2026-08-01", value: 320 }] }), SET);
    expect(kidney(a).level).toBe("high");
    expect(kidney(a).matched.join()).toContain("uPCR 320");
    expect(kidney(a).unevaluable).toEqual([]);
    expect(a.overall.level).toBe("high");
    expect(a.overall.unevaluable).not.toContain("UACR ≥ 30");
  });

  it("uPCR < 150 mg/g: ไม่เข้าเงื่อนไข (ไตยังเป็น low) แต่ถือว่าประเมินแล้ว", () => {
    const a = assessAgainstCriteria(inputs({ upcr: [{ date: "2026-08-01", value: 100 }] }), SET);
    expect(kidney(a).level).toBe("low");
    expect(a.overall.unevaluable).not.toContain("UACR ≥ 30");
  });

  it("ใช้ผล uPCR ล่าสุด: ค่าเก่าสูงแต่ล่าสุดต่ำ = ไม่เข้าเงื่อนไข", () => {
    const a = assessAgainstCriteria(inputs({ upcr: [{ date: "2026-01-01", value: 500 }, { date: "2026-09-01", value: 40 }] }), SET);
    expect(kidney(a).level).toBe("low");
  });

  it("ตา: uPCR ≥ 150 นับเป็นปัจจัยเดียวกับ eGFR < 60 (ปัจจัยที่ 4) — ต้องมี ≥ 2 ปัจจัยจึงเป็นปานกลาง", () => {
    const eye = (i: PatientRiskInputs) => assessAgainstCriteria(i, SET).organRisks.find((o) => o.organ === "eye")!;
    const labs = { ...inputs().labs, hba1c: [{ date: "2026-06-01", value: 9 }] };
    expect(eye(inputs({ labs, upcr: [{ date: "2026-08-01", value: 300 }] })).level).toBe("moderate"); // HbA1c ≥ 8 + uPCR
    expect(eye(inputs({ labs })).level).not.toBe("moderate"); // HbA1c อย่างเดียว 1 ปัจจัย
    const both = { ...labs, egfr: [{ date: "2026-06-01", value: 50 }] };
    expect(eye(inputs({ labs: both, upcr: [{ date: "2026-08-01", value: 300 }] })).matched.join()).toContain("2 ข้อ"); // eGFR + uPCR = ปัจจัยเดียว
  });
});

describe("upcrToMgPerG — ใช้ร่วมกับ loader", () => {
  it("แปลงได้และไม่เดาหน่วย", () => {
    expect(upcrToMgPerG("0.4", "g/g")).toBe(400);
    expect(upcrToMgPerG("0.4", "")).toBeNull();
  });
});
