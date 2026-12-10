const SHORT_NAMES: [RegExp, string][] = [
  [/เบาหวาน/, "DM"],
  [/ความดัน/, "HT"],
  [/ไตวาย|ไต/, "CKD"],
  [/หลอดเลือดสมอง/, "Stroke"],
  [/ถุงลม/, "COPD"],
  [/หัวใจ/, "CVD"],
];

/** ชื่อย่อของคลินิก/โรคเรื้อรัง เช่น "01-โรคเบาหวาน" → "DM" (ถ้าไม่รู้จักใช้ชื่อเดิมตัดเลขนำหน้า) */
export function clinicShortName(name: string): string {
  const hit = SHORT_NAMES.find(([re]) => re.test(name));
  return hit ? hit[1] : name.replace(/^\d+-/, "").replace(/^โรค/, "");
}
