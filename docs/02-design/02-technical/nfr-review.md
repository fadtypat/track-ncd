# ตรวจสอบ NFR เทียบกับเอกสารเชิงเทคนิค (NFR Review)

เอกสารนี้ตรวจสอบว่า NFR ทุกตัวใน [[../../01-requirements/backlog|backlog.md]] (แหล่งความจริงเดียว)
ถูกออกแบบมารองรับจริงหรือไม่ในเอกสารเชิงเทคนิค 4 ชั้น: [[architecture|architecture.md]],
[[api-spec|api-spec.md]], [[db-spec|db-spec.md]] และไฟล์ทั้ง 7 ไฟล์ใน
[[detailed-design/connect-identify-patient-hosxp|detailed-design/]] **เป็นงานตรวจสอบและรายงานเท่านั้น
— ไม่มีการแก้ไขเอกสารเชิงเทคนิคใดๆ ในงานนี้**

ตรวจสอบล่าสุด: 2026-09-08 (ครอบคลุม NFR-01–NFR-08 ทั้ง 8 ข้อ) เทียบกับเอกสารเชิงเทคนิคทั้งหมด หลังจาก
[[architecture]]/[[api-spec]]/[[db-spec]]/`detailed-design/` ถูก sync ให้อ้างอิงชื่อ [[technology-stack]]
จริง และปรับตาม FR-01 เวอร์ชันใหม่ (ผู้ใช้กรอก/ค้นหา HN เอง) — **พบช่องว่างใหม่ 1 รายการที่ NFR-02**
(ดูหัวข้อ "รายละเอียดช่องว่างที่พบ" ด้านล่าง) NFR ข้ออื่นยังคง **รองรับแล้ว** ทั้งหมด — ดูรายละเอียดรอบ
ตรวจล่าสุดที่หัวข้อ "ตรวจซ้ำรอบล่าสุด (2026-09-08...)" ด้านล่าง ก่อนหน้านั้น รอบก่อนหน้าตรวจซ้ำหลังจาก
[[api-spec|api-spec.md]] เพิ่ม OP-12/OP-13/OP-14 และ
[[detailed-design/access-control-audit-log|detailed-design/access-control-audit-log.md]] ถูกอัปเดตให้
ครอบคลุม OP-12/13/14 เมื่อ 2026-08-26 เพื่อปิดช่องว่าง NFR-02 เดิม (คนละช่องว่างกับที่พบใหม่รอบนี้)

**ตรวจซ้ำรอบล่าสุด (2026-08-27, เรียกจาก `/audit-pipeline` → `sync-technical-spec` ชั้นที่ 4)**:
อ่านซ้ำทั้ง [[../../01-requirements/backlog|backlog.md]] (NFR-01–NFR-08), [[architecture]],
[[api-spec]], [[db-spec]] และไฟล์ทั้ง 7 ไฟล์ใน `detailed-design/` ทีละไฟล์แบบเป็นอิสระจากผลตรวจครั้งก่อน
(ไม่ได้เชื่อผลเดิมเฉยๆ) — ยืนยันว่าทุกแถวในตารางสรุปด้านล่างยังตรงกับเนื้อหาจริงของเอกสารทั้งหมด ณ ขณะนี้
ไม่พบการเปลี่ยนแปลงที่กระทบผลตรวจสอบ (ชั้นที่ 3 `detailed-design/` ไม่มีการแก้ไขใดๆ ตามที่ผู้เรียกแจ้งไว้
ก่อนเริ่มงานนี้ และตรวจสอบยืนยันแล้วว่าเป็นจริง) สถานะ NFR ทั้ง 8 ข้อยังคง **รองรับแล้ว** ทั้งหมดเช่นเดิม

