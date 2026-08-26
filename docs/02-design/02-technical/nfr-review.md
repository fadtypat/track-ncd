# ตรวจสอบ NFR เทียบกับเอกสารเชิงเทคนิค (NFR Review)

เอกสารนี้ตรวจสอบว่า NFR ทุกตัวใน [[../../01-requirements/backlog|backlog.md]] (แหล่งความจริงเดียว)
ถูกออกแบบมารองรับจริงหรือไม่ในเอกสารเชิงเทคนิค 4 ชั้น: [[architecture|architecture.md]],
[[api-spec|api-spec.md]], [[db-spec|db-spec.md]] และไฟล์ทั้ง 7 ไฟล์ใน
[[detailed-design/connect-identify-patient-hosxp|detailed-design/]] **เป็นงานตรวจสอบและรายงานเท่านั้น
— ไม่มีการแก้ไขเอกสารเชิงเทคนิคใดๆ ในงานนี้**

ตรวจสอบล่าสุด: 2026-08-26 (ครอบคลุม NFR-01–NFR-08 ทั้ง 8 ข้อ รวม NFR-08 ที่เพิ่งถูกเพิ่มเข้า backlog
ในวันเดียวกันนี้) เทียบกับเอกสารเชิงเทคนิคทั้งหมดที่เพิ่งสร้าง/อัปเดตเสร็จใหม่ในวันเดียวกัน

## สรุปสถานะ

