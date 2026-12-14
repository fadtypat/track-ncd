import { describe, it, expect } from "vitest";
import { heightFromBmi } from "../src/repositories/hosxpPatients.repository";

describe("heightFromBmi", () => {
  it("ย้อนส่วนสูงจากน้ำหนักและ BMI ที่คำนวณจากส่วนสูงจำนวนเต็ม", () => {
    expect(heightFromBmi(50, 20.812)).toBe(155);
    expect(heightFromBmi(74, 25.909)).toBe(169);
  });
  it("ไม่มีน้ำหนักหรือ BMI → null", () => {
    expect(heightFromBmi(null, 22)).toBeNull();
    expect(heightFromBmi(60, null)).toBeNull();
    expect(heightFromBmi(0, 22)).toBeNull();
  });
  it("BMI ที่ไม่สอดคล้องกับน้ำหนัก (ไม่ได้ส่วนสูงจำนวนเต็ม) → null ไม่เดา", () => {
    expect(heightFromBmi(60, 21.37)).toBeNull();
  });
});
