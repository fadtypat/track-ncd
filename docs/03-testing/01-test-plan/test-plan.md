# Test Plan

เอกสารสรุปภาพรวมกลยุทธ์การทดสอบทั้งหมดของ
[[20260822-01-ncd-visit-history-complication-risk-hosxp|ระบบแสดงประวัติการรักษาและวิเคราะห์ความเสี่ยงโรคแทรกซ้อนผู้ป่วย NCDs (เชื่อมต่อ HOSXP)]]
อ้างอิงรายการฟีเจอร์จาก [[feature-list]], flow การใช้งานจาก [[user-journey]] และเกณฑ์ยอมรับจาก
[[acceptance-criteria]]

## Scope

ครอบคลุมฟีเจอร์ทั้ง 8 ฟีเจอร์ใน [[feature-list#สรุปฟีเจอร์ทั้งหมด|feature-list.md]]:

1. กรอก/ค้นหา HN เพื่อระบุตัวผู้ป่วยและเชื่อมต่อข้อมูล HOSXP (FR-01, FR-02, FR-14, NFR-08)
2. ข้อมูลพื้นฐานผู้ป่วยประกอบการตรวจ (FR-10)
3. ประวัติการรักษาและผลแล็บ 3 visit ล่าสุด (FR-03, FR-04, FR-05, FR-06, NFR-03, NFR-08)
4. เกณฑ์ทางคลินิกสำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs (FR-07, NFR-04)
5. วิเคราะห์และแจ้งเตือนความเสี่ยงโรคแทรกซ้อนอัตโนมัติ (FR-08, FR-09, FR-15)
6. ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง (NFR-01, NFR-02, NFR-05)
7. เข้าสู่ระบบด้วย Provider ID กระทรวงสาธารณสุขหรือ HOSXP (FR-11, FR-12, FR-13, NFR-06, NFR-07, NFR-08)
8. เข้าสู่ระบบด้วย Email/Password (Self-Registration) และการอนุมัติบัญชีโดยผู้ดูแลระบบ (FR-16, FR-17,
   FR-18, FR-19, NFR-09) — *เพิ่มเมื่อ 2026-09-12* ช่องทางเข้าสู่ระบบเสริมที่ 3 (ไม่อยู่ภายใต้ FR-13)

รวมทั้ง 5 journey ใน [[user-journey]]: Journey 1 (ดูประวัติ+วิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย),
Journey 2 (ทบทวน/รับรองเกณฑ์ทางคลินิก), Journey 3 (เข้าสู่ระบบ — รวม branch "ไม่พบ Provider ID"
ที่แยกจาก "ยืนยันตัวตนไม่สำเร็จ"), Journey 4 (สมัครสมาชิก/เข้าสู่ระบบด้วย email/password — ช่องทาง
เสริม), Journey 5 (ผู้ดูแลระบบอนุมัติ/ปฏิเสธบัญชีที่สมัครผ่าน email/password)

### นอกขอบเขต (อ้างอิงจาก spec — [[20260822-01-ncd-visit-history-complication-risk-hosxp#ขอบเขต|ขอบเขต § นอกขอบเขต]])

- การเขียน/แก้ไขข้อมูลกลับเข้าไปในฐานข้อมูล HOSXP (ทดสอบเฉพาะว่า "ไม่มีการเขียน" ไม่ใช่ทดสอบ
  ฟีเจอร์เขียนข้อมูล)
- การวิเคราะห์ความเสี่ยงด้วย AI/predictive model หรือ machine learning
- รายงาน/แดชบอร์ดเชิงสถิติระดับกลุ่มประชากรผู้ป่วย (population-level)
- การรับค่า HN แบบอัตโนมัติจากโปรแกรม HOSXP (เช่น เปิดหน้าต่างใหม่พร้อม parameter, custom protocol
  หรือกลไกส่งค่า HN อัตโนมัติอื่นใดจาก HOSXP มายังระบบนี้) รวมถึงช่องทางอื่นที่ไม่ใช่การกรอก/ค้นหา
  ด้วยตนเอง (เช่น สแกนบัตร, นำเข้าไฟล์) — *อัปเดตเมื่อ 2026-09-12 ให้ตรงกับ FR-01 ที่อัปเดตเมื่อ
  2026-09-08*: กรอก/ค้นหา HN ด้วยตนเองผ่านช่องบนหน้าจอหลักเป็นวิธีเดียว**ที่อยู่ในขอบเขต** ไม่ใช่นอก
  ขอบเขต (ทดสอบเฉพาะว่าไม่มีกลไกรับค่า HN อัตโนมัติ/สแกนบัตร/นำเข้าไฟล์เกิดขึ้นจริง)
- **`docs/03-testing/02-test-result/` (ผลการรันทดสอบจริง) ไม่อยู่ในขอบเขตของเอกสารชุดนี้** เพราะ
  โปรเจกต์นี้ยังไม่มีซอร์สโค้ดให้ทดสอบจริง — เอกสารชุดนี้เตรียมไว้ล่วงหน้าสำหรับตอนที่มีระบบให้
  ทดสอบแล้วเท่านั้น

## ประเภทการทดสอบ

### Functional Testing (ต่อกลุ่ม FR)

| กลุ่ม FR | ประเภทการทดสอบ | อ้างอิง |
|---|---|---|
| FR-01, FR-02, FR-14 | Functional Testing — การรับ HN, เชื่อมต่อฐานข้อมูล และแจ้งเตือนเมื่อไม่พบผู้ป่วย | [[test-cases/connect-identify-patient-hosxp\|test-cases/connect-identify-patient-hosxp.md]] |
| FR-10 | Functional Testing — การแสดงข้อมูลพื้นฐานผู้ป่วย | [[test-cases/patient-basic-info\|test-cases/patient-basic-info.md]] |
| FR-03–FR-06 | Functional Testing — ประวัติ visit และผล lab | [[test-cases/visit-history-lab-trend\|test-cases/visit-history-lab-trend.md]] |
| FR-07 | Functional Testing — เกณฑ์ทางคลินิกและ workflow ทบทวน/รับรอง | [[test-cases/clinical-risk-criteria\|test-cases/clinical-risk-criteria.md]] |
| FR-08, FR-09, FR-15 | Functional Testing — วิเคราะห์และแจ้งเตือนความเสี่ยง รวมกรณีข้อมูลไม่เพียงพอ | [[test-cases/complication-risk-analysis\|test-cases/complication-risk-analysis.md]] |
| FR-11, FR-12, FR-13 | Functional Testing — login ทั้ง 2 วิธี รวมทุก branch ของ OAuth flow | [[test-cases/login-provider-id-hosxp\|test-cases/login-provider-id-hosxp.md]] |
| FR-16, FR-17, FR-18, FR-19 | Functional Testing — สมัครสมาชิก/เข้าสู่ระบบด้วย email/password (ช่องทางเสริมที่ 3) และการอนุมัติ/ปฏิเสธบัญชีโดยผู้ดูแลระบบ รวม edge case สมัครซ้ำด้วย email เดิม, login ก่อนได้รับอนุมัติ, login หลังถูกปฏิเสธ | [[test-cases/login-email-password-self-registration\|test-cases/login-email-password-self-registration.md]] |

### Non-Functional Testing (ต่อ NFR)

| รหัส NFR | ด้าน | ประเภทการทดสอบ |
|---|---|---|
| NFR-01 | Security | Security Testing — ตรวจสอบว่าทุก query กับ HOSXP เป็น read-only เท่านั้น (ตรวจสอบระดับ code review/query log เมื่อมีซอร์สโค้ดจริง) |
| NFR-02 | Security / Privacy | Security Testing (Access Control) — ทดสอบทั้งฝั่ง enforcement (สิทธิ์เข้าถึงข้อมูลผู้ป่วยตามบัญชีผู้ใช้ — OP-04) และฝั่ง provisioning (มอบ/ปรับปรุง/เพิกถอนสิทธิ์แบบ self-service — OP-12/OP-13/OP-14 รวม edge case เพิกถอนซ้ำและปรับปรุงรายการที่ไม่มีอยู่จริง) |
| NFR-03 | Performance | Performance Testing — วัดเวลาตอบสนองของหน้าจอประวัติ 3 visit ล่าสุด (เกณฑ์ตัวเลขที่ชัดเจนรอกำหนดพร้อม tech stack) |
| NFR-04 | Reliability / Data Accuracy | Reliability Testing — ตรวจสอบว่าเกณฑ์ที่ยังไม่ผ่านการรับรองไม่ถูกนำไปใช้วิเคราะห์จริง |
| NFR-05 | Auditability | Audit Log Testing — ตรวจสอบความครบถ้วนของ log การเข้าถึงข้อมูล (ทั้งสำเร็จและถูกปฏิเสธ) |
| NFR-06 | Security | Security Testing — ตรวจสอบช่องทางเข้ารหัสและนโยบายไม่บันทึก/แคช credential กับ Health ID |
| NFR-07 | Availability | Availability/Failover Testing — จำลองระบบ Provider ID ล่ม แล้วตรวจสอบว่า login ด้วย HOSXP ยังใช้งานได้ |
| NFR-08 | Availability / Reliability | Availability/Failover Testing — จำลองฐานข้อมูล HOSXP เชื่อมต่อไม่ได้ (server down/timeout/network error) ที่ 3 จุด: ดึงข้อมูลผู้ป่วย (ฟีเจอร์ 1), ดึงประวัติ/ผลแล็บ (ฟีเจอร์ 3), ตรวจสอบ credential login HOSXP (ฟีเจอร์ 7) แล้วตรวจสอบข้อความแจ้งเตือน |
| NFR-09 | Security | Security Testing (Password Policy + Brute-force Protection) — ทดสอบนโยบายรหัสผ่านขั้นต่ำที่ฝั่งเซิร์ฟเวอร์ และกลไกล็อกบัญชีชั่วคราวเมื่อ login ผิดครบจำนวนที่กำหนด ครอบคลุมทุกสถานการณ์ของ lockout counter (เพิ่มค่าเมื่อผิด, ปฏิเสธโดยไม่ตรวจ password ซ้ำขณะถูกล็อกอยู่, ไม่ reset อัตโนมัติเมื่อพ้นเวลาล็อก, reset เฉพาะเมื่อ login สำเร็จเท่านั้น) |

NFR-01–NFR-08 อยู่ในระดับความสำคัญ "สูง" ตาม [[backlog#ระดับความสำคัญ: สูง (MVP)|backlog § สูง (MVP)]]
ส่วน NFR-09 อยู่ในระดับความสำคัญ "กลาง" ตาม [[backlog#ระดับความสำคัญ: กลาง|backlog § กลาง]]
(*เพิ่มเมื่อ 2026-09-11* พร้อมฟีเจอร์ 8)

## Environment

**รอกำหนด tech stack ก่อน** — `docs/02-design/02-technical/technology-stack.md` ยังไม่มีเนื้อหา
(ยังไม่ตัดสินใจ) จึงยังไม่สามารถระบุ environment ที่แท้จริง (เช่น runtime, database version,
browser/device matrix, test automation framework) ได้ ณ ตอนนี้ เมื่อ technology-stack.md ถูกเติม
เนื้อหาแล้ว ให้กลับมาปรับปรุงหัวข้อนี้ให้ตรงกับ stack จริงก่อนเริ่มรันเทสจริง

สิ่งที่ทราบแน่นอนแล้วจาก spec/design และนำมาวางแผน environment ล่วงหน้าได้:

- ต้องมีฐานข้อมูล HOSXP (หรือ instance จำลอง/UAT) ที่มีข้อมูลผู้ป่วย NCDs ตัวอย่างครบทั้ง 6 กลุ่มโรค
  พร้อม visit ที่มีผล lab แนบและไม่มีผล lab แนบ อย่างน้อยเคสละ 1 ราย เพื่อทดสอบ FR-01–FR-06
- ต้องมี HN ที่ไม่ถูกต้อง/ไม่มีอยู่จริงในฐานข้อมูล HOSXP อย่างน้อย 1 ค่า เพื่อทดสอบ FR-14 และผู้ป่วย
  อย่างน้อย 1 รายที่มีผล lab ของ visit ล่าสุดขาดค่าที่จำเป็นต่อบางเกณฑ์วิเคราะห์ (เช่น ไม่มีค่า eGFR)
  เพื่อทดสอบ FR-15
- ต้องมีวิธีจำลองฐานข้อมูล HOSXP เชื่อมต่อไม่ได้ (server down/timeout/network error) เพื่อทดสอบ
  NFR-08 ทั้ง 3 จุด (ดึงข้อมูลผู้ป่วย, ดึงประวัติ/ผลแล็บ, ตรวจสอบ credential login HOSXP) — วิธีจำลอง
  เจาะจง (เช่น toggle firewall rule, mock connection error) รอกำหนดพร้อม tech stack
- ต้องมี endpoint ทดสอบ (UAT) ของ Health ID (`uat-moph.id.th`) และ Provider ID
  (`uat-provider.id.th`) ตามที่ระบุใน
  [[../02-design/01-prototypes/20260823-01-v1/prototype|prototype 20260823-01-v1]] เพื่อทดสอบ
  Journey 3 ทุก branch (สำเร็จ, ยืนยันตัวตนไม่สำเร็จ, ไม่พบ Provider ID, ระบบ Health ID ล่ม)
- ต้องมีบัญชีทดสอบอย่างน้อย: (ก) มี Provider ID ผูกอยู่, (ข) ยืนยันตัวตน Health ID ได้แต่ไม่มี
  Provider ID ผูก, (ค) บัญชี HOSXP ที่มีสิทธิ์เข้าถึงผู้ป่วยบางราย และ (ง) บัญชี HOSXP ที่ไม่มีสิทธิ์
  เข้าถึงผู้ป่วยบางราย (สำหรับทดสอบ NFR-02)
- ต้องมีข้อมูลทดสอบ PatientAccessGrant ครบทั้ง 2 สถานะสำหรับทดสอบฝั่ง provisioning ของ NFR-02
  (OP-12/OP-13/OP-14): อย่างน้อย 1 รายการสถานะ "มีผลใช้งาน" (ทดสอบมอบสิทธิ์ซ้ำ/ปรับปรุง/เพิกถอน) และ
  อย่างน้อย 1 รายการสถานะ "ถูกเพิกถอน" อยู่แล้วล่วงหน้า (ทดสอบปฏิเสธปรับปรุง/เพิกถอนซ้ำ)
- *เพิ่มเมื่อ 2026-09-12 (ฟีเจอร์ 8)*: ต้องมี Firebase Authentication project สำหรับทดสอบ (แยกจาก
  production) พร้อมบัญชีทดสอบอย่างน้อย: (ก) บัญชี email/password สถานะ "pending-approval" (เพิ่งสมัคร),
  (ข) บัญชีสถานะ "อนุมัติแล้ว" ที่ยังไม่ถูกล็อก, (ค) บัญชีสถานะ "อนุมัติแล้ว" ที่ถูกล็อกอยู่ ("เวลาที่ถูก
  ล็อกจนถึง" ยังไม่พ้นเวลา), (ง) บัญชีสถานะ "ถูกปฏิเสธ", และ (จ) บัญชี "ผู้ดูแลระบบ (admin)" อย่างน้อย
  1 บัญชีสำหรับทดสอบ OP-17/OP-18 (กลไก bootstrap ผู้ดูแลระบบคนแรกยังไม่กำหนดในระดับ requirement — ต้อง
  สร้างบัญชีทดสอบนี้ด้วยวิธีอื่นนอกเหนือจาก self-registration ปกติ)
- *เพิ่มเมื่อ 2026-09-12 (ฟีเจอร์ 8)*: ค่าตัวเลขเจาะจงของนโยบายรหัสผ่านขั้นต่ำและจำนวนครั้ง/ระยะเวลา
  ล็อกของ NFR-09 ยังไม่กำหนดในระดับ requirement นี้ (รอกำหนดพร้อมการออกแบบเชิงเทคนิคที่ละเอียดกว่านี้ —
  ดู [[../../../02-design/02-technical/api-spec#4. ประเด็นรอตัดสินใจ|api-spec.md § 4]]) เมื่อกำหนดแล้ว
  ให้กลับมาระบุค่าจริงในสภาพแวดล้อมทดสอบก่อนรันเทสจริงของ NFR-09

## Entry Criteria (เกณฑ์เริ่มทดสอบ)

- มีซอร์สโค้ด/ระบบที่ implement ตาม detailed-design ใน `docs/02-design/02-technical/detailed-design/`
  ครบตามฟีเจอร์ที่จะทดสอบในรอบนั้น
- มี environment ตามที่ระบุใน § Environment พร้อมใช้งาน (เมื่อ technology-stack.md ถูกกำหนดแล้ว)
- เกณฑ์ทางคลินิก (threshold) ใน FR-07 ผ่านการรับรองจากบุคลากรทางการแพทย์แล้วอย่างน้อย 1 ชุด
  (ตาม NFR-04) เพื่อใช้เป็น baseline ทดสอบ FR-08/FR-09
- Acceptance criteria ที่เกี่ยวข้องใน [[acceptance-criteria]] เขียนเสร็จและได้รับการยืนยันแล้วว่า
  ตรงกับ spec/feature-list/user-journey ปัจจุบัน

## Exit Criteria (เกณฑ์ผ่านการทดสอบ)

- Test case ทั้งหมดใน `test-cases/*.md` ที่ผูกกับ FR/NFR ระดับความสำคัญ "สูง" ต้องผ่าน (Pass) 100%
- Test case ที่ผูกกับ FR/NFR ระดับ "กลาง" (FR-10, FR-16, FR-17, FR-18, FR-19, NFR-09) ต้องผ่านอย่างน้อย
  90% หรือมีแผนแก้ไขที่ตกลงกับผู้มีส่วนได้ส่วนเสียแล้วสำหรับรายการที่เหลือ
- ไม่มี defect ระดับ Critical/High ที่เกี่ยวกับ NFR-01 (read-only), NFR-02 (สิทธิ์เข้าถึง), NFR-06
  (การป้องกัน credential) ค้างอยู่ เนื่องจากเป็นความเสี่ยงด้านความปลอดภัย/ความเป็นส่วนตัวของข้อมูล
  สุขภาพโดยตรง
- Audit log (NFR-05) ถูกตรวจสอบแล้วว่าบันทึกครบทั้งกรณีเข้าถึงสำเร็จและถูกปฏิเสธ

## บทบาทผู้ทดสอบ

ระบบนี้ไม่มีบทบาท Staff/Manager-Owner ตามที่ระบุไว้ในเทมเพลตทั่วไป — บทบาทผู้ใช้จริงตาม
[[20260822-01-ncd-visit-history-complication-risk-hosxp#ขอบเขต|spec § ขอบเขต]],
[[20260911-01-email-password-self-registration-login#ขอบเขต|spec 2 § ขอบเขต]] (*เพิ่มเมื่อ 2026-09-11*
บทบาท "ผู้ดูแลระบบ") และ [[user-journey]] มีดังนี้:

| บทบาทผู้ทดสอบ | สวมบทบาทแทนผู้ใช้ | ทดสอบ Journey/ฟีเจอร์ |
|---|---|---|
| แพทย์/พยาบาลคลินิก NCD (ผู้ใช้งานทั่วไป) | แพทย์/พยาบาลคลินิก NCD | Journey 1 (ดูประวัติ+วิเคราะห์ความเสี่ยง), Journey 3 (เข้าสู่ระบบ) — ฟีเจอร์ 1, 2, 3, 5, 6, 7 |
| แพทย์/พยาบาลคลินิก NCD (ผู้รับรองเกณฑ์ทางคลินิก) | แพทย์/พยาบาลคลินิก NCD ในบทบาทผู้รับรองเกณฑ์ | Journey 2 (ทบทวน/รับรองเกณฑ์) — ฟีเจอร์ 4 |
| ผู้ทดสอบด้าน Security/Privacy | (ไม่มีบทบาทในระบบ — ทดสอบเชิงเทคนิค) | NFR-01, NFR-02, NFR-05, NFR-06 (ฟีเจอร์ 6, 7) |
| แพทย์/พยาบาลคลินิก NCD (ผู้ที่ยังไม่มี Provider ID/HOSXP account) *เพิ่มเมื่อ 2026-09-12* | แพทย์/พยาบาลคลินิก NCD ที่สมัครสมาชิกผ่านช่องทางเสริม email/password | Journey 4 (สมัครสมาชิก/เข้าสู่ระบบด้วย email/password) — ฟีเจอร์ 8 (FR-16, FR-17, FR-18, NFR-09) |
| ผู้ดูแลระบบ (admin) *เพิ่มเมื่อ 2026-09-12 — บทบาทใหม่* | ผู้ดูแลระบบ (admin) | Journey 5 (อนุมัติ/ปฏิเสธบัญชีที่สมัครผ่าน email/password) — ฟีเจอร์ 8 (FR-19) |

## ตารางสรุปฟีเจอร์ ↔ ไฟล์ test case ↔ จำนวน AC ที่ครอบคลุม

| # | ฟีเจอร์ | ไฟล์ test case | รหัส FR/NFR | จำนวน AC ที่ครอบคลุม |
|---|---|---|---|---|
| 1 | กรอก/ค้นหา HN เพื่อระบุตัวผู้ป่วยและเชื่อมต่อข้อมูล HOSXP | [[test-cases/connect-identify-patient-hosxp]] | FR-01, FR-02, FR-14, NFR-08 | 7 |
| 2 | ข้อมูลพื้นฐานผู้ป่วยประกอบการตรวจ | [[test-cases/patient-basic-info]] | FR-10 | 1 |
| 3 | ประวัติการรักษาและผลแล็บ 3 visit ล่าสุด | [[test-cases/visit-history-lab-trend]] | FR-03, FR-04, FR-05, FR-06, NFR-03, NFR-08* | 7 (+ NFR-08 AC-2*) |
| 4 | เกณฑ์ทางคลินิกสำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs | [[test-cases/clinical-risk-criteria]] | FR-07, NFR-04 | 4 |
| 5 | วิเคราะห์และแจ้งเตือนความเสี่ยงโรคแทรกซ้อนอัตโนมัติ | [[test-cases/complication-risk-analysis]] | FR-08, FR-09, FR-15 | 5 |
| 6 | ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง | [[test-cases/access-control-audit-log]] | NFR-01, NFR-02, NFR-05 | 14 (NFR-02 ครอบคลุม AC-1–AC-2 ฝั่ง enforcement และ AC-3–AC-11 ฝั่ง provisioning OP-12/13/14) |
| 7 | เข้าสู่ระบบด้วย Provider ID กระทรวงสาธารณสุขหรือ HOSXP | [[test-cases/login-provider-id-hosxp]] | FR-11, FR-12, FR-13, NFR-06, NFR-07, NFR-08* | 8 (+ NFR-08 AC-3*) |
| 8 | เข้าสู่ระบบด้วย Email/Password (Self-Registration) และการอนุมัติบัญชีโดยผู้ดูแลระบบ | [[test-cases/login-email-password-self-registration]] | FR-16, FR-17, FR-18, FR-19, NFR-09 | 22 |

\* NFR-08 มี AC เต็มเขียนไว้ที่เดียวใน [[acceptance-criteria#1. กรอก/ค้นหา HN เพื่อระบุตัวผู้ป่วยและเชื่อมต่อข้อมูล HOSXP|ฟีเจอร์ 1]]
(AC-1 ถึง AC-3 ครอบคลุมฟีเจอร์ 1/3/7 ตามลำดับ) เพราะเป็นรหัสเดียวกันที่แสดงพฤติกรรมเดียวกันในหลาย
จุดเชื่อมต่อ HOSXP — ฟีเจอร์ 3 และฟีเจอร์ 7 อ้างอิงกลับไปยัง AC-2/AC-3 ตามลำดับแทนการเขียนซ้ำ ตัวเลข
"จำนวน AC ที่ครอบคลุม" ของฟีเจอร์ 1 (7 รายการ — FR-01: 2, FR-02: 1, FR-14: 1, NFR-08: 3) นับ NFR-08
ครบทั้ง 3 AC ไว้แล้ว จึงไม่นับซ้ำในแถวฟีเจอร์ 3/7 (นับเฉพาะ AC ที่เขียนไว้ในแต่ละฟีเจอร์เองเป็นตัวเลข
หลัก)

รวมทั้งหมด 68 AC (นับ NFR-08 ทั้ง 3 AC ครั้งเดียวที่ฟีเจอร์ 1; นับ NFR-02 ครบทั้ง 11 AC ที่ฟีเจอร์ 6
รวมฝั่ง provisioning OP-12/13/14 ที่เพิ่มเข้ามาเมื่อ 2026-08-28; นับฟีเจอร์ 8 ครบ 22 AC ที่เพิ่มเข้ามา
เมื่อ 2026-09-12 — FR-16: 3, FR-17: 4, FR-18: 2, FR-19: 7, NFR-09: 6; นับฟีเจอร์ 1 ครบ 7 AC หลัง
FR-01 เพิ่ม AC-2 เมื่อ 2026-09-12 ตาม *อัปเดตเมื่อ 2026-09-08* ของ FR-01 ในสเปกต้นทางที่เปลี่ยนจาก
"รับค่า HN จาก HOSXP" เป็นกรอก/ค้นหาด้วยตนเอง) ครอบคลุมครบทุกรหัส FR/NFR ใน [[backlog]] และทุก
heading ใน [[feature-list]]