| รหัส NFR | คำอธิบายสั้น | สถานะ | เอกสาร/ส่วนที่พบ | สิ่งที่ยังขาด | แนะนำให้รันต่อ |
|---|---|---|---|---|---|
| NFR-01 | Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]], [[architecture#Component Diagram\|§ Component Diagram]] (หลักการ "มีเพียง HOSXP Access Orchestrator และ Authentication เท่านั้นที่เชื่อมตรง"); [[api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP\|api-spec.md § OP-03]], [[api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN\|§ OP-05]], [[api-spec#OP-06 ดึงประวัติ visit และผล lab 3 รายการล่าสุด\|§ OP-06]]; [[db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล\|db-spec.md § Business Rules]] (ห้าม operation ใดเขียน/แก้ไข/ลบ entity กลุ่ม B); [[detailed-design/connect-identify-patient-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/connect-identify-patient-hosxp.md § Edge Case]], [[detailed-design/access-control-audit-log#4. Edge Case และวิธีจัดการ\|detailed-design/access-control-audit-log.md § Edge Case]], [[detailed-design/login-provider-id-hosxp\|detailed-design/login-provider-id-hosxp.md OP-03]] | ไม่มี | — |
| NFR-02 | Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วย | **รองรับบางส่วน** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]] (component รับผิดชอบ = Authentication & Authorization); [[api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-04]] (ตรวจสอบสิทธิ์ก่อนทุก request); [[db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)\|db-spec.md § PatientAccessGrant]]; [[detailed-design/connect-identify-patient-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/connect-identify-patient-hosxp.md § Edge Case]], [[detailed-design/access-control-audit-log\|detailed-design/access-control-audit-log.md]] | ฝั่ง "ตรวจสอบ/ปฏิเสธสิทธิ์" (OP-04) ออกแบบครบและมี edge case รองรับดี แต่ฝั่ง "กำหนดสิทธิ์" ยังขาดหายทั้งหมด — **ไม่มี operation ใดใน `api-spec.md` ที่สร้าง/ปรับปรุง/เพิกถอน `PatientAccessGrant`** (ไม่มี "มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย" หรือเทียบเท่า) แม้ `db-spec.md` จะนิยาม entity และ attribute "สถานะสิทธิ์" (มีผลใช้งาน/ถูกเพิกถอน) ไว้ชัดเจนแล้วก็ตาม ทำให้ไม่มีทางกำหนดจริงว่าใครมีสิทธิ์เข้าถึงผู้ป่วยรายใดได้ในระดับ operation contract — ช่องว่างนี้ถูกตรวจพบและบันทึกไว้แล้วเองใน [[detailed-design/access-control-audit-log#3. State Diagram — PatientAccessGrant.สถานะสิทธิ์\|detailed-design/access-control-audit-log.md § หมายเหตุช่องว่างที่พบระหว่างออกแบบ]] | **`sync-api-db`** — เพิ่ม operation จัดการ `PatientAccessGrant` ให้ครบวงจร (สร้าง/ปรับปรุง/เพิกถอนสิทธิ์) |
| NFR-03 | Performance: แสดงผลรวดเร็วเพียงพอต่อ workflow ตรวจผู้ป่วย | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]] (จำกัดปริมาณข้อมูลที่ดึงเฉพาะ 3 visit ล่าสุดที่มีผล lab); [[api-spec#OP-06 ดึงประวัติ visit และผล lab 3 รายการล่าสุด\|api-spec.md § OP-06]]; [[detailed-design/visit-history-lab-trend#4. Edge Case และวิธีจัดการ\|detailed-design/visit-history-lab-trend.md § Edge Case]] (แถว NFR-03 ระบุชัดว่าดึงเฉพาะ LabResult ของ 3 visit ที่ถูกเลือกเท่านั้น) | ไม่มีตัวเลข SLA เจาะจง (เช่น เวลาตอบสนองสูงสุดกี่วินาที) แต่เป็นเรื่องที่ต้องรอ [[technology-stack]] ตามที่ [[architecture#ประเด็นรอตัดสินใจ\|architecture.md § ประเด็นรอตัดสินใจ]] ระบุไว้แล้วอย่างมีเหตุผล — ไม่ถือเป็นช่องว่างของการออกแบบระดับ logical ปัจจุบัน | — (รอ `technology-stack.md` ตามที่ระบุไว้แล้ว ไม่ใช่ช่องว่างที่ต้อง sync เพิ่มตอนนี้) |
| NFR-04 | Reliability/Data Accuracy: เกณฑ์คลินิกต้องผ่านการรับรองจากบุคลากรทางการแพทย์ | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]]; [[api-spec#OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit\|api-spec.md § OP-07]], [[api-spec#OP-08 ดึงรายการเกณฑ์ทางคลินิกเพื่อทบทวน\|§ OP-08]], [[api-spec#OP-10 รับรองเกณฑ์ทางคลินิก\|§ OP-10]]; [[db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล\|db-spec.md § Business Rules]] (สถานะเกณฑ์เริ่มต้นต้องเป็น "รอรับรอง" เสมอ); [[detailed-design/clinical-risk-criteria#3. State Diagram — ClinicalCriteria.สถานะการรับรอง\|detailed-design/clinical-risk-criteria.md § State Diagram]], [[detailed-design/complication-risk-analysis#4. Edge Case และวิธีจัดการ\|detailed-design/complication-risk-analysis.md § Edge Case]] (ยืนยันว่า OP-07 กรองเฉพาะเกณฑ์สถานะ "รับรองแล้ว") | ไม่มี | — |
| NFR-05 | Auditability: บันทึก log การเข้าถึงข้อมูลผู้ป่วย | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]]; [[api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-11]]; [[db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|db-spec.md § AuditLogEntry]] (append-only, ไม่มี operation ใดแก้ไข/ลบ); [[detailed-design/access-control-audit-log#4. Edge Case และวิธีจัดการ\|detailed-design/access-control-audit-log.md § Edge Case]], [[detailed-design/connect-identify-patient-hosxp#1. Sequence Diagram\|detailed-design/connect-identify-patient-hosxp.md § Sequence Diagram]] (เรียก OP-11 ทั้งกรณีสำเร็จและถูกปฏิเสธ) | ไม่มี | — |
| NFR-06 | Security: ช่องทางยืนยันตัวตนกับระบบภายนอกของกระทรวงสาธารณสุขต้องปลอดภัย | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]]; [[api-spec#OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID\|api-spec.md § OP-01]] (ต้องส่งผ่านช่องทางเข้ารหัสเสมอ, ห้ามเก็บ/แคช credential); [[detailed-design/login-provider-id-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/login-provider-id-hosxp.md § Edge Case]] (แถว "ห้ามเก็บ/แคช credential ของผู้ใช้") | ไม่มี | — |
| NFR-07 | Availability: login ด้วย HOSXP ยังใช้งานได้แม้ระบบ Provider ID ล่ม | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]] (2 เส้นทางเป็นอิสระจากกันโดยสมบูรณ์); [[api-spec#OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID\|api-spec.md § OP-01 กรณี error]]; [[detailed-design/login-provider-id-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/login-provider-id-hosxp.md § Edge Case]] (แถว "บริการ Health ID ไม่พร้อมใช้งาน" → แนะนำ OP-03 ทันที) | ไม่มี | — |
| NFR-08 | Availability/Reliability: แจ้งเตือนเมื่อฐานข้อมูล HOSXP เชื่อมต่อไม่ได้/down | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]] (ครอบคลุมทั้งจุดดึงข้อมูลผู้ป่วย/ประวัติ/ผล lab และจุดตรวจสอบ credential login); [[api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP\|api-spec.md § OP-03 กรณี error]], [[api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN\|§ OP-05 กรณี error]], [[api-spec#OP-06 ดึงประวัติ visit และผล lab 3 รายการล่าสุด\|§ OP-06 กรณี error]]; [[detailed-design/connect-identify-patient-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/connect-identify-patient-hosxp.md § Edge Case]], [[detailed-design/visit-history-lab-trend#4. Edge Case และวิธีจัดการ\|detailed-design/visit-history-lab-trend.md § Edge Case]], [[detailed-design/login-provider-id-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/login-provider-id-hosxp.md § Edge Case]] (ครบทั้ง 3 จุดที่ backlog ระบุ) | `db-spec.md` ไม่ได้อ้างอิงรหัส NFR-08 โดยตรง — ตรวจสอบแล้วว่าสมเหตุสมผล เพราะ NFR-08 เป็น NFR เชิงพฤติกรรม/การตรวจจับสถานะการเชื่อมต่อ ไม่ใช่ constraint ของโมเดลข้อมูล (ไม่มี entity ใดต้อง persist สถานะการเชื่อมต่อ) จึงไม่ถือเป็นช่องว่าง | — |

## รายละเอียดช่องว่างที่พบ (Gap ที่ต้องติดตาม)

### NFR-02 — ไม่มี operation กำหนด/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย

- **อาการ**: [[db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § PatientAccessGrant]]
  นิยาม entity และ attribute "สถานะสิทธิ์" (มีผลใช้งาน/ถูกเพิกถอน) ไว้ครบ และ
  [[api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-04]] มี operation สำหรับ
  **อ่าน**ค่านี้เพื่อตรวจสอบสิทธิ์ก่อนทุก request แต่ไล่ทั้ง 11 operation ใน [[api-spec|api-spec.md]]
  แล้วไม่พบ operation ใดที่**สร้าง/ปรับปรุง/เพิกถอน** PatientAccessGrant เลย
- **ผลกระทบต่อเจตนารมณ์ของ NFR-02**: NFR-02 ต้องการ "จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วย" ซึ่งมี 2 ฝั่ง
  คือ (ก) การตรวจสอบ/บังคับใช้สิทธิ์ (enforcement) และ (ข) การกำหนดว่าใครมีสิทธิ์อะไร (provisioning)
  — ปัจจุบันออกแบบรองรับเฉพาะฝั่ง (ก) เท่านั้น ฝั่ง (ข) ยังไม่มีเอกสารเชิงเทคนิคใดรองรับเลย
- **จุดที่ตรวจพบ/บันทึกไว้ก่อนหน้าแล้ว**:
  [[detailed-design/access-control-audit-log#3. State Diagram — PatientAccessGrant.สถานะสิทธิ์|detailed-design/access-control-audit-log.md § 3]]
  (หมายเหตุช่องว่างที่พบระหว่างออกแบบ) — ยืนยันตรงกับผลตรวจสอบรอบนี้
- **คำแนะนำ**: รัน **`sync-api-db`** เพื่อพิจารณาเพิ่ม operation จัดการ PatientAccessGrant (เช่น
  "มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย" / "เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย") ให้ [[api-spec|api-spec.md]]
  ครบวงจรทั้ง enforcement และ provisioning — **ไม่ใช่การเพิ่ม FR/NFR ใหม่** (สเปกต้นทางไม่ได้ระบุกลไก
  การมอบสิทธิ์เป็น requirement แยกต่างหาก NFR-02 เพียงต้องการให้ "จำกัดสิทธิ์" ได้จริงเท่านั้น) แต่เป็น
  ช่องว่างระดับ operation contract ที่ควรเติมให้ครบก่อนจะถือว่า NFR-02 ได้รับการออกแบบรองรับสมบูรณ์

## เอกสารอ้างอิง

- [[../../01-requirements/backlog]] — แหล่งความจริงของรหัส NFR ทั้งหมด (NFR-01–NFR-08)
- [[architecture]], [[api-spec]], [[db-spec]] — เอกสารเชิงเทคนิคระดับ logical ที่ตรวจสอบในรอบนี้
- [[detailed-design/connect-identify-patient-hosxp]], [[detailed-design/patient-basic-info]],
  [[detailed-design/visit-history-lab-trend]], [[detailed-design/clinical-risk-criteria]],
  [[detailed-design/complication-risk-analysis]], [[detailed-design/access-control-audit-log]],
  [[detailed-design/login-provider-id-hosxp]] — ไฟล์ detailed-design ทั้ง 7 ไฟล์ที่ตรวจสอบในรอบนี้
- [[../../03-testing/01-test-plan/acceptance-criteria]] — ใช้ประกอบการตรวจสอบว่า edge case ที่แต่ละ
  NFR กังวลถูกระบุไว้ใน detailed-design จริงหรือไม่