**ตรวจซ้ำรอบล่าสุด (2026-08-28, เรียกจาก `/audit-pipeline` → `sync-technical-spec` ชั้นที่ 4 อีกครั้ง)**:
อ่านซ้ำทั้ง [[../../01-requirements/backlog|backlog.md]] (NFR-01–NFR-08), [[architecture]],
[[api-spec]] (ทั้งไฟล์ รวมส่วน OP-12–OP-14 และ § 5 สมมติฐานสำคัญ), [[db-spec]] และไฟล์ทั้ง 7 ไฟล์ใน
`detailed-design/` ทีละไฟล์แบบเป็นอิสระจากผลตรวจครั้งก่อนอีกครั้ง — ผู้เรียกยืนยันไว้ก่อนเริ่มงานนี้ว่า
เอกสารเชิงเทคนิคทั้ง 4 ชั้นไม่มีการเปลี่ยนแปลงเนื้อหาการออกแบบใดๆ ในรอบนี้ มีเพียงถ้อยคำยืนยันนโยบาย
self-service ของ OP-12/13/14 ที่ผู้ใช้ยืนยันแล้วผ่าน `AskUserQuestion` จริงในเทรดหลักเมื่อ 2026-08-28
(บันทึกไว้ใน [[api-spec#5. สมมติฐานสำคัญที่เลือกระหว่างออกแบบ (โปรดตรวจสอบ)|api-spec.md § 5]] และ
[[db-spec#7. ประเด็นรอตัดสินใจ|db-spec.md § ประเด็นรอตัดสินใจ]]) — ตรวจสอบอย่างเป็นอิสระแล้วยืนยันว่าเป็น
จริงตามที่แจ้ง (เนื้อหา operation/entity/edge case ทุกจุดที่เคยตรวจในรอบ 2026-08-27 ไม่เปลี่ยนแปลง
เปลี่ยนเฉพาะสถานะของ "สมมติฐานที่รอตรวจสอบ" ให้กลายเป็น "ยืนยันแล้ว" เท่านั้น ซึ่งไม่กระทบผลตรวจสอบ NFR
ใดๆ เพราะ NFR-02 ถูกประเมินว่า **รองรับแล้ว** อยู่ก่อนแล้วโดยไม่ได้ขึ้นกับว่าสมมติฐานนี้จะได้รับการยืนยัน
หรือไม่) สถานะ NFR ทั้ง 8 ข้อยังคง **รองรับแล้ว** ทั้งหมดเช่นเดิม ไม่พบช่องว่างใหม่

**ตรวจซ้ำรอบล่าสุด (2026-09-03, ตรวจสอบตามคำขอโดยตรงจากผู้เรียก ไม่ใช่ผ่าน `/audit-pipeline`)**:
ผู้เรียกยืนยันก่อนเริ่มงานนี้ว่า [[architecture]], [[api-spec]], [[db-spec]] และไฟล์ทั้ง 7 ไฟล์ใน
`detailed-design/` เพิ่งตรวจสอบและยืนยันว่า up to date ต่อกันครบทุกชั้นแล้วในรอบนี้ (ไม่มีการแก้ไข) —
อ่านซ้ำทั้ง [[../../01-requirements/backlog|backlog.md]] (NFR-01–NFR-08) กับเอกสาร spec ต้นทาง
[[../../01-requirements/01-spec/20260822-01-ncd-visit-history-complication-risk-hosxp]] เพื่อยืนยันรายการ
NFR ที่ต้องตรวจครบ 8 ข้อ จากนั้นอ่าน [[architecture]] ([[architecture#NFR Mapping|§ NFR Mapping]]),
[[api-spec]] (ทั้งไฟล์ 491 บรรทัด รวม OP-01–OP-14 และ § 4/§ 5), [[db-spec]] (ทั้งไฟล์ รวม § 6 Business
Rules และ § 7 ประเด็นรอตัดสินใจ) และไฟล์ทั้ง 7 ไฟล์ใน `detailed-design/`
([[detailed-design/connect-identify-patient-hosxp]], [[detailed-design/patient-basic-info]],
[[detailed-design/visit-history-lab-trend]], [[detailed-design/clinical-risk-criteria]],
[[detailed-design/complication-risk-analysis]], [[detailed-design/access-control-audit-log]],
[[detailed-design/login-provider-id-hosxp]]) แบบเป็นอิสระจากผลตรวจครั้งก่อนอีกครั้ง (ไม่เชื่อผลเดิมเฉยๆ)
— ยืนยันว่าเนื้อหาทุกจุดที่ตารางสรุปด้านล่างอ้างอิงยังตรงกับไฟล์จริง ณ ขณะนี้ทุกประการ ไม่พบการเปลี่ยนแปลง
ที่กระทบผลตรวจสอบ สถานะ NFR ทั้ง 8 ข้อ (NFR-01–NFR-08) ยังคง **รองรับแล้ว** ทั้งหมดเช่นเดิม ไม่พบช่องว่าง
ใหม่ระดับเอกสารเชิงเทคนิค — ไม่มีข้อเสนอแนะให้รัน `sync-architecture`/`sync-api-db`/`sync-detailed-design`
เพิ่มเติมในรอบนี้

**ตรวจซ้ำรอบล่าสุด (2026-09-08, ขั้นตอนสุดท้ายของ `/sync-technical-spec` หลังจาก [[architecture]] →
[[api-spec]]/[[db-spec]] → `detailed-design/` ถูก sync ให้อ้างอิงชื่อ technology stack จริงจาก
[[technology-stack]] (ตัดสินใจครบทุกแกนเมื่อ 2026-09-07) และปรับตาม FR-01 เวอร์ชันใหม่ — เปลี่ยนจาก
"รับค่า HN จาก HOSXP อัตโนมัติ" เป็น "ผู้ใช้กรอก/ค้นหา HN เอง" แก้ไขที่ต้นทางเมื่อ 2026-09-08)**:
อ่านซ้ำ [[../../01-requirements/backlog|backlog.md]] (NFR-01–NFR-08) และไล่ตรวจ [[architecture]]
([[architecture#NFR Mapping|§ NFR Mapping]],
[[architecture#สรุป Technology Stack ที่เลือกแล้ว (อ้างอิง technology-stack)|§ สรุป Technology Stack ที่เลือกแล้ว]]),
[[api-spec]] (ทั้งไฟล์ 523 บรรทัด รวม § 4/§ 5), [[db-spec]] (ทั้งไฟล์ รวม § 6/§ 7) และไฟล์ทั้ง 7 ไฟล์ใน
`detailed-design/` แบบเป็นอิสระจากผลตรวจครั้งก่อนอีกครั้ง (ไม่เชื่อผลเดิมเฉยๆ) โดยเน้น 2 ประเด็นที่ผู้เรียก
ระบุเจาะจงเป็นพิเศษ:

1. **NFR-08 (timeout/retry)** — ยืนยันว่าค่า **timeout 5 วินาที, retry 2 ครั้ง ผ่าน driver `mysql2`**
   ถูกใส่ไว้สอดคล้องกันครบทุกจุดที่เชื่อมต่อ HOSXP จริงแล้ว:
   [[architecture#สรุป Technology Stack ที่เลือกแล้ว (อ้างอิง technology-stack)|architecture.md § สรุป Technology Stack ที่เลือกแล้ว]],
   [[architecture#NFR Mapping|§ NFR Mapping]],
   [[api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP|api-spec.md § OP-03]],
   [[api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|§ OP-05]],
   [[api-spec#OP-06 ดึงประวัติ visit และผล lab 3 รายการล่าสุด|§ OP-06]],
   [[detailed-design/connect-identify-patient-hosxp]], [[detailed-design/visit-history-lab-trend]],
   [[detailed-design/login-provider-id-hosxp]], [[detailed-design/patient-basic-info]] — ยังคง
   **รองรับแล้ว** เหมือนเดิม เพียงแต่ตอนนี้มีตัวเลขจริงกำกับทุกจุดแล้ว แทนที่จะเป็นเพียงหลักการที่รอ
   [[technology-stack]] ตัดสินใจเหมือนรอบตรวจก่อนหน้า
2. **NFR-02 (สิทธิ์เข้าถึงข้อมูลผู้ป่วย หลัง FR-01 เปลี่ยน)** — ตรวจสอบเจาะจงว่าการเปลี่ยน FR-01 (ผู้ใช้
   กรอก/ค้นหา HN เองแทนการรับค่าจาก HOSXP อัตโนมัติ) ทำให้ enforcement อ่อนลงหรือเปิดช่องโหว่ใหม่หรือไม่
   — พบว่า**กลไก enforcement หลักไม่ได้อ่อนลง**: [[api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]]
   ยังคงถูกเรียกและต้องผ่านก่อน [[api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|OP-05]] เสมอไม่ว่า HN จะมาจากช่องทาง
   ใด (ดู [[detailed-design/connect-identify-patient-hosxp#1. Sequence Diagram|detailed-design/connect-identify-patient-hosxp.md § Sequence Diagram]]
   — OP-04 ตรวจสอบทุกครั้งก่อนเห็นข้อมูลแม้แต่บางส่วน ปฏิเสธทันทีถ้าไม่มีสิทธิ์) **แต่พบช่องโหว่ใหม่ที่ยังไม่
   ถูกออกแบบรองรับ**: การให้ผู้ใช้กรอก/ค้นหา HN เป็นข้อความอิสระบนหน้าจอหลักโดยตรง (แทนที่จะได้ค่าคงที่จาก
   context ของ HOSXP ที่ผูกกับ workflow การตรวจจริงของผู้ป่วยรายนั้น) เปิดช่องให้ผู้ใช้ลองกรอก/สุ่ม HN ของ
   ผู้ป่วยรายอื่นที่ตนไม่มีสิทธิ์ได้ซ้ำๆ ในอัตราไม่จำกัด (enumeration/probing) — Grep ทั้ง `architecture.md`,
   `api-spec.md`, `db-spec.md` และ `detailed-design/` ทั้ง 7 ไฟล์แล้ว **ไม่พบการออกแบบ
   rate-limiting/จำกัดจำนวนครั้งที่ถูกปฏิเสธติดต่อกัน/การตรวจจับพฤติกรรมผิดปกติ (anomaly detection)**
   ใดๆ รองรับกรณีนี้เลย — มีเพียงการบันทึก [[api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|OP-11]]
   เป็น audit log ทุกครั้งที่ถูกปฏิเสธ ซึ่งเป็นมาตรการเชิงตรวจสอบย้อนหลัง**หลังเกิดเหตุแล้วเท่านั้น** ไม่ใช่
   มาตรการป้องกัน/ยับยั้งแบบ real-time จึงปรับสถานะ NFR-02 จาก **รองรับแล้ว** (ผลตรวจรอบ 2026-09-03) เป็น
   **รองรับบางส่วน** ในรอบนี้ (ดูรายละเอียดที่ตารางสรุปและหัวข้อ
   [[#ช่องว่างใหม่: NFR-02 — ไม่มีมาตรการป้องกัน enumeration/brute-force ของ HN ที่กรอกเอง (พบ 2026-09-08)|รายละเอียดช่องว่างที่พบ]]
   ด้านล่าง)

NFR ข้ออื่น (NFR-01, NFR-03, NFR-04, NFR-05, NFR-06, NFR-07) ตรวจสอบซ้ำแล้วไม่พบการเปลี่ยนแปลงที่กระทบ
ผลตรวจสอบเดิม ยังคง **รองรับแล้ว** ทั้งหมด เพียงแต่คำอธิบาย/wikilink ในตารางด้านล่างถูกปรับปรุงให้อ้างอิง
ชื่อ technology stack จริงชัดเจนขึ้นตามเอกสารต้นทางที่ sync แล้ว (driver `mysql2`, Firebase
Authentication, Cloud Firestore, REST + JSON)

## สรุปสถานะ

| รหัส NFR | คำอธิบายสั้น | สถานะ | เอกสาร/ส่วนที่พบ | สิ่งที่ยังขาด | แนะนำให้รันต่อ |
|---|---|---|---|---|---|
| NFR-01 | Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น | **รองรับแล้ว** | [[architecture#สรุป Technology Stack ที่เลือกแล้ว (อ้างอิง technology-stack)\|architecture.md § สรุป Technology Stack ที่เลือกแล้ว]] (driver **`mysql2`** พร้อม credential ระดับ read-only user เท่านั้น), [[architecture#NFR Mapping\|§ NFR Mapping]], [[architecture#Component Diagram\|§ Component Diagram]] (หลักการ "มีเพียง HOSXP Access Orchestrator และ Authentication เท่านั้นที่เชื่อมตรง"); [[api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP\|api-spec.md § OP-03]], [[api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN\|§ OP-05]], [[api-spec#OP-06 ดึงประวัติ visit และผล lab 3 รายการล่าสุด\|§ OP-06]] (ทุกจุดระบุ driver `mysql2` ชัดเจนแล้ว); [[db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล\|db-spec.md § Business Rules]] (ห้าม operation ใดเขียน/แก้ไข/ลบ entity กลุ่ม B); [[detailed-design/connect-identify-patient-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/connect-identify-patient-hosxp.md § Edge Case]], [[detailed-design/access-control-audit-log#4. Edge Case และวิธีจัดการ\|detailed-design/access-control-audit-log.md § Edge Case]], [[detailed-design/login-provider-id-hosxp\|detailed-design/login-provider-id-hosxp.md OP-03]] | ไม่มี | — |
| NFR-02 | Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วย | **รองรับบางส่วน (Partial)** — ปรับลดจาก "รองรับแล้ว" ในรอบนี้ (2026-09-08) | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]] (component รับผิดชอบ = Authentication & Authorization); [[api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-04]] (ฝั่ง enforcement — ตรวจสอบสิทธิ์ก่อนทุก request, ปฏิเสธไม่คืนข้อมูลแม้แต่บางส่วน), [[api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|§ OP-12]], [[api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|§ OP-13]], [[api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|§ OP-14]] (ฝั่ง provisioning — สร้าง/ปรับปรุง/เพิกถอนสิทธิ์ ครบวงจร); [[db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)\|db-spec.md § PatientAccessGrant]], [[db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล\|db-spec.md § Business Rules]] ("ถูกเพิกถอน" เป็นสถานะสุดท้าย ห้าม reactivate); [[detailed-design/connect-identify-patient-hosxp#1. Sequence Diagram\|detailed-design/connect-identify-patient-hosxp.md § Sequence Diagram]] (OP-04 ผ่านก่อน OP-05 เสมอ ไม่ว่า HN จะมาจากช่องทางใด — ยืนยันว่าการเปลี่ยน FR-01 ไม่ได้ข้ามหรืออ่อน enforcement นี้), [[detailed-design/access-control-audit-log#1.2 มอบ/ปรับปรุง/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย (Provisioning — OP-12/OP-13/OP-14)\|detailed-design/access-control-audit-log.md § 1.2]], [[detailed-design/access-control-audit-log#3. State Diagram — PatientAccessGrant.สถานะสิทธิ์\|§ 3 State Diagram]] | **ช่องว่างใหม่ (พบ 2026-09-08)**: การเปลี่ยน FR-01 ให้ผู้ใช้กรอก/ค้นหา HN เป็นข้อความอิสระบนหน้าจอหลัก (แทนค่าที่ HOSXP เคยส่งมาให้ตาม context การตรวจจริง) เปิดช่องให้ผู้ใช้ลองกรอก/สุ่ม HN ของผู้ป่วยรายอื่นที่ตนไม่มีสิทธิ์ได้ซ้ำๆ ไม่จำกัดอัตรา (enumeration/probing) — ไม่พบการออกแบบ rate-limiting/จำกัดจำนวนครั้งที่ถูกปฏิเสธติดต่อกัน/การตรวจจับพฤติกรรมผิดปกติ (anomaly detection) ใดๆ ใน architecture.md/api-spec.md/db-spec.md/detailed-design/ เลย มีเพียง audit log (OP-11) ที่บันทึกย้อนหลังหลังเกิดเหตุแล้วเท่านั้น ไม่ใช่มาตรการป้องกัน/ยับยั้งแบบ real-time — (หมายเหตุเดิมนอกขอบเขต ยังคงอยู่: [[detailed-design/access-control-audit-log\|detailed-design/access-control-audit-log.md]] ระบุเองว่า `test-cases/access-control-audit-log.md` ยังไม่มี test case ครอบคลุมฝั่ง provisioning เป็นช่องว่างด้าน test-plan แยกต่างหาก) | **`sync-api-db`** (เพิ่ม business rule ที่ [[api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|OP-04]] ว่าต้องจำกัดจำนวนครั้ง/อัตราของการปฏิเสธติดต่อกันต่อผู้ใช้อย่างไร) ควบคู่กับ **`sync-architecture`** (เพิ่ม component/แนวทางรับผิดชอบเรื่อง rate-limiting ใน [[architecture#NFR Mapping\|§ NFR Mapping]] ของ NFR-02 ให้ครอบคลุมความเสี่ยงใหม่นี้อย่างเป็นทางการ) — หากต้องการปิดช่องว่าง test case ฝั่ง provisioning (ประเด็นเดิม) ให้รัน `sync-test-plan` แยกต่างหาก (นอกขอบเขต NFR review นี้) |
| NFR-03 | Performance: แสดงผลรวดเร็วเพียงพอต่อ workflow ตรวจผู้ป่วย | **รองรับแล้ว** | [[architecture#สรุป Technology Stack ที่เลือกแล้ว (อ้างอิง technology-stack)\|architecture.md § สรุป Technology Stack ที่เลือกแล้ว]] (ยืนยันแล้วว่า**ไม่มี caching layer แยก** — ดึงข้อมูลสดทุกครั้ง เพราะการจำกัดปริมาณข้อมูลเพียงพอแล้วที่ scale นี้), [[architecture#NFR Mapping\|§ NFR Mapping]]; [[api-spec#OP-06 ดึงประวัติ visit และผล lab 3 รายการล่าสุด\|api-spec.md § OP-06]]; [[detailed-design/visit-history-lab-trend#4. Edge Case และวิธีจัดการ\|detailed-design/visit-history-lab-trend.md § Edge Case]] (แถว NFR-03 ระบุชัดว่าดึงเฉพาะ LabResult ของ 3 visit ที่ถูกเลือกเท่านั้น) | ไม่มีตัวเลข SLA เจาะจง (เช่น เวลาตอบสนองสูงสุดกี่วินาที) — ยืนยันแล้วว่าไม่ใช่ประเด็นเชิง tech stack ที่ยังค้างอยู่ (ตัดสินใจเรื่อง caching ครบแล้ว) ไม่ถือเป็นช่องว่างของการออกแบบระดับ logical เพราะ NFR-03 เขียนไว้เชิงคุณภาพ ("รวดเร็วเพียงพอ") ไม่ได้ระบุตัวเลขไว้ตั้งแต่ backlog | — |
| NFR-04 | Reliability/Data Accuracy: เกณฑ์คลินิกต้องผ่านการรับรองจากบุคลากรทางการแพทย์ | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]]; [[api-spec#OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit\|api-spec.md § OP-07]], [[api-spec#OP-08 ดึงรายการเกณฑ์ทางคลินิกเพื่อทบทวน\|§ OP-08]], [[api-spec#OP-10 รับรองเกณฑ์ทางคลินิก\|§ OP-10]]; [[db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล\|db-spec.md § Business Rules]] (สถานะเกณฑ์เริ่มต้นต้องเป็น "รอรับรอง" เสมอ); [[detailed-design/clinical-risk-criteria#3. State Diagram — ClinicalCriteria.สถานะการรับรอง\|detailed-design/clinical-risk-criteria.md § State Diagram]], [[detailed-design/complication-risk-analysis#4. Edge Case และวิธีจัดการ\|detailed-design/complication-risk-analysis.md § Edge Case]] (ยืนยันว่า OP-07 กรองเฉพาะเกณฑ์สถานะ "รับรองแล้ว") | ไม่มี | — |
| NFR-05 | Auditability: บันทึก log การเข้าถึงข้อมูลผู้ป่วย | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]]; [[api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-11]]; [[db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|db-spec.md § AuditLogEntry]] (append-only, ไม่มี operation ใดแก้ไข/ลบ); [[detailed-design/access-control-audit-log#4. Edge Case และวิธีจัดการ\|detailed-design/access-control-audit-log.md § Edge Case]], [[detailed-design/connect-identify-patient-hosxp#1. Sequence Diagram\|detailed-design/connect-identify-patient-hosxp.md § Sequence Diagram]] (เรียก OP-11 ทั้งกรณีสำเร็จและถูกปฏิเสธ) | ไม่มี | — |
| NFR-06 | Security: ช่องทางยืนยันตัวตนกับระบบภายนอกของกระทรวงสาธารณสุขต้องปลอดภัย | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]]; [[api-spec#OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID\|api-spec.md § OP-01]] (ต้องส่งผ่านช่องทางเข้ารหัสเสมอ, ห้ามเก็บ/แคช credential); [[detailed-design/login-provider-id-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/login-provider-id-hosxp.md § Edge Case]] (แถว "ห้ามเก็บ/แคช credential ของผู้ใช้") | ไม่มี | — |
| NFR-07 | Availability: login ด้วย HOSXP ยังใช้งานได้แม้ระบบ Provider ID ล่ม | **รองรับแล้ว** | [[architecture#NFR Mapping\|architecture.md § NFR Mapping]] (2 เส้นทางเป็นอิสระจากกันโดยสมบูรณ์); [[api-spec#OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID\|api-spec.md § OP-01 กรณี error]]; [[detailed-design/login-provider-id-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/login-provider-id-hosxp.md § Edge Case]] (แถว "บริการ Health ID ไม่พร้อมใช้งาน" → แนะนำ OP-03 ทันที) | ไม่มี | — |
| NFR-08 | Availability/Reliability: แจ้งเตือนเมื่อฐานข้อมูล HOSXP เชื่อมต่อไม่ได้/down | **รองรับแล้ว** — ตอนนี้มีตัวเลขจริงกำกับครบแล้ว: **timeout 5 วินาที, retry 2 ครั้ง ผ่าน driver `mysql2`** ต่อการเรียก HOSXP ทุกจุด | [[architecture#สรุป Technology Stack ที่เลือกแล้ว (อ้างอิง technology-stack)\|architecture.md § สรุป Technology Stack ที่เลือกแล้ว]], [[architecture#NFR Mapping\|§ NFR Mapping]] (ครอบคลุมทั้งจุดดึงข้อมูลผู้ป่วย/ประวัติ/ผล lab และจุดตรวจสอบ credential login); [[api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP\|api-spec.md § OP-03 กรณี error]] ("ครบ 5 วินาที + retry 2 ครั้งแล้วยังไม่สำเร็จ"), [[api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN\|§ OP-05 กรณี error]], [[api-spec#OP-06 ดึงประวัติ visit และผล lab 3 รายการล่าสุด\|§ OP-06 กรณี error]] (ทั้งสามจุดระบุตัวเลขเดียวกันตรงกัน); [[detailed-design/connect-identify-patient-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/connect-identify-patient-hosxp.md § Edge Case]], [[detailed-design/visit-history-lab-trend#4. Edge Case และวิธีจัดการ\|detailed-design/visit-history-lab-trend.md § Edge Case]], [[detailed-design/login-provider-id-hosxp#4. Edge Case และวิธีจัดการ\|detailed-design/login-provider-id-hosxp.md § Edge Case]] (ครบทั้ง 3 จุดที่ backlog ระบุ ตัวเลขตรงกันทุกจุด) | `db-spec.md` ไม่ได้อ้างอิงรหัส NFR-08 โดยตรง — ตรวจสอบแล้วว่าสมเหตุสมผล เพราะ NFR-08 เป็น NFR เชิงพฤติกรรม/การตรวจจับสถานะการเชื่อมต่อ ไม่ใช่ constraint ของโมเดลข้อมูล (ไม่มี entity ใดต้อง persist สถานะการเชื่อมต่อ) จึงไม่ถือเป็นช่องว่าง | — |

## รายละเอียดช่องว่างที่พบ (Gap ที่ต้องติดตาม)

รอบตรวจสอบ 2026-09-03 (ตรวจซ้ำต่อจากรอบ 2026-08-28) ไม่พบช่องว่างระดับเอกสารเชิงเทคนิค — NFR ทั้ง 8 ข้อ
มีสถานะ **รองรับแล้ว** ทั้งหมด แต่**รอบตรวจสอบล่าสุด (2026-09-08) พบช่องว่างใหม่ 1 รายการ** จากการ
เปลี่ยน FR-01 — ดูรายละเอียดที่หัวข้อถัดไป

### ช่องว่างใหม่: NFR-02 — ไม่มีมาตรการป้องกัน enumeration/brute-force ของ HN ที่กรอกเอง (พบ 2026-09-08)

- **บริบท**: FR-01 ถูกแก้ไขที่ต้นทางเมื่อ 2026-09-08 จาก "รับค่า HN จาก HOSXP อัตโนมัติ" เป็น "ผู้ใช้กรอก/
  ค้นหา HN เองในระบบนี้โดยตรง" (ยืนยันผ่าน `AskUserQuestion` แล้ว — ดู
  [[../../05-log/20260908-log|05-log/20260908-log.md]]) [[architecture]], [[api-spec]], [[db-spec]] และ
  `detailed-design/` ทั้ง 7 ไฟล์ถูก sync ให้ตรงกับเวอร์ชันใหม่นี้แล้วครบถ้วน
- **อาการ**: กลไก enforcement เดิม ([[api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]]
  ตรวจสอบ [[db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)|PatientAccessGrant]] ก่อนทุกครั้ง)
  ยังคงทำงานถูกต้องไม่ว่า HN จะมาจากช่องทางใด — **ไม่ใช่ช่องโหว่ที่ enforcement ถูกข้ามหรืออ่อนลงโดยตรง**
  แต่การเปิดให้ผู้ใช้กรอก/ค้นหา HN เป็นข้อความอิสระบนหน้าจอหลักโดยตรง (ต่างจากเดิมที่ HOSXP เป็นผู้ส่งค่า
  HN มาให้ตาม context การตรวจจริงของผู้ป่วยรายนั้น ซึ่งจำกัดขอบเขตค่าที่เป็นไปได้โดยธรรมชาติของ workflow)
  **เพิ่ม attack surface ใหม่**: ผู้ใช้ที่มีบัญชีถูกต้องสามารถลองกรอก/สุ่ม HN ของผู้ป่วยรายอื่นที่ตนไม่มี
  สิทธิ์ได้ซ้ำๆ ไม่จำกัดจำนวนครั้ง/อัตรา (enumeration/probing) เพื่อค้นหาว่า HN ใดมีอยู่จริงในระบบ หรือ
  พยายามหาช่องเข้าถึงข้อมูลผู้ป่วยรายอื่น
- **ตรวจสอบแล้วว่าไม่มีการออกแบบรองรับ**: Grep คำว่า "rate limit", "บรูทฟอร์ซ/brute", "enumerat",
  "ล็อกบัญชี/lockout", "จำกัดจำนวนครั้ง", "throttl" ทั่วทั้ง `architecture.md`, `api-spec.md`,
  `db-spec.md` และ `detailed-design/` ทั้ง 7 ไฟล์แล้ว **ไม่พบผลลัพธ์แม้แต่รายการเดียว** — มีเพียง
  [[api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|OP-11]] ที่บันทึก audit log ทุกครั้งที่ถูก
  ปฏิเสธ ([[db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)|AuditLogEntry]]) ซึ่งเป็นมาตรการ
  เชิงตรวจสอบย้อนหลัง**หลังเกิดเหตุแล้วเท่านั้น** ไม่ใช่มาตรการป้องกัน/ยับยั้งความพยายามซ้ำๆ แบบ real-time
- **ผลกระทบต่อสถานะ NFR-02**: ปรับจาก **รองรับแล้ว** (ผลตรวจรอบ 2026-09-03) เป็น **รองรับบางส่วน
  (Partial)** ในรอบนี้ — enforcement หลักต่อการเข้าถึงข้อมูลจริงยังคงแข็งแรง (ปฏิเสธไม่คืนข้อมูลแม้แต่
  บางส่วน) แต่ขาดมาตรการป้องกันความพยายามเข้าถึงที่ผิดสิทธิ์แบบซ้ำๆ ซึ่งมีความสำคัญมากขึ้นหลัง FR-01
  เปลี่ยนเป็นการกรอกข้อความอิสระ
- **แนะนำให้รันต่อ**: `sync-api-db` (เพิ่ม business rule ที่ OP-04 ว่าต้องจำกัดจำนวนครั้ง/อัตราของการ
  ปฏิเสธติดต่อกันต่อผู้ใช้อย่างไร เช่น ล็อกชั่วคราวหลังปฏิเสธติดต่อกันครบจำนวนครั้งหนึ่งภายในช่วงเวลาหนึ่ง)
  ควบคู่กับ `sync-architecture` (เพิ่มแนวทางความรับผิดชอบเรื่อง rate-limiting/anomaly detection ใน
  [[architecture#NFR Mapping|§ NFR Mapping]] ของ NFR-02 ให้เป็นทางการ ไม่ใช่ปล่อยเป็นเพียงผลข้างเคียงของ
  audit log)

### ประวัติ: NFR-02 — ไม่มี operation กำหนด/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย (ปิดแล้ว 2026-08-26)

- **อาการเดิม (ตรวจพบครั้งแรก 2026-08-26)**: [[db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § PatientAccessGrant]]
  นิยาม entity และ attribute "สถานะสิทธิ์" (มีผลใช้งาน/ถูกเพิกถอน) ไว้ครบ และ
  [[api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-04]] มี operation สำหรับ
  **อ่าน**ค่านี้เพื่อตรวจสอบสิทธิ์ก่อนทุก request แต่ไม่พบ operation ใดที่**สร้าง/ปรับปรุง/เพิกถอน**
  PatientAccessGrant เลย — ฝั่ง provisioning ขาดหายทั้งหมด มีเฉพาะฝั่ง enforcement
- **การปิดช่องว่าง (2026-08-26)**: [[api-spec|api-spec.md]] เพิ่ม
  [[api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]] (สร้าง),
  [[api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-13]] (ปรับปรุงขอบเขตสิทธิ์) และ
  [[api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-14]] (เพิกถอน) พร้อม
  [[detailed-design/access-control-audit-log#1.2 มอบ/ปรับปรุง/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย (Provisioning — OP-12/OP-13/OP-14)|detailed-design/access-control-audit-log.md § 1.2]]
  (sequence diagram เต็ม), [[detailed-design/access-control-audit-log#3. State Diagram — PatientAccessGrant.สถานะสิทธิ์|§ 3 State Diagram]]
  และ [[detailed-design/access-control-audit-log#4. Edge Case และวิธีจัดการ|§ 4 Edge Case]] (ครอบคลุม
  กรณีสร้างซ้ำ, ข้อมูลไม่ครบ, ไม่พบสิทธิ์, ปรับปรุง/เพิกถอนซ้ำรายการที่ "ถูกเพิกถอน" แล้ว)
- **ตรวจสอบซ้ำรอบนี้ (2026-08-27)**: ยืนยันว่า OP-12/13/14 และเอกสารประกอบครบถ้วน ครอบคลุมทั้ง
  enforcement (OP-04) และ provisioning (OP-12/13/14) แล้ว ถือว่า NFR-02 **รองรับแล้ว** — ไม่มีช่องว่าง
  ระดับเอกสารเชิงเทคนิคเหลืออยู่
- **หมายเหตุนอกขอบเขต**: [[detailed-design/access-control-audit-log|detailed-design/access-control-audit-log.md]]
  ระบุเองว่า `test-cases/access-control-audit-log.md` ยังไม่มี test case ครอบคลุมฝั่ง provisioning —
  เป็นช่องว่างด้าน test-plan (แนะนำ `sync-test-plan`) ไม่ใช่ช่องว่างด้านการออกแบบที่ NFR review นี้ดูแล

## เอกสารอ้างอิง

- [[../../01-requirements/backlog]] — แหล่งความจริงของรหัส NFR ทั้งหมด (NFR-01–NFR-08)
- [[architecture]], [[api-spec]], [[db-spec]] — เอกสารเชิงเทคนิคระดับ logical ที่ตรวจสอบในรอบนี้
- [[detailed-design/connect-identify-patient-hosxp]], [[detailed-design/patient-basic-info]],
  [[detailed-design/visit-history-lab-trend]], [[detailed-design/clinical-risk-criteria]],
  [[detailed-design/complication-risk-analysis]], [[detailed-design/access-control-audit-log]],
  [[detailed-design/login-provider-id-hosxp]] — ไฟล์ detailed-design ทั้ง 7 ไฟล์ที่ตรวจสอบในรอบนี้
- [[../../03-testing/01-test-plan/acceptance-criteria]] — ใช้ประกอบการตรวจสอบว่า edge case ที่แต่ละ
  NFR กังวลถูกระบุไว้ใน detailed-design จริงหรือไม่
