# โมเดลข้อมูลเชิง Logical (DB Spec)

เอกสารนี้อธิบายโมเดลข้อมูลระดับ **logical (entity-attribute-relationship)** ของระบบแสดงประวัติ
การรักษาและวิเคราะห์ความเสี่ยงโรคแทรกซ้อนผู้ป่วย NCDs (เชื่อมต่อ HOSXP) แปลงมาจาก
[[../architecture|architecture.md]] ([[../architecture#Logical Components และขอบเขตความรับผิดชอบ|Logical Components]]),
[[../feature-list|feature-list.md]], [[../user-journey|user-journey.md]] และ
[[../../01-requirements/backlog|backlog.md]] (อ้างอิงรายละเอียดจาก spec ต้นทาง
[[../../01-requirements/01-spec/20260822-01-ncd-visit-history-complication-risk-hosxp]])
เขียนคู่กับ [[api-spec|api-spec.md]] เสมอ เพื่อให้ field ที่ operation ใช้ตรงกับ attribute ที่นี่

> **หมายเหตุสำคัญเรื่องขอบเขตเอกสาร (อัปเดตเมื่อ 2026-09-08)**: [[technology-stack]] ถูกตัดสินใจ
> ครบทุกแกนแล้วเมื่อ 2026-09-07 (Cloud Firestore เป็น Application Data Store, driver `mysql2`
> เชื่อมต่อ HOSXP, Firebase Authentication เป็นกลไก session) เอกสารนี้ยังคงเขียนโมเดลข้อมูลใน
> ระดับ **logical** เป็นหลัก — ชนิดข้อมูลของทุก attribute ยังคงใช้คำอธิบายเชิงตรรกะเท่านั้น ("ข้อความ",
> "ตัวเลข", "วันที่-เวลา", "จริง/เท็จ", "อ้างอิงถึง Entity อื่น", "ข้อความคงที่ (enum)") **ไม่ระบุ SQL
> type ใดๆ** (Cloud Firestore เป็น NoSQL document store อยู่แล้ว จึงไม่มี SQL type ให้ระบุ) แต่ได้
> เพิ่มการอ้างอิงชื่อ technology จริงในจุดที่เกี่ยวข้องโดยตรง (เช่น กลไก session ของ LoginSession,
> ที่เก็บข้อมูลของแต่ละ entity) ดูตารางสรุปประเด็นที่ตอบครบแล้วที่ [[#7. ประเด็นรอตัดสินใจ]] ท้ายเอกสาร
>
> **อัปเดตเมื่อ 2026-09-08 (สำคัญ)**: FR-01/FR-14 ถูกแก้ไขเนื้อหาจริงเมื่อ 2026-09-08 เป็น "ผู้ใช้
> กรอก/ค้นหา HN ของผู้ป่วยเองในระบบนี้โดยตรง เป็นวิธีเดียว ไม่มีกลไกรับค่าอัตโนมัติจาก HOSXP"
> (ยืนยันแล้ว — ดู [[../../05-log/20260908-log|05-log/20260908-log.md]]) — ตรวจสอบแล้วว่าเอกสารนี้
> ไม่มี attribute ใดที่อ้างอิงกลไก "รับค่า HN อัตโนมัติจาก HOSXP" อยู่แล้ว (Patient.HN เป็นเพียงค่าที่
> ใช้อ้างอิง ไม่ผูกกับช่องทางรับค่าใดช่องทางหนึ่ง) จึงไม่ต้องแก้ไข attribute ใดๆ ใน § 3.1 Patient —
> พบเพียง wikilink ไปยัง [[../feature-list]] ที่ชื่อหัวข้อฟีเจอร์ 1 เปลี่ยนไปแล้ว ได้แก้ไขให้ตรงในจุด
> ที่พบด้านล่าง
>
> **อัปเดตเมื่อ 2026-09-08 (เพิ่มเติม)**: เพิ่มเอกสาร
> [[detailed-design/firestore-data-model|detailed-design/firestore-data-model.md]] ซึ่งแปลง entity
> ในกลุ่ม A (§ 2 ด้านล่าง) ให้เป็นโครงสร้าง collection/document จริงของ Cloud Firestore (composite
> index, denormalization strategy, document ID) — เอกสารนี้ (db-spec.md) ยังคงเป็น**แหล่งอ้างอิง
> logical model หลัก**เหมือนเดิม ไม่เปลี่ยนแนวทาง ส่วนรายละเอียดที่ผูกกับ Firestore โดยเฉพาะให้ดูที่
> เอกสารนั้นแทน

## 1. ภาพรวมโดเมนข้อมูล

ข้อมูลของระบบแบ่งเป็น 3 กลุ่มตามเจ้าของข้อมูลจริง (ตรงกับ
[[../architecture#Logical Components และขอบเขตความรับผิดชอบ|Component "ที่เก็บข้อมูลของระบบ (Application Data Store)"]]
กับ [[../architecture#Logical Components และขอบเขตความรับผิดชอบ|Component "ฐานข้อมูล HOSXP (ภายนอก, read-only)"]]):

| กลุ่ม | เจ้าของข้อมูลจริง | Entity ในกลุ่มนี้ |
|---|---|---|
| A. ข้อมูลที่ระบบนี้เป็นเจ้าของ (Application Data Store — Cloud Firestore, [[technology-stack]] § 2.4, โครงสร้าง collection จริงดู [[detailed-design/firestore-data-model|firestore-data-model.md]]) | ระบบนี้ | User, LoginSession, PatientAccessGrant, ClinicalCriteria, NCDGroup, AuditLogEntry |
| B. ข้อมูลอ้างอิงจากภายนอก (HOSXP, read-only ผ่าน driver `mysql2`, [[technology-stack]] § 2.5) | HOSXP (ระบบเดิมของโรงพยาบาล — ระบบนี้**ไม่มีสิทธิ์เขียน/แก้ไข**) | Patient, Visit, LabResult |
| C. ผลลัพธ์คำนวณชั่วคราว (ไม่ persist ถาวรโดยไม่จำเป็น) | คำนวณสดโดย Risk Analysis Engine | RiskAssessmentResult |

Entity ในกลุ่ม B **ไม่ใช่ entity ที่ระบบนี้ออกแบบ schema เอง** — เป็นรูปร่างข้อมูลเชิง logical
เท่าที่ระบบนี้จำเป็นต้อง**อ่าน**จาก HOSXP เพื่อใช้งาน (ตาม NFR-01 ห้ามเขียน/แก้ไข/ลบกลับเข้า HOSXP
ไม่ว่ากรณีใด) โครงสร้างจริงในฐานข้อมูล HOSXP อาจมีรายละเอียดมากกว่านี้ เอกสารนี้ระบุเฉพาะ field
ที่ operation ใน [[api-spec]] ต้องใช้จริงเท่านั้น

## 2. Entity ที่ระบบนี้เป็นเจ้าของ (Application Data Store)

> โครงสร้าง collection/document จริงของ Cloud Firestore สำหรับ entity ในหัวข้อนี้ทั้งหมด (composite
> index, denormalization strategy, document ID) ดูที่
> [[detailed-design/firestore-data-model|detailed-design/firestore-data-model.md]]

### 2.1 User (ผู้ใช้ระบบ)

รองรับ [[../feature-list#7. เข้าสู่ระบบด้วย Provider ID กระทรวงสาธารณสุขหรือ HOSXP|ฟีเจอร์ 7]]
([[../../01-requirements/backlog|FR-11, FR-12, FR-13]]) และเป็นผู้เรียกใช้ operation อื่นแทบทั้งหมด

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| รหัสผู้ใช้ | ข้อความ (identifier) | ใช่ | ค่าเฉพาะตัวของผู้ใช้ในระบบนี้ |
| ชื่อ-สกุล | ข้อความ | ใช่ | ใช้แสดงผล/บันทึก audit log |
| ตำแหน่ง/บทบาททางคลินิก | ข้อความ | ใช่ | เช่น แพทย์, พยาบาล — สเปกมีบทบาทผู้ใช้เดียวคือ "แพทย์/พยาบาลคลินิก NCD" ไม่มีการแยกสิทธิ์ย่อยเพิ่มเติมในระดับ requirement (ดู [[#ประเด็นรอตัดสินใจ]]) |
| Provider ID ที่ผูกบัญชี | ข้อความ | ไม่ใช่ (nullable) | มีเฉพาะบัญชีที่เคยยืนยันตัวตนผ่าน Provider ID สำเร็จแล้วเท่านั้น ([[../../01-requirements/backlog|FR-11]]) — ถ้าเป็นค่าว่างหมายถึงบัญชีนี้ยังไม่เคยผูก Provider ID (กรณี "ไม่พบ Provider ID" ตาม [[../user-journey#Journey 3: ผู้ใช้เข้าสู่ระบบก่อนใช้งาน (Provider ID กระทรวงสาธารณสุข หรือ HOSXP)|Journey 3]] node G2) |
| ชื่อผู้ใช้ HOSXP ที่อ้างอิง | ข้อความ | ไม่ใช่ (nullable) | อ้างอิง username ของ HOSXP เท่านั้น **ห้ามเก็บ password ของ HOSXP ไว้ในระบบนี้เด็ดขาด** (สอดคล้อง [[../../01-requirements/backlog|NFR-06]] เจตนารมณ์เดียวกัน แม้ NFR-06 จะระบุเจาะจงถึงฝั่ง Provider ID) |
| สถานะบัญชี | ข้อความคงที่ (enum: ใช้งานได้ / ระงับใช้งาน) | ใช่ | ใช้ประกอบการตรวจสอบสิทธิ์ |

### 2.2 LoginSession (เซสชันการเข้าสู่ระบบ)

รองรับผลลัพธ์ของ [[api-spec#OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID|OP-01]]/
[[api-spec#OP-02 ยืนยันผลการเข้าสู่ระบบด้วย Provider ID|OP-02]]/
[[api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP|OP-03]] ([[../../01-requirements/backlog|FR-11, FR-12, FR-13]])

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| รหัสเซสชัน | ข้อความ (identifier) | ใช่ | |
| ผู้ใช้ | อ้างอิงถึง Entity อื่น (User) | ใช่ | |
| วิธีที่ใช้เข้าสู่ระบบ | ข้อความคงที่ (enum: Provider ID / HOSXP) | ใช่ | ใช้แยกแยะเส้นทางเข้าสู่ระบบตาม [[../../01-requirements/backlog|FR-13]] (สองวิธีเท่าเทียมกัน ไม่มีวิธีใดเป็น default) |
| เวลาที่เข้าสู่ระบบสำเร็จ | วันที่-เวลา | ใช่ | |
| สถานะ | ข้อความคงที่ (enum: ใช้งานอยู่ / สิ้นสุดแล้ว) | ใช่ | |

**ความสัมพันธ์**: User 1 — N LoginSession (ผู้ใช้หนึ่งคนมีได้หลายเซสชันตามช่วงเวลา)

หมายเหตุ (อัปเดตเมื่อ 2026-09-08): กลไก token/อายุ session/การจัดเก็บ session ตัดสินใจแล้วว่าใช้
**Firebase Authentication** เป็นผู้ออก/จัดการ session token ให้อัตโนมัติ ([[technology-stack]] § 2.7)
— ยังคงต้องเขียน custom provider เพิ่มเติมสำหรับเส้นทาง Provider ID กระทรวงสาธารณสุขและ HOSXP เพราะ
ทั้งสองไม่ใช่ built-in provider ของ Firebase Authentication entity นี้จึงยังคงระบุเฉพาะ "แนวคิด"
เชิง logical (attribute ที่ต้องมี) โดยไม่ลงรายละเอียดโครงสร้าง token จริงของ Firebase ซึ่งเป็นงานของ
ชั้น `detailed-design/` ต่อไป

### 2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)

รองรับ [[../feature-list#6. ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง|ฟีเจอร์ 6]]
([[../../01-requirements/backlog|NFR-02]]) — ฝั่งตรวจสอบสิทธิ์ (enforcement) ใช้ผ่าน
[[api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]]; ฝั่งกำหนดสิทธิ์ (provisioning)
ใช้ผ่าน [[api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]] (สร้าง),
[[api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-13]] (ปรับปรุง) และ
[[api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-14]] (เพิกถอน)

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| รหัสสิทธิ์ | ข้อความ (identifier) | ใช่ | |
| ผู้ใช้ | อ้างอิงถึง Entity อื่น (User) | ใช่ | ผู้ใช้ที่ได้รับสิทธิ์ (grantee) |
| ผู้มอบสิทธิ์ | อ้างอิงถึง Entity อื่น (User) | ใช่ | ผู้ใช้ที่เรียก [[api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]] เพื่อสร้างสิทธิ์นี้ — อาจเป็นคนเดียวกับ "ผู้ใช้" (มอบสิทธิ์ให้ตนเอง) หรือคนละคนก็ได้ (มอบสิทธิ์ให้เพื่อนร่วมงาน) เพราะสเปกมีบทบาทผู้ใช้เดียวและไม่มี role ผู้ดูแลระบบแยก (ดู [[api-spec#1. บทบาทผู้เรียกใช้ (Roles)|api-spec.md § บทบาทผู้เรียกใช้]]) |
| HN ผู้ป่วยที่มีสิทธิ์เข้าถึง | ข้อความ | ใช่ | อ้างอิงเชิง logical ไปยัง Patient (กลุ่ม B) ด้วยค่า HN เท่านั้น **ไม่ใช่ foreign key ข้ามระบบจริง** เพราะ Patient เป็นข้อมูลภายนอกที่ระบบนี้ไม่ได้เป็นเจ้าของ |
| ขอบเขตสิทธิ์ | ข้อความ | ใช่ | เช่น ชื่อคลินิก/หน่วยงานที่สังกัด — รูปแบบที่แน่นอนของ "ขอบเขตสิทธิ์" (รายผู้ป่วยทีละคน หรือรายคลินิก/แผนก) ยังไม่ตัดสินใจ ดู [[#ประเด็นรอตัดสินใจ]] |
| สถานะสิทธิ์ | ข้อความคงที่ (enum: มีผลใช้งาน / ถูกเพิกถอน) | ใช่ | ค่าเริ่มต้นเมื่อสร้างผ่าน OP-12 คือ "มีผลใช้งาน" เสมอ; เปลี่ยนเป็น "ถูกเพิกถอน" ได้ทาง OP-14 เท่านั้น และเป็นสถานะสุดท้าย (ดู [[#5. ER Diagram]] state diagram ที่ [[detailed-design/access-control-audit-log#3. State Diagram — PatientAccessGrant.สถานะสิทธิ์|detailed-design/access-control-audit-log.md § 3]]) |
| เวลาที่มอบสิทธิ์ | วันที่-เวลา | ใช่ | บันทึกเมื่อสร้างผ่าน OP-12 |
| ผู้เพิกถอนสิทธิ์ | อ้างอิงถึง Entity อื่น (User) | ไม่ใช่ (nullable) | มีค่าเฉพาะเมื่อสถานะสิทธิ์เป็น "ถูกเพิกถอน" เท่านั้น (บันทึกเมื่อเรียก OP-14) |
| เวลาที่เพิกถอน | วันที่-เวลา | ไม่ใช่ (nullable) | คู่กับ "ผู้เพิกถอนสิทธิ์" |

**ความสัมพันธ์**: User 1 — N PatientAccessGrant (ในฐานะผู้ได้รับสิทธิ์), User 1 — N
PatientAccessGrant (ในฐานะผู้มอบสิทธิ์), User 1 — N PatientAccessGrant (ในฐานะผู้เพิกถอนสิทธิ์
nullable)

### 2.4 NCDGroup (กลุ่มโรค NCDs)

รองรับ [[../feature-list#4. เกณฑ์ทางคลินิกสำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs|ฟีเจอร์ 4]]
([[../../01-requirements/backlog|FR-07]]) — ข้อมูลอ้างอิง (lookup) คงที่ตามตาราง ICD-10 ใน
[[../../01-requirements/01-spec/20260822-01-ncd-visit-history-complication-risk-hosxp#กลุ่มโรค NCDs และรหัส ICD-10 (รายละเอียดประกอบ FR-07)|spec ต้นทาง]]

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| รหัสกลุ่มโรค | ข้อความ (identifier) | ใช่ | |
| ชื่อกลุ่มโรค | ข้อความ | ใช่ | หนึ่งใน 6 ชื่อที่กำหนดไว้: โรคเบาหวาน, โรคความดันโลหิตสูง, โรคไตวายเรื้อรัง, โรคหัวใจ, โรคหลอดเลือดสมอง, โรคถุงลมโป่งพอง |
| ช่วงรหัส ICD-10 | ข้อความ | ใช่ | เช่น "E10-E14" — ใช้จับคู่กับรหัสวินิจฉัยของผู้ป่วยใน HOSXP เพื่อระบุกลุ่มโรค NCDs ของผู้ป่วยแต่ละราย |

### 2.5 ClinicalCriteria (เกณฑ์ทางคลินิก)

รองรับ [[../feature-list#4. เกณฑ์ทางคลินิกสำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs|ฟีเจอร์ 4]]
([[../../01-requirements/backlog|FR-07, NFR-04]])

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| รหัสเกณฑ์ | ข้อความ (identifier) | ใช่ | |
| กลุ่มโรค NCDs | อ้างอิงถึง Entity อื่น (NCDGroup) | ใช่ | |
| พารามิเตอร์ผล lab ที่ใช้เปรียบเทียบ | ข้อความ | ใช่ | เช่น "eGFR", "HbA1c" — ต้องตรงกับชื่อพารามิเตอร์ใน LabResult (กลุ่ม B) เพื่อให้จับคู่เปรียบเทียบได้ |
| ตัวดำเนินการเปรียบเทียบ | ข้อความคงที่ (enum: มากกว่า / น้อยกว่า / มากกว่าหรือเท่ากับ / น้อยกว่าหรือเท่ากับ) | ใช่ | |
| ค่า threshold | ตัวเลข | ใช่ | |
| หน่วย | ข้อความ | ใช่ | ต้องตรงกับหน่วยของค่าที่ตรวจได้ใน LabResult |
| ชื่อโรคแทรกซ้อนที่เกี่ยวข้อง | ข้อความ | ใช่ | ใช้แสดงผลตาม [[../../01-requirements/backlog|FR-09]] เมื่อเข้าเกณฑ์ความเสี่ยง |
| สถานะการรับรอง | ข้อความคงที่ (enum: รอรับรอง / รับรองแล้ว) | ใช่ | ค่าเริ่มต้นเมื่อกำหนด/ปรับปรุงเกณฑ์คือ "รอรับรอง" เสมอ (ดู [[#6. Business Rules ที่กระทบโครงสร้างข้อมูล]]) |
| ผู้รับรอง | อ้างอิงถึง Entity อื่น (User) | ไม่ใช่ (nullable) | มีค่าเฉพาะเมื่อสถานะเป็น "รับรองแล้ว" เท่านั้น |
| เวลาที่รับรอง | วันที่-เวลา | ไม่ใช่ (nullable) | คู่กับ "ผู้รับรอง" |
| เวลาที่ปรับปรุงล่าสุด | วันที่-เวลา | ใช่ | ใช้เป็น "เวอร์ชัน" ของเกณฑ์ ณ ขณะที่ถูกนำไปใช้วิเคราะห์จริง (ดู [[#6. Business Rules ที่กระทบโครงสร้างข้อมูล]]) |

**ความสัมพันธ์**: NCDGroup 1 — N ClinicalCriteria, User 1 — N ClinicalCriteria (ในฐานะผู้รับรอง)

### 2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)

รองรับ [[../feature-list#6. ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง|ฟีเจอร์ 6]]
([[../../01-requirements/backlog|NFR-05]])

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| รหัสรายการ log | ข้อความ (identifier) | ใช่ | |
| HN ผู้ป่วยที่ถูกเข้าถึง | ข้อความ | ใช่ | อ้างอิงเชิง logical ไปยัง Patient (กลุ่ม B) ด้วยค่า HN เช่นเดียวกับ PatientAccessGrant |
| ผู้ใช้ที่เข้าถึง | อ้างอิงถึง Entity อื่น (User) | ใช่ | |
| เวลาที่เข้าถึง | วันที่-เวลา | ใช่ | |
| ผลลัพธ์ | ข้อความคงที่ (enum: สำเร็จ / ถูกปฏิเสธ) | ใช่ | ครอบคลุมทั้งการเข้าถึงสำเร็จและความพยายามที่ถูกปฏิเสธ (NFR-02) |
| เหตุผล | ข้อความ | ไม่ใช่ (nullable) | มีค่าเฉพาะกรณีผลลัพธ์เป็น "ถูกปฏิเสธ" เช่น "ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ป่วยรายนี้" |

**ความสัมพันธ์**: User 1 — N AuditLogEntry

**หลักการสำคัญ**: เก็บ AuditLogEntry แยกเชิงตรรกะออกจาก entity อื่นในกลุ่ม A เพื่อรองรับการ
ตรวจสอบย้อนหลังโดยไม่ถูกแก้ไข (append-only ในเชิงตรรกะ ไม่มี operation ใดใน [[api-spec]] ที่แก้ไข/
ลบ AuditLogEntry ที่บันทึกไปแล้ว)

## 3. Entity อ้างอิงจาก HOSXP (ภายนอก, read-only)

Entity ในหมวดนี้ระบบนี้**อ่านได้อย่างเดียว** ([[../../01-requirements/backlog|NFR-01]]) ไม่มี
operation ใดใน [[api-spec]] ที่สร้าง/แก้ไข/ลบ entity เหล่านี้

### 3.1 Patient (ผู้ป่วย)

รองรับ [[../feature-list#1. กรอก/ค้นหา HN เพื่อระบุตัวผู้ป่วยและเชื่อมต่อข้อมูล HOSXP|ฟีเจอร์ 1]],
[[../feature-list#2. ข้อมูลพื้นฐานผู้ป่วยประกอบการตรวจ|ฟีเจอร์ 2]]
([[../../01-requirements/backlog|FR-01, FR-02, FR-10, FR-14]])

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| HN | ข้อความ | ใช่ | Hospital Number — ค่าเฉพาะตัวของผู้ป่วยในฐานข้อมูล HOSXP ใช้เป็นจุดเริ่มต้นของทุก flow ([[../../01-requirements/backlog|FR-01]]) |
| ชื่อ-สกุล | ข้อความ | ใช่ | แสดงตาม [[../../01-requirements/backlog|FR-10]] |
| อายุ | ตัวเลข | ใช่ | แสดงตาม FR-10 |
| กลุ่มโรค NCDs ที่วินิจฉัย | อ้างอิงถึง Entity อื่น (NCDGroup, หลายรายการได้) | ไม่ใช่ (อาจไม่มีเลยถ้าผู้ป่วยไม่ได้อยู่ในกลุ่ม NCDs ทั้ง 6 กลุ่ม) | ได้จากการจับคู่รหัสวินิจฉัย (ICD-10) ของผู้ป่วยใน HOSXP กับช่วงรหัสใน NCDGroup |

### 3.2 Visit (การเข้ารับบริการ)

รองรับ [[../feature-list#3. ประวัติการรักษาและผลแล็บ 3 visit ล่าสุด|ฟีเจอร์ 3]]
([[../../01-requirements/backlog|FR-03, FR-04, FR-05]])

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| รหัส visit | ข้อความ | ใช่ | |
| ผู้ป่วย | อ้างอิงถึง Entity อื่น (Patient ผ่าน HN) | ใช่ | |
| วันที่เข้ารับบริการ | วันที่-เวลา | ใช่ | ใช้เรียงลำดับล่าสุด→เก่าสุด ([[../../01-requirements/backlog|FR-03]]) |
| มีผล lab แนบหรือไม่ | จริง/เท็จ | ใช่ | ใช้กรอง ([[../../01-requirements/backlog|FR-04]]) — derived จากการมี/ไม่มี LabResult ที่อ้างอิง visit นี้ |

**ความสัมพันธ์**: Patient 1 — N Visit

### 3.3 LabResult (ผลตรวจทางห้องปฏิบัติการ)

รองรับ [[../feature-list#3. ประวัติการรักษาและผลแล็บ 3 visit ล่าสุด|ฟีเจอร์ 3]]
([[../../01-requirements/backlog|FR-06]]) และเป็น input ของการวิเคราะห์ความเสี่ยง
([[../feature-list#5. วิเคราะห์และแจ้งเตือนความเสี่ยงโรคแทรกซ้อนอัตโนมัติ|ฟีเจอร์ 5]])

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| รหัสผลตรวจ | ข้อความ | ใช่ | |
| Visit | อ้างอิงถึง Entity อื่น (Visit) | ใช่ | |
| ชื่อพารามิเตอร์ที่ตรวจ | ข้อความ | ใช่ | เช่น "eGFR", "HbA1c" — ต้องตรงกับ "พารามิเตอร์ผล lab ที่ใช้เปรียบเทียบ" ใน ClinicalCriteria เพื่อให้จับคู่วิเคราะห์ได้ ([[../../01-requirements/backlog|FR-15]]: ถ้า visit ใดไม่มีพารามิเตอร์ที่เกณฑ์ต้องการ ถือว่า "ข้อมูลไม่เพียงพอ" สำหรับเกณฑ์นั้น) |
| ค่าที่ตรวจได้ | ตัวเลข | ใช่ | |
| หน่วย | ข้อความ | ใช่ | |
| ค่าอ้างอิงปกติ - ต่ำสุด | ตัวเลข | ไม่ใช่ (nullable) | ใช้แสดงผลตาม [[../../01-requirements/backlog|FR-06]] เท่านั้น ไม่ใช้ในการวิเคราะห์ความเสี่ยง (ซึ่งใช้ ClinicalCriteria แทน) |
| ค่าอ้างอิงปกติ - สูงสุด | ตัวเลข | ไม่ใช่ (nullable) | เช่นเดียวกับข้างต้น |

**ความสัมพันธ์**: Visit 1 — N LabResult

## 4. Entity คำนวณชั่วคราว (ไม่ persist ถาวรโดยไม่จำเป็น)

### 4.1 RiskAssessmentResult (ผลการวิเคราะห์ความเสี่ยง)

รองรับ [[../feature-list#5. วิเคราะห์และแจ้งเตือนความเสี่ยงโรคแทรกซ้อนอัตโนมัติ|ฟีเจอร์ 5]]
([[../../01-requirements/backlog|FR-08, FR-09, FR-15]]) — เป็นผลลัพธ์ที่ Risk Analysis Engine
คำนวณสดทุกครั้งที่มีการวิเคราะห์ ([[../architecture#Data Flow Diagrams|architecture.md § Journey 1]])
สเปกไม่ได้ระบุว่าต้องเก็บผลวิเคราะห์ย้อนหลังถาวร จึงระบุเป็น entity เชิง logical สำหรับกำหนดรูปร่าง
input/output ของ [[api-spec#OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit|OP-07]] เท่านั้น
(ดู [[#ประเด็นรอตัดสินใจ]] ว่าจำเป็นต้อง persist หรือไม่)

| Attribute | ชนิดข้อมูล | จำเป็นต้องมีค่า | คำอธิบาย |
|---|---|---|---|
| Visit ที่วิเคราะห์ | อ้างอิงถึง Entity อื่น (Visit) | ใช่ | |
| เกณฑ์ที่ใช้เปรียบเทียบ | อ้างอิงถึง Entity อื่น (ClinicalCriteria) | ใช่ | ต้องเป็นเกณฑ์สถานะ "รับรองแล้ว" เท่านั้น ([[../../01-requirements/backlog|NFR-04]]) |
| สถานะผล | ข้อความคงที่ (enum: เข้าเกณฑ์ความเสี่ยง / ไม่เข้าเกณฑ์ / ข้อมูลไม่เพียงพอสำหรับประเมิน) | ใช่ | ค่า "ข้อมูลไม่เพียงพอสำหรับประเมิน" ห้ามถูกตีความ/แสดงรวมกับ "ไม่เข้าเกณฑ์" ([[../../01-requirements/backlog|FR-15]] — ห้าม default เป็นไม่เสี่ยง) |
| ค่าผล lab ที่เป็นสาเหตุ | ตัวเลข | ไม่ใช่ (nullable) | มีค่าเฉพาะเมื่อสถานะผลเป็น "เข้าเกณฑ์ความเสี่ยง" ([[../../01-requirements/backlog|FR-09]]) เป็น null เมื่อสถานะเป็น "ข้อมูลไม่เพียงพอสำหรับประเมิน" |
| ชื่อโรคแทรกซ้อนที่เกี่ยวข้อง | ข้อความ | ไม่ใช่ (nullable) | คัดลอกมาจาก ClinicalCriteria.ชื่อโรคแทรกซ้อนที่เกี่ยวข้อง ณ ขณะวิเคราะห์ มีค่าเฉพาะเมื่อสถานะผลเป็น "เข้าเกณฑ์ความเสี่ยง" |

**ความสัมพันธ์**: Visit 1 — N RiskAssessmentResult, ClinicalCriteria 1 — N RiskAssessmentResult
(หนึ่ง visit ถูกประเมินกับหลายเกณฑ์ที่เกี่ยวข้องกับกลุ่มโรค NCDs ของผู้ป่วยรายนั้น)

## 5. ER Diagram

```mermaid
erDiagram
    USER ||--o{ LOGIN_SESSION : "เข้าสู่ระบบ"
    USER ||--o{ PATIENT_ACCESS_GRANT : "มีสิทธิ์เข้าถึง (ในฐานะผู้ได้รับสิทธิ์)"
    USER ||--o{ PATIENT_ACCESS_GRANT : "เป็นผู้มอบสิทธิ์ให้"
    USER ||--o{ PATIENT_ACCESS_GRANT : "เป็นผู้เพิกถอนสิทธิ์ (nullable)"
    USER ||--o{ CLINICAL_CRITERIA : "รับรองเกณฑ์ (nullable)"
    USER ||--o{ AUDIT_LOG_ENTRY : "เป็นผู้เข้าถึง/พยายามเข้าถึง"

    NCD_GROUP ||--o{ CLINICAL_CRITERIA : "มีเกณฑ์"
    NCD_GROUP }o--o{ PATIENT : "ผู้ป่วยถูกวินิจฉัยอยู่ในกลุ่ม (0..N)"

    PATIENT ||--o{ VISIT : "มีประวัติเข้ารับบริการ"
    VISIT ||--o{ LAB_RESULT : "มีผลตรวจ"
    VISIT ||--o{ RISK_ASSESSMENT_RESULT : "ถูกวิเคราะห์"
    CLINICAL_CRITERIA ||--o{ RISK_ASSESSMENT_RESULT : "ใช้เป็นเกณฑ์เปรียบเทียบ"

    PATIENT ||--o{ PATIENT_ACCESS_GRANT : "ถูกอ้างอิงด้วย HN (logical, ไม่ใช่ FK ข้ามระบบ)"
    PATIENT ||--o{ AUDIT_LOG_ENTRY : "ถูกอ้างอิงด้วย HN (logical, ไม่ใช่ FK ข้ามระบบ)"

    USER {
        string รหัสผู้ใช้ PK
        string ชื่อสกุล
        string ตำแหน่งบทบาททางคลินิก
        string ProviderID_ที่ผูกบัญชี "nullable"
        string ชื่อผู้ใช้HOSXP_ที่อ้างอิง "nullable"
        string สถานะบัญชี
    }
    LOGIN_SESSION {
        string รหัสเซสชัน PK
        string ผู้ใช้ FK
        string วิธีที่ใช้เข้าสู่ระบบ
        datetime เวลาเข้าสู่ระบบสำเร็จ
        string สถานะ
    }
    PATIENT_ACCESS_GRANT {
        string รหัสสิทธิ์ PK
        string ผู้ใช้ FK
        string ผู้มอบสิทธิ์ FK
        string HN_ผู้ป่วยที่มีสิทธิ์ "logical ref"
        string ขอบเขตสิทธิ์
        string สถานะสิทธิ์
        datetime เวลาที่มอบสิทธิ์
        string ผู้เพิกถอนสิทธิ์ FK "nullable"
        datetime เวลาที่เพิกถอน "nullable"
    }
    NCD_GROUP {
        string รหัสกลุ่มโรค PK
        string ชื่อกลุ่มโรค
        string ช่วงรหัสICD10
    }
    CLINICAL_CRITERIA {
        string รหัสเกณฑ์ PK
        string กลุ่มโรคNCDs FK
        string พารามิเตอร์lab
        string ตัวดำเนินการเปรียบเทียบ
        number ค่าthreshold
        string หน่วย
        string ชื่อโรคแทรกซ้อนที่เกี่ยวข้อง
        string สถานะการรับรอง
        string ผู้รับรอง FK "nullable"
        datetime เวลาที่รับรอง "nullable"
        datetime เวลาที่ปรับปรุงล่าสุด
    }
    AUDIT_LOG_ENTRY {
        string รหัสรายการlog PK
        string HN_ผู้ป่วยที่ถูกเข้าถึง "logical ref"
        string ผู้ใช้ที่เข้าถึง FK
        datetime เวลาที่เข้าถึง
        string ผลลัพธ์
        string เหตุผล "nullable"
    }
    PATIENT {
        string HN PK "external, read-only"
        string ชื่อสกุล "external, read-only"
        number อายุ "external, read-only"
    }
    VISIT {
        string รหัสvisit PK "external, read-only"
        string ผู้ป่วย FK "external, read-only"
        datetime วันที่เข้ารับบริการ "external, read-only"
        boolean มีผลlabแนบหรือไม่ "external, read-only"
    }
    LAB_RESULT {
        string รหัสผลตรวจ PK "external, read-only"
        string visit FK "external, read-only"
        string ชื่อพารามิเตอร์ที่ตรวจ "external, read-only"
        number ค่าที่ตรวจได้ "external, read-only"
        string หน่วย "external, read-only"
        number ค่าอ้างอิงต่ำสุด "nullable, external"
        number ค่าอ้างอิงสูงสุด "nullable, external"
    }
    RISK_ASSESSMENT_RESULT {
        string visitที่วิเคราะห์ FK "not persisted by default"
        string เกณฑ์ที่ใช้เปรียบเทียบ FK
        string สถานะผล
        number ค่าผลlabที่เป็นสาเหตุ "nullable"
        string ชื่อโรคแทรกซ้อนที่เกี่ยวข้อง "nullable"
    }
```

หมายเหตุ diagram: เส้นเชื่อม PATIENT↔PATIENT_ACCESS_GRANT และ PATIENT↔AUDIT_LOG_ENTRY เป็นการ
อ้างอิงเชิง logical ด้วยค่า HN เท่านั้น (PATIENT อยู่ในฐานข้อมูล HOSXP ภายนอก ส่วนอีกสอง entity
อยู่ใน Application Data Store ของระบบนี้เอง) **ไม่ใช่ foreign key ข้ามระบบจริงในทางเทคนิค**
เพราะทั้งสองระบบไม่ได้ใช้ฐานข้อมูลเดียวกัน

## 6. Business Rules ที่กระทบโครงสร้างข้อมูล

- **สถานะเกณฑ์เริ่มต้นต้องเป็น "รอรับรอง" เสมอ** ([[../../01-requirements/backlog|NFR-04]]):
  ClinicalCriteria ที่ถูกสร้างใหม่หรือปรับปรุงผ่าน
  [[api-spec#OP-09 กำหนด/ปรับปรุงเกณฑ์ทางคลินิก|OP-09]] ต้องมี attribute "สถานะการรับรอง" ตั้งต้น/
  รีเซ็ตเป็น "รอรับรอง" เสมอ ไม่มีทางลัดให้ข้ามไปเป็น "รับรองแล้ว" ได้โดยตรงจากการแก้ไข — ต้องผ่าน
  [[api-spec#OP-10 รับรองเกณฑ์ทางคลินิก|OP-10]] เท่านั้น ป้องกันการแจ้งเตือนที่คลาดเคลื่อนจากเกณฑ์
  ที่ยังไม่ผ่านการทบทวน
- **เกณฑ์ต้องมี "เวลาที่ปรับปรุงล่าสุด" กำกับเสมอ** (คล้าย pattern price-snapshot): เนื่องจาก
  ClinicalCriteria อาจถูกปรับปรุงภายหลังจากที่เคยรับรองแล้ว การวิเคราะห์ความเสี่ยง
  ([[api-spec#OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit|OP-07]]) ต้องใช้ค่า threshold ของเกณฑ์
  ณ ขณะที่นำไปเปรียบเทียบจริง หากในอนาคตมีความต้องการเก็บประวัติผลวิเคราะห์ย้อนหลัง (ปัจจุบัน
  RiskAssessmentResult เป็นผลคำนวณชั่วคราว ไม่ persist) ต้องพิจารณาบันทึกค่า threshold ที่ใช้จริง
  แยกไว้ในผลลัพธ์นั้น แทนการอ้างอิงกลับไปยัง ClinicalCriteria ปัจจุบันเพียงอย่างเดียว เพื่อไม่ให้
  ผลย้อนหลังคลาดเคลื่อนหากเกณฑ์ถูกแก้ไขในภายหลัง
- **"ข้อมูลไม่เพียงพอสำหรับประเมิน" ต้องเป็นค่าที่แยกออกจาก "ไม่เข้าเกณฑ์" อย่างเด็ดขาด**
  ([[../../01-requirements/backlog|FR-15]]): attribute "สถานะผล" ของ RiskAssessmentResult ต้องมี
  ทั้ง 3 ค่าแยกกันชัดเจน (เข้าเกณฑ์ความเสี่ยง / ไม่เข้าเกณฑ์ / ข้อมูลไม่เพียงพอสำหรับประเมิน) ห้ามมี
  logic ใดแปลง "ข้อมูลไม่เพียงพอ" ให้กลายเป็นค่าเดียวกับ "ไม่เข้าเกณฑ์" (ซึ่งเท่ากับ default เป็น
  ไม่เสี่ยง ที่ FR-15 ห้ามไว้ชัดเจน) — และเกณฑ์ที่ขาดข้อมูลนั้นต้อง**ไม่กระทบ**สถานะผลของเกณฑ์อื่นที่
  มีข้อมูลครบของ visit เดียวกัน (แต่ละ RiskAssessmentResult ผูกกับ ClinicalCriteria รายการเดียวเสมอ
  ทำให้แต่ละเกณฑ์มีสถานะผลอิสระจากกันโดยธรรมชาติของโครงสร้างนี้)
- **"ถูกเพิกถอน" เป็นสถานะสุดท้ายของ PatientAccessGrant ห้าม reactivate**
  ([[../../01-requirements/backlog|NFR-02]]): เมื่อ attribute "สถานะสิทธิ์" ถูกเปลี่ยนเป็น
  "ถูกเพิกถอน" ผ่าน [[api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-14]] แล้ว ไม่มี operation
  ใดใน [[api-spec]] ที่เปลี่ยนกลับเป็น "มีผลใช้งาน" ได้อีก ต้องสร้างรายการ PatientAccessGrant ใหม่ผ่าน
  [[api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]] แทนหากต้องการมอบสิทธิ์ให้อีกครั้ง (ตรงกับ state
  diagram ใน [[detailed-design/access-control-audit-log#3. State Diagram — PatientAccessGrant.สถานะสิทธิ์|detailed-design/access-control-audit-log.md § 3]])
- **HN คือ natural key เดียวที่เชื่อมข้อมูลฝั่งระบบนี้กับฝั่ง HOSXP**: PatientAccessGrant และ
  AuditLogEntry อ้างอิง Patient ด้วยค่า HN แทนการมี foreign key ทางเทคนิค เพราะ Patient อยู่นอกการ
  ควบคุมของระบบนี้ (NFR-01) — ทุก operation ที่ต้องใช้ข้อมูลผู้ป่วยจึงต้องส่งผ่านค่า HN เป็นพารามิเตอร์
  หลักเสมอ (ดู [[api-spec]])
- **ห้ามมี operation ใดเขียน/แก้ไข/ลบ entity ในกลุ่ม B (Patient, Visit, LabResult)**
  ([[../../01-requirements/backlog|NFR-01]]): entity กลุ่มนี้ปรากฏใน [[api-spec]] เฉพาะในฐานะ
  output ของ operation ประเภทอ่านเท่านั้น ไม่มี operation "สร้าง/แก้ไข/ลบ" ผู้ป่วย/visit/ผล lab
  ในเอกสารนี้เลย

## 7. ประเด็นรอตัดสินใจ

**อัปเดตเมื่อ 2026-09-08**: 2 รายการแรกด้านล่างได้รับการตัดสินใจแล้วผ่าน [[technology-stack]]
(สัมภาษณ์ผู้ใช้จริงเมื่อ 2026-09-07) — ไม่ใช่ประเด็นที่ยังรออีกต่อไป:

| รายการเดิม | คำตอบที่ได้ |
|---|---|
| Database engine / รูปแบบการจัดเก็บของ Application Data Store และวิธีเชื่อมต่อ/ไดรเวอร์เชื่อมต่อฐานข้อมูล HOSXP แบบ read-only | **Cloud Firestore** (NoSQL document store, managed) สำหรับ Application Data Store + driver **`mysql2`** (รองรับทั้ง MySQL/MariaDB) สำหรับเชื่อมต่อ HOSXP ([[technology-stack]] § 2.4, § 2.5) |
| กลไก session/token ของ LoginSession (รูปแบบ session, อายุ session, การจัดเก็บ) | **Firebase Authentication** + custom provider สำหรับ Provider ID/HOSXP ที่ไม่ใช่ built-in provider ([[technology-stack]] § 2.7) |

รายการต่อไปนี้**ยังไม่ตัดสินใจ** และ**ไม่ใช่ประเด็นที่ขึ้นกับ [[technology-stack]]** (ยืนยันแล้วที่
[[technology-stack]] § 3 — เป็นการตัดสินใจเชิงข้อมูล/requirement ที่ต้องผ่าน `detailed-design`/
`requirement-writer` แทน):

- **รูปแบบที่แน่นอนของ "ขอบเขตสิทธิ์" ใน PatientAccessGrant**: เป็นสิทธิ์ระดับรายผู้ป่วยทีละคน
  หรือสิทธิ์ระดับคลินิก/แผนกที่ครอบคลุมผู้ป่วยหลายคนพร้อมกัน — สเปกระบุเพียงว่า "จำกัดสิทธิ์การเข้าถึง
  ข้อมูลผู้ป่วยรายบุคคล" ([[../../01-requirements/backlog|NFR-02]]) แต่ไม่ได้ลงรายละเอียดโมเดลสิทธิ์
  ที่แน่นอน ต้องออกแบบเพิ่มเติมในชั้น detailed-design เมื่อมีความชัดเจนมากขึ้น
- **ว่า RiskAssessmentResult จำเป็นต้อง persist ถาวรหรือไม่**: ปัจจุบันสเปกไม่ได้ระบุความต้องการ
  ดูประวัติผลวิเคราะห์ย้อนหลัง (ต่างจาก AuditLogEntry ที่ต้อง persist ตาม NFR-05 ชัดเจน) — ถ้ามี
  ความต้องการนี้เกิดขึ้นในอนาคต ต้องเพิ่ม FR ใหม่ผ่าน `requirement-writer` ก่อน แล้วจึงออกแบบการ
  persist entity นี้เพิ่มเติม

รายการต่อไปนี้**ตอบแล้ว** (ไม่ใช่ประเด็นเชิง tech stack เช่นกัน — เป็นการยืนยันนโยบายเชิงข้อมูล/
ความปลอดภัยโดยตรงกับผู้ใช้ผ่าน `AskUserQuestion` เมื่อ 2026-08-28 ก่อนหน้ารอบนี้):

- **RBAC ระดับที่ละเอียดกว่า role เดียว "แพทย์/พยาบาลคลินิก NCD"**: สเปกไม่ได้แยกสิทธิ์ "ผู้รับรอง
  เกณฑ์" ([[../feature-list#4. เกณฑ์ทางคลินิกสำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs|ฟีเจอร์ 4]])
  ออกจากผู้ใช้ทั่วไปอย่างเป็นทางการในระดับ FR/NFR ปัจจุบัน entity User จึงไม่มี attribute แยกสิทธิ์นี้
  ออกมาต่างหาก — ด้วยเหตุผลเดียวกันนี้ [[api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]]/
  [[api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-13]]/
  [[api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-14]] (เพิ่มเข้ามาเมื่อ 2026-08-26 เพื่อปิดช่องว่าง
  ที่ [[nfr-review#NFR-02 — ไม่มี operation กำหนด/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|nfr-review.md § NFR-02]]
  ตรวจพบ) จึงถูกออกแบบให้เรียกได้โดยผู้ใช้บทบาท "แพทย์/พยาบาลคลินิก NCD" คนใดก็ได้เท่ากัน
  (self-service ระหว่างเพื่อนร่วมงาน ไม่มี approval workflow หรือ hierarchy พิเศษ) — เลือกให้สอดคล้องกับ
  pattern เดียวกับ OP-09/OP-10 เนื่องจากสเปกต้นทางไม่ได้ระบุกลไกการมอบสิทธิ์หรือ role "ผู้ดูแลระบบ" ไว้
  — **ผู้ใช้ยืนยันแล้วเมื่อ 2026-08-28 ผ่าน `AskUserQuestion` จริงในเทรดหลักว่าใช้ self-service ตามนี้
  (ไม่ใช้ approval workflow)** หากในอนาคตต้องการ workflow ที่รัดกุมกว่านี้ (เช่น ต้องมีการอนุมัติจาก
  บุคคลอื่นก่อนมีผล, ผูกสิทธิ์กับข้อมูลผู้ดูแลผู้ป่วยจริงใน HOSXP) จะต้องพิจารณาเพิ่ม FR/NFR ใหม่ผ่าน
  `requirement-writer` ก่อน แล้วจึงออกแบบ role/operation เพิ่มเติม

## เอกสารอ้างอิง

- [[api-spec]] — สัญญาการทำงาน (operation contract) ที่ใช้ field/attribute ตามที่นิยามในเอกสารนี้
- [[../architecture]] — ที่มาของ component/data flow ที่กำหนดขอบเขตเจ้าของข้อมูลแต่ละกลุ่ม
- [[../feature-list]], [[../user-journey]] — ที่มาของฟีเจอร์/ขั้นตอนที่แปลงเป็น entity ในเอกสารนี้
- [[../../01-requirements/backlog]] — ที่มาของรหัส FR/NFR ทั้งหมดที่ใช้ mapping
- [[../../01-requirements/01-spec/20260822-01-ncd-visit-history-complication-risk-hosxp]] — เอกสาร spec ต้นทาง
- [[../../03-testing/01-test-plan/acceptance-criteria]] — เกณฑ์ยอมรับที่ให้รายละเอียด edge case ประกอบการออกแบบ entity นี้
- [[nfr-review]] — รายงานตรวจสอบ NFR ที่ตรวจพบช่องว่าง NFR-02 ซึ่งเป็นที่มาของ attribute ผู้มอบสิทธิ์/ผู้เพิกถอนสิทธิ์
- [[detailed-design/access-control-audit-log]] — บันทึกช่องว่างเดียวกันไว้ก่อนหน้าใน § 3 State Diagram
- [[technology-stack]] — จุดที่จะกำหนดรายละเอียดเชิงเทคนิคที่ระบุไว้ใน [[#ประเด็นรอตัดสินใจ]]
- [[detailed-design/firestore-data-model]] — โครงสร้าง collection/document จริงของ Cloud Firestore
  ที่แปลงมาจาก entity กลุ่ม A ในเอกสารนี้ (composite index, denormalization strategy, document ID)
