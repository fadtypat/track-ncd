# Detailed Design: วิเคราะห์และแจ้งเตือนความเสี่ยงโรคแทรกซ้อนอัตโนมัติ

การออกแบบระดับ component ของ
[[../../feature-list#5. วิเคราะห์และแจ้งเตือนความเสี่ยงโรคแทรกซ้อนอัตโนมัติ|ฟีเจอร์ 5]] แปลงจาก
[[../api-spec#OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit|OP-07]] ใน [[../api-spec|api-spec.md]]
อ้างอิง entity จาก [[../db-spec|db-spec.md]] และ flow จาก
[[../../user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|Journey 1]]
ขั้นตอนที่ 11-13 ตรงกับ test case ใน
[[../../../03-testing/01-test-plan/test-cases/complication-risk-analysis|test-cases/complication-risk-analysis.md]]

> **แก้ไขเมื่อ 2026-09-13 (FR-20)**: [[../api-spec#OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit|api-spec.md § OP-07]]
> เพิ่มบทบาท **ผู้ดูแลระบบ (admin, superuser)** เป็นผู้เรียกได้เพิ่มเติมเทียบเท่าแพทย์/พยาบาล ไม่กระทบ
> กฎการวิเคราะห์ความเสี่ยงในเอกสารนี้แต่อย่างใด — รายละเอียดการตรวจสอบสิทธิ์ก่อนถึงฟีเจอร์นี้ (OP-04
> ซึ่งเลิกตรวจสอบ PatientAccessGrant แล้ว) ดู [[access-control-audit-log]]

## 1. Sequence Diagram

Precondition: [[visit-history-lab-trend|OP-06 สำเร็จแล้ว]] (มีรหัส visit และผล lab ของ visit ที่จะวิเคราะห์)

```mermaid
sequenceDiagram
    actor User as แพทย์/พยาบาล หรือ<br/>ผู้ดูแลระบบ (admin, superuser — FR-20)
    participant Client as ฝั่งไคลเอนต์ (Client)
    participant Engine as Risk Analysis Engine<br/>(OP-07)
    participant AppDB as Application Data Store<br/>tech: Cloud Firestore

    Client->>Engine: OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit (HN, รหัส visit)
    Engine->>AppDB: อ่าน ClinicalCriteria เฉพาะสถานะ "รับรองแล้ว"<br/>ที่เกี่ยวข้องกับกลุ่มโรค NCDs ของผู้ป่วยรายนี้ (NFR-04)
    AppDB-->>Engine: รายการ ClinicalCriteria ที่รับรองแล้ว (0..N รายการ)

    loop ต่อแต่ละ ClinicalCriteria ที่รับรองแล้ว
        Engine->>Engine: ตรวจสอบว่า visit มีค่าผล lab ตาม "พารามิเตอร์ผล lab ที่ใช้เปรียบเทียบ" หรือไม่
        alt visit ไม่มีค่าผล lab (parameter) ที่เกณฑ์นี้ต้องการ
            Engine->>Engine: สร้าง RiskAssessmentResult สถานะ = "ข้อมูลไม่เพียงพอสำหรับประเมิน" (FR-15)<br/>ห้าม default เป็น "ไม่เข้าเกณฑ์" ไม่กระทบเกณฑ์อื่น
        else visit มีค่าผล lab ครบ
            Engine->>Engine: เทียบค่าผล lab กับ threshold ด้วยตัวดำเนินการเปรียบเทียบที่กำหนด (FR-08)
            alt เข้าเกณฑ์ threshold
                Engine->>Engine: สร้าง RiskAssessmentResult สถานะ = "เข้าเกณฑ์ความเสี่ยง"<br/>พร้อมค่าผล lab ที่เป็นสาเหตุ + ชื่อโรคแทรกซ้อนที่เกี่ยวข้อง (FR-09)
            else ไม่เข้าเกณฑ์
                Engine->>Engine: สร้าง RiskAssessmentResult สถานะ = "ไม่เข้าเกณฑ์"
            end
        end
    end

    Engine-->>Client: รายการ RiskAssessmentResult (หนึ่งรายการต่อหนึ่งเกณฑ์ที่เกี่ยวข้อง)
    alt มีอย่างน้อยหนึ่งรายการ "เข้าเกณฑ์ความเสี่ยง"
        Client-->>User: แสดง flag/สัญลักษณ์เตือนที่ชัดเจน พร้อมค่า lab ที่เป็นสาเหตุและชื่อโรคแทรกซ้อน (FR-09)
    else ไม่มีรายการ "เข้าเกณฑ์ความเสี่ยง" เลย (จากเกณฑ์ที่มีข้อมูลครบ)
        Client-->>User: ไม่แสดงคำเตือน เนื่องจากค่าผล lab อยู่ในเกณฑ์ปกติ
    end
    Note over Client,User: สถานะ "ข้อมูลไม่เพียงพอสำหรับประเมิน" (ถ้ามี) แสดงคู่กันเสมอ<br/>ไม่ถูกรวม/ตีความเป็น "ไม่เข้าเกณฑ์"
```

## 2. Operation ↔ Entity ที่กระทบ

| ลำดับ | Operation/ขั้นตอนย่อย | Entity ที่กระทบ | ชนิดผลกระทบ | เงื่อนไข/ลำดับก่อน-หลัง |
|---|---|---|---|---|
| 1 | [[../api-spec#OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit\|OP-07]] | [[../db-spec#2.5 ClinicalCriteria (เกณฑ์ทางคลินิก)\|ClinicalCriteria]] | อ่าน (เฉพาะสถานะ "รับรองแล้ว" เท่านั้น) | ต้องกรองสถานะ "รับรองแล้ว" ก่อนเสมอ ([[../../../01-requirements/backlog\|NFR-04]]) — ห้ามอ่านเกณฑ์สถานะ "รอรับรอง" มาใช้ |
| 2 | OP-07 | [[../db-spec#3.3 LabResult (ผลตรวจทางห้องปฏิบัติการ)\|LabResult]] (กลุ่ม B, ภายนอก, ได้จาก [[visit-history-lab-trend\|OP-06]] แล้ว) | อ่าน (เปรียบเทียบค่า) | ต้องมี visit ที่ผ่าน OP-06 มาก่อนเสมอ (Input "รหัส visit" มาจากผลลัพธ์ OP-06) |
| 3 | OP-07 | [[../db-spec#4.1 RiskAssessmentResult (ผลการวิเคราะห์ความเสี่ยง)\|RiskAssessmentResult]] | คำนวณสด (ไม่ persist ถาวร) | สร้างหนึ่งรายการต่อหนึ่ง ClinicalCriteria ที่เกี่ยวข้องกับกลุ่มโรค NCDs ของผู้ป่วย |

## 3. State Diagram — การกำหนดสถานะผลของ RiskAssessmentResult ต่อหนึ่งเกณฑ์

หมายเหตุ: RiskAssessmentResult ไม่ใช่ entity ที่ persist และไม่มีการเปลี่ยนสถานะข้ามเวลา
(คำนวณสดครั้งเดียวต่อการเรียก OP-07) แผนภาพนี้แสดง **กระบวนการตัดสินใจ** ที่กำหนดค่า "สถานะผล"
สุดท้ายของแต่ละเกณฑ์ ไม่ใช่ lifecycle ของ entity ที่ persist

```mermaid
stateDiagram-v2
    [*] --> ตรวจสอบข้อมูลครบหรือไม่ : ต่อหนึ่ง ClinicalCriteria ที่รับรองแล้ว
    ตรวจสอบข้อมูลครบหรือไม่ --> ข้อมูลไม่เพียงพอสำหรับประเมิน : visit ไม่มีค่าผล lab (parameter) ที่เกณฑ์ต้องการ (FR-15)
    ตรวจสอบข้อมูลครบหรือไม่ --> เปรียบเทียบthreshold : visit มีค่าผล lab ครบ
    เปรียบเทียบthreshold --> เข้าเกณฑ์ความเสี่ยง : ค่าผล lab เข้าเงื่อนไข threshold (FR-09)
    เปรียบเทียบthreshold --> ไม่เข้าเกณฑ์ : ค่าผล lab ไม่เข้าเงื่อนไข threshold
    ข้อมูลไม่เพียงพอสำหรับประเมิน --> [*]
    เข้าเกณฑ์ความเสี่ยง --> [*]
    ไม่เข้าเกณฑ์ --> [*]
```

**กฎสำคัญ**: เกณฑ์แต่ละรายการมี RiskAssessmentResult อิสระของตัวเอง (ผูกกับ ClinicalCriteria รายการ
เดียวเสมอ) ดังนั้นเกณฑ์ที่ได้ "ข้อมูลไม่เพียงพอสำหรับประเมิน" จะ**ไม่กระทบ**สถานะผลของเกณฑ์อื่นที่มี
ข้อมูลครบของ visit เดียวกัน ([[../db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล|db-spec.md § Business Rules]])

## 4. Edge Case และวิธีจัดการ

| Edge Case | อ้างอิง | วิธีจัดการ |
|---|---|---|
| visit ที่กำลังวิเคราะห์ไม่มีค่าผล lab ที่จำเป็นสำหรับเกณฑ์บางรายการ | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-15 (สูง) — แจ้งสถานะ "ข้อมูลไม่เพียงพอ" เมื่อผล lab ขาดค่าที่จำเป็นต่อบางเกณฑ์วิเคราะห์\|acceptance-criteria.md § FR-15 AC-1]] | ข้ามเฉพาะเกณฑ์นั้น ทำเครื่องหมายสถานะผล = "ข้อมูลไม่เพียงพอสำหรับประเมิน" **ห้าม default เป็น "ไม่เข้าเกณฑ์"** |
| เกณฑ์ที่ขาดข้อมูลต้องไม่กระทบเกณฑ์อื่นของ visit เดียวกัน | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-15 (สูง) — แจ้งสถานะ "ข้อมูลไม่เพียงพอ" เมื่อผล lab ขาดค่าที่จำเป็นต่อบางเกณฑ์วิเคราะห์\|acceptance-criteria.md § FR-15 AC-2]] | ประเมินเกณฑ์อื่นที่มีข้อมูลครบตามปกติ (RiskAssessmentResult แยกอิสระต่อเกณฑ์) หน้าจอแสดงทั้ง "ข้อมูลไม่เพียงพอ" และ flag ความเสี่ยง/ปกติพร้อมกันได้ |
| ไม่มีเกณฑ์ที่รับรองแล้วเลยสำหรับกลุ่มโรคของผู้ป่วยรายนั้น | [[../api-spec#OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit\|api-spec.md § OP-07 กรณี error]] | ได้รายการผลว่างเปล่า/ไม่พบความเสี่ยง — **ไม่ใช่ error state** ตามที่ api-spec ระบุไว้ชัดเจน |
| ต้องใช้เฉพาะเกณฑ์สถานะ "รับรองแล้ว" | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-04 (สูง) — Reliability/Data Accuracy: เกณฑ์คลินิกต้องผ่านการรับรองจากบุคลากรทางการแพทย์\|acceptance-criteria.md § NFR-04 AC-1]] | ห้ามใช้เกณฑ์สถานะ "รอรับรอง" ไปวิเคราะห์ผู้ป่วยจริงเด็ดขาด (ดู [[clinical-risk-criteria]] สำหรับ lifecycle ของสถานะเกณฑ์) |

## เอกสารอ้างอิง

- [[../api-spec#OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit|api-spec.md § OP-07]]
- [[../db-spec#4.1 RiskAssessmentResult (ผลการวิเคราะห์ความเสี่ยง)|db-spec.md § RiskAssessmentResult]],
  [[../db-spec#2.5 ClinicalCriteria (เกณฑ์ทางคลินิก)|db-spec.md § ClinicalCriteria]],
  [[../db-spec#3.3 LabResult (ผลตรวจทางห้องปฏิบัติการ)|db-spec.md § LabResult]]
- [[../../feature-list#5. วิเคราะห์และแจ้งเตือนความเสี่ยงโรคแทรกซ้อนอัตโนมัติ|feature-list.md § ฟีเจอร์ 5]]
- [[../../user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|user-journey.md § Journey 1]]
- [[../../../03-testing/01-test-plan/test-cases/complication-risk-analysis|test-cases/complication-risk-analysis.md]]
- [[visit-history-lab-trend]] — แหล่ง input ผล lab ของฟีเจอร์นี้ (ฟีเจอร์ 3)
- [[clinical-risk-criteria]] — lifecycle ของเกณฑ์ที่ฟีเจอร์นี้นำไปใช้ (ฟีเจอร์ 4)
- [[../technology-stack]] — ผลการตัดสินใจ technology stack ที่เอกสารนี้อ้างอิงชื่อ stack จริง (Cloud Firestore)
- [[firestore-data-model]] — โครงสร้าง collection `clinicalCriteria` ใน Cloud Firestore ที่ OP-07
  อ่านมาใช้วิเคราะห์ (RiskAssessmentResult เองไม่มี collection เพราะไม่ persist)
