# Prototype 20260823-01-v1

Clickable HTML Prototype เวอร์ชันแรกของ [[../../../01-requirements/01-spec/20260822-01-ncd-visit-history-complication-risk-hosxp|ระบบแสดงประวัติการรักษาและวิเคราะห์ความเสี่ยงโรคแทรกซ้อนผู้ป่วย NCDs (เชื่อมต่อ HOSXP)]]
สร้างจาก [[../../feature-list|feature-list]], [[../../user-journey|user-journey]],
[[../../../01-requirements/backlog|backlog]] และ [[../../DESIGN|DESIGN.md]] ปัจจุบัน

เปิดดูที่ [index.html](index.html)

## Journey / ฟีเจอร์ ↔ ไฟล์

| ไฟล์ | Journey | ฟีเจอร์ ([[../../feature-list|feature-list]]) | รหัส FR/NFR |
|---|---|---|---|
| `login.html` | Journey 3 — เข้าสู่ระบบ | ฟีเจอร์ 7 | FR-11, FR-12, FR-13, NFR-06, NFR-07 |
| `patient-list.html` | Journey 1 (จุดเริ่มต้น) | ฟีเจอร์ 1 (บางส่วน) | FR-01, FR-10 |
| `patient-detail-risk.html` | Journey 1 — branch พบความเสี่ยง (node L) | ฟีเจอร์ 2, 3, 4, 5 | FR-02–FR-09, FR-10, NFR-01, NFR-03, NFR-05 |
| `patient-detail-normal.html` | Journey 1 — branch ไม่พบความเสี่ยง (node M) | ฟีเจอร์ 2, 3, 4, 5 | FR-02–FR-09, FR-10, NFR-01, NFR-03, NFR-05 |
| `access-denied.html` | Journey 1 — branch ไม่มีสิทธิ์ (node C) | ฟีเจอร์ 6 | NFR-02 |
| `criteria-review.html` | Journey 2 | ฟีเจอร์ 4 | FR-07, NFR-04 |
| `index.html` | — | — | รวมลิงก์ทุกหน้า |

## สถานะฟีเจอร์ที่ยังไม่มีหน้าจอเฉพาะ

- **ฟีเจอร์ 6 (ควบคุมสิทธิ์เข้าถึง + audit log, NFR-05)**: NFR-05 (บันทึก log) แสดงเป็น inline
  notice ท้ายหน้า `patient-detail-risk.html`/`patient-detail-normal.html` เท่านั้น ไม่มีหน้าจอ
  แยกสำหรับดู log ย้อนหลัง เพราะไม่มี FR ใดใน feature-list ระบุให้ต้องมี UI สำหรับดู log
  ย้อนหลังโดยเฉพาะ — ถ้ามีความต้องการ UI ดู audit log ในอนาคต ให้เพิ่มเป็น FR ใหม่ผ่าน
  `/capture-requirement` ก่อน แล้วจึงกลับมาสร้างหน้าจอใน `build-prototype` รอบถัดไป

## กติกาการออกแบบที่ยึดตาม DESIGN.md

- สี/ตัวอักษร/ระยะห่าง/component ทั้งหมดอ้างอิง CSS custom properties ใน `style.css` ที่ map
  ตรงกับ token ใน [[../../DESIGN#2. Design Tokens|DESIGN.md §2]] ไม่มีการกำหนดสี/สไตล์ใหม่นอกเหนือ
  จากที่ประกาศไว้ใน `:root`
- สีความเสี่ยง (แดง/ส้ม/เหลือง/เขียว) ทุกจุดมีข้อความ/ตัวเลข/ลูกศรกำกับควบคู่เสมอ ไม่ใช้สีสื่อ
  ความหมายเพียงอย่างเดียว ตาม [[../../DESIGN#4.4 Accessibility|DESIGN.md §4.4]]
- UI สะกด "HosXP" (ไม่ใช่ "HOSXP" ตัวใหญ่ทั้งหมด) ตามกติกาใน [[../../DESIGN#4.3 ความสอดคล้อง (Consistency)|DESIGN.md §4.3]]
- ทุกหน้ามี proto-bar (แถบนำทางสีเข้มด้านบน) กำกับรหัส FR/NFR ที่หน้านั้นครอบคลุม — เป็นส่วนของ
  prototype tooling เท่านั้น ไม่ใช่ UI จริง
- ข้อมูลผู้ป่วยตัวอย่างทั้งหมด (สมชาย ใจดี, วิภาวดี รักษ์ดี) เป็นข้อมูลสมมติเพื่อสาธิตเท่านั้น

## การจำลอง conditional branch ด้วย JS (ไม่โหลดหน้าใหม่)

- `login.html`: ปุ่ม "จำลอง: ระบบ Provider ID ล่ม" และ "จำลอง: ยืนยันตัวตนไม่สำเร็จ" สลับ
  status banner ในหน้าเดียว เพื่อครอบคลุมทุก branch ของ flowchart Journey 3 (node D, E, G, H)
  โดยไม่ต้องสร้างหน้าจอแยกต่อ branch
- `criteria-review.html`: ปุ่ม "รับรอง" / "ไม่ผ่าน — ส่งกลับแก้ไข" / "ส่งกลับให้ทบทวนอีกครั้ง"
  จำลอง loop C → D → B ของ Journey 2 ในหน้าเดียว
- `patient-detail-risk.html` / `patient-detail-normal.html`: visit tabs สลับเนื้อหา 3 visit
  โดยไม่โหลดหน้าใหม่ (FR-06)

## หมายเหตุกระบวนการสร้างเวอร์ชันนี้

subagent `prototype-writer` เสนอแผน scope 7 หน้าจอ + style.css + prototype.md ตามที่ระบุไว้
ข้างต้นก่อน และผู้ใช้ยืนยันแผนนี้แล้วผ่าน `AskUserQuestion` ในเทรดหลัก อย่างไรก็ตาม subagent
ปฏิเสธที่จะเขียนไฟล์ต่อแม้ได้รับคำยืนยันแบบ relay จาก coordinator (แม้จะเป็น verbatim tool
output ก็ตาม) เนื่องจากไม่มีเครื่องมือ `AskUserQuestion` ในชุดเครื่องมือของตัวเองในการรันครั้งนี้
(ขัดกับ agent registry ที่ระบุว่ามี) จึงไม่มีช่องทางยืนยันกับผู้ใช้โดยตรงที่ตัวเองตรวจสอบได้ —
ผู้ใช้จึงอนุมัติให้ coordinator เขียนไฟล์ตามแผนที่ subagent เสนอไว้เองในเทรดหลักแทน (แผน scope,
รายชื่อไฟล์, และการ mapping FR/NFR ทั้งหมดยังคงเป็นไปตามที่ subagent วิเคราะห์และเสนอไว้ทุก
ประการ ไม่มีการเปลี่ยนแปลง)
