# Detailed Design: เกณฑ์ทางคลินิกสำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs

การออกแบบระดับ component ของ
[[../../feature-list#4. เกณฑ์ทางคลินิกสำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs|ฟีเจอร์ 4]] แปลงจาก
[[../api-spec#OP-08 ดึงรายการเกณฑ์ทางคลินิกเพื่อทบทวน|OP-08]],
[[../api-spec#OP-09 กำหนด/ปรับปรุงเกณฑ์ทางคลินิก|OP-09]],
[[../api-spec#OP-10 รับรองเกณฑ์ทางคลินิก|OP-10]] ใน [[../api-spec|api-spec.md]] อ้างอิง entity จาก
[[../db-spec|db-spec.md]] และ flow จาก
[[../../user-journey#Journey 2: บุคลากรทางการแพทย์ทบทวนและรับรองเกณฑ์ความเสี่ยงโรคแทรกซ้อน NCDs|Journey 2]]
ตรงกับ test case ใน
[[../../../03-testing/01-test-plan/test-cases/clinical-risk-criteria|test-cases/clinical-risk-criteria.md]]

> **แก้ไขเมื่อ 2026-09-13 (FR-20)**: [[../api-spec#OP-08 ดึงรายการเกณฑ์ทางคลินิกเพื่อทบทวน|api-spec.md § OP-08]]–
> [[../api-spec#OP-10 รับรองเกณฑ์ทางคลินิก|OP-10]] เพิ่มบทบาท **ผู้ดูแลระบบ (admin, superuser)** เป็น
> ผู้เรียกได้เพิ่มเติม — เป็นสิทธิ์ระดับหน้าจอ/ระบบเท่านั้น ([[../../feature-list#9. สิทธิ์การเข้าถึงระบบแบบ Superuser ของผู้ดูแลระบบ (admin)|feature-list.md § ฟีเจอร์ 9]])
> **ไม่เปลี่ยนกฎการรับรองเกณฑ์ตาม NFR-04** — ไม่ว่าใครจะเป็นผู้เปิดหน้าจอนี้ การรับรองเกณฑ์ (OP-10)
> ยังคงต้องผ่านการพิจารณาของบุคลากรทางการแพทย์ที่มีความรู้เฉพาะทางเหมือนเดิมทุกประการ sequence diagram
> ด้านล่างจึงปรับเฉพาะ actor ให้ครอบคลุมทั้งสองบทบาท ไม่แก้ไข business rule ใดๆ

## 1. Sequence Diagram

```mermaid
sequenceDiagram
    actor Staff as แพทย์/พยาบาลคลินิก NCD (ผู้รับรองเกณฑ์) หรือ<br/>ผู้ดูแลระบบ (admin, superuser — FR-20, สิทธิ์ระดับหน้าจอเท่านั้น)
    participant Client as ฝั่งไคลเอนต์ (Client)<br/>หน้าจอจัดการเกณฑ์
    participant Criteria as Clinical Criteria Management<br/>(OP-08/09/10)
    participant AppDB as Application Data Store<br/>tech: Cloud Firestore

    Staff->>Client: เปิดหน้าจอกำหนด/ทบทวนเกณฑ์กลุ่มโรค NCDs (FR-07)
    Client->>Criteria: OP-08 ดึงรายการเกณฑ์ทางคลินิกเพื่อทบทวน
    Criteria->>AppDB: อ่าน ClinicalCriteria ทั้งหมดทุกสถานะ
    AppDB-->>Criteria: รายการ ClinicalCriteria พร้อมสถานะการรับรอง
    Criteria-->>Client: รายการเกณฑ์ (รอรับรอง/รับรองแล้ว)
    Client-->>Staff: แสดงภาพรวมเกณฑ์ทุกกลุ่มโรค NCDs (6 กลุ่ม)

    Staff->>Client: กำหนด/ปรับปรุงเกณฑ์ threshold ของกลุ่มโรคหนึ่ง (FR-07)
    Client->>Criteria: OP-09 กำหนด/ปรับปรุงเกณฑ์ทางคลินิก
    Criteria->>AppDB: สร้าง/ปรับปรุง ClinicalCriteria<br/>ตั้ง/รีเซ็ตสถานะการรับรอง = "รอรับรอง" เสมอ
    AppDB-->>Criteria: ClinicalCriteria ที่บันทึกแล้ว
    Criteria-->>Client: ยืนยันบันทึกสำเร็จ (สถานะ = รอรับรอง)

    Staff->>Client: ทบทวนเกณฑ์ตามหลักคลินิก (NFR-04)
    Client->>Criteria: OP-10 รับรองเกณฑ์ทางคลินิก (รหัสเกณฑ์, ผลการทบทวน)

    alt ผลการทบทวน = ไม่ผ่าน
        Criteria->>AppDB: สถานะยังคง "รอรับรอง" (ไม่เปลี่ยนแปลง)
        Criteria-->>Client: ต้องระบุ "ข้อเสนอแนะ" (จำเป็นเมื่อไม่ผ่าน)
        Client-->>Staff: แสดงข้อเสนอแนะ ให้กลับไปปรับปรุงผ่าน OP-09
        Note over Staff,AppDB: วนกลับไป OP-09 → OP-10 จนกว่าจะผ่านการรับรอง
    else ผลการทบทวน = ผ่าน
        Criteria->>AppDB: สถานะ = "รับรองแล้ว" พร้อม "ผู้รับรอง" และ "เวลาที่รับรอง"
        AppDB-->>Criteria: ClinicalCriteria ที่อัปเดตแล้ว
        Criteria-->>Client: รับรองสำเร็จ
        Client-->>Staff: แสดงสถานะ "รับรองแล้ว"
    end

    Note over AppDB: เฉพาะเกณฑ์สถานะ "รับรองแล้ว" เท่านั้นที่ OP-07 นำไปใช้วิเคราะห์ความเสี่ยงจริง<br/>(ดู [[complication-risk-analysis]], NFR-04)
```

## 2. Operation ↔ Entity ที่กระทบ

| ลำดับ | Operation | Entity ที่กระทบ | ชนิดผลกระทบ | เงื่อนไข/ลำดับก่อน-หลัง |
|---|---|---|---|---|
| 1 | [[../api-spec#OP-08 ดึงรายการเกณฑ์ทางคลินิกเพื่อทบทวน\|OP-08]] | [[../db-spec#2.5 ClinicalCriteria (เกณฑ์ทางคลินิก)\|ClinicalCriteria]] | อ่าน (ทุกสถานะ) | ไม่มีเงื่อนไขก่อนหลัง เรียกได้อิสระ |
| 2 | [[../api-spec#OP-09 กำหนด/ปรับปรุงเกณฑ์ทางคลินิก\|OP-09]] | ClinicalCriteria | สร้าง/แก้ไข | สถานะการรับรองต้องถูกตั้ง/รีเซ็ตเป็น "รอรับรอง" เสมอ ไม่ว่าก่อนหน้าจะเป็นสถานะใด ([[../db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล\|db-spec.md § Business Rules]]) |
| 2 | OP-09 | [[../db-spec#2.4 NCDGroup (กลุ่มโรค NCDs)\|NCDGroup]] | อ่าน (อ้างอิง) | ClinicalCriteria ต้องอ้างอิง NCDGroup ที่มีอยู่จริง (1 ใน 6 กลุ่ม) |
| 3 | [[../api-spec#OP-10 รับรองเกณฑ์ทางคลินิก\|OP-10]] | ClinicalCriteria | แก้ไข (สถานะการรับรอง) | เรียกต่อจาก OP-09 เท่านั้น (ต้องมีเกณฑ์อยู่ก่อนจึงรับรองได้); ต้องผ่าน OP-09 ใหม่ก่อนเสมอหากผลทบทวน = ไม่ผ่าน |
| 3 | OP-10 (เมื่อผ่าน) | [[../db-spec#2.1 User (ผู้ใช้ระบบ)\|User]] | อ่าน (อ้างอิงเป็น "ผู้รับรอง") | บันทึกผู้ใช้ปัจจุบันเป็น "ผู้รับรอง" ของ ClinicalCriteria |

## 3. State Diagram — ClinicalCriteria.สถานะการรับรอง

```mermaid
stateDiagram-v2
    [*] --> รอรับรอง : OP-09 สร้างเกณฑ์ใหม่ (ค่าเริ่มต้นเสมอ)
    รอรับรอง --> รอรับรอง : OP-09 ปรับปรุงเกณฑ์เดิม (รีเซ็ตเสมอ)<br/>หรือ OP-10 ผลทบทวน = ไม่ผ่าน (สถานะไม่เปลี่ยน)
    รอรับรอง --> รับรองแล้ว : OP-10 ผลทบทวน = ผ่าน<br/>(บันทึกผู้รับรอง + เวลาที่รับรอง)
    รับรองแล้ว --> รอรับรอง : OP-09 ปรับปรุงเกณฑ์ที่เคยรับรองแล้ว<br/>(รีเซ็ตเสมอ — ไม่มีทางลัดคงสถานะ "รับรองแล้ว" ไว้)
```

**กฎสำคัญ** ([[../db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล|db-spec.md § Business Rules]]):
ไม่มีทางลัดให้เกณฑ์ที่เพิ่งสร้าง/แก้ไขกลายเป็น "รับรองแล้ว" ได้โดยตรงจาก OP-09 — ต้องผ่าน OP-10 เท่านั้น
เพื่อป้องกันการแจ้งเตือนที่คลาดเคลื่อนจากเกณฑ์ที่ยังไม่ผ่านการทบทวน

## 4. Edge Case และวิธีจัดการ

| Edge Case | อ้างอิง | วิธีจัดการ |
|---|---|---|
| ปรับปรุงเกณฑ์ที่เคยรับรองแล้ว | [[../db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล\|db-spec.md § Business Rules]] | สถานะต้องถูกรีเซ็ตกลับเป็น "รอรับรอง" เสมอ แม้ก่อนหน้าจะเป็น "รับรองแล้ว" — ต้องรับรองใหม่ก่อนจึงจะถูกนำไปใช้ใน OP-07 ได้อีกครั้ง |
| ผลการทบทวน = "ไม่ผ่าน" | [[../api-spec#OP-10 รับรองเกณฑ์ทางคลินิก\|api-spec.md § OP-10]] | ต้องระบุ "ข้อเสนอแนะ" เสมอ (จำเป็นเมื่อผลการทบทวน = ไม่ผ่าน) สถานะยังคง "รอรับรอง" ส่งกลับไปให้ปรับปรุงผ่าน OP-09 ตามข้อเสนอแนะ แล้ววนกลับมาทบทวนอีกครั้ง ([[../../../03-testing/01-test-plan/acceptance-criteria#FR-07 (สูง) — กำหนดกลุ่มโรค NCDs และเกณฑ์ค่า lab สำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน\|acceptance-criteria.md § FR-07 AC-2]]) |
| เกณฑ์ที่ยังไม่ผ่านการรับรอง ("รอรับรอง") | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-04 (สูง) — Reliability/Data Accuracy: เกณฑ์คลินิกต้องผ่านการรับรองจากบุคลากรทางการแพทย์\|acceptance-criteria.md § NFR-04 AC-1]] | [[complication-risk-analysis\|OP-07]] ต้อง**ไม่**นำเกณฑ์นี้ไปใช้วิเคราะห์ผู้ป่วยจริงเด็ดขาด (ตรวจสอบข้าม operation — ดูฟีเจอร์ 5) |
| ครอบคลุมกลุ่มโรค NCDs ไม่ครบ 6 กลุ่มตาม ICD-10 | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-07 (สูง) — กำหนดกลุ่มโรค NCDs และเกณฑ์ค่า lab สำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน\|acceptance-criteria.md § FR-07 AC-1]] | OP-09 ต้องอ้างอิง NCDGroup ที่ครอบคลุมทั้ง 6 กลุ่มตามรหัส ICD-10 ที่กำหนดไว้ (เบาหวาน, ความดันโลหิตสูง, ไตวายเรื้อรัง, โรคหัวใจ, โรคหลอดเลือดสมอง, ถุงลมโป่งพอง) |
| Field ที่จำเป็นของ OP-09 ไม่ครบ | [[../api-spec#OP-09 กำหนด/ปรับปรุงเกณฑ์ทางคลินิก\|api-spec.md § OP-09]] | ไม่มีกรณี error พิเศษนอกเหนือจากการตรวจสอบความครบถ้วนของ field ที่จำเป็น (กลุ่มโรค NCDs, พารามิเตอร์ผล lab, ตัวดำเนินการเปรียบเทียบ, ค่า threshold, หน่วย, ชื่อโรคแทรกซ้อนที่เกี่ยวข้อง ล้วนเป็น field จำเป็น) |

## เอกสารอ้างอิง

- [[../api-spec#OP-08 ดึงรายการเกณฑ์ทางคลินิกเพื่อทบทวน|api-spec.md § OP-08]],
  [[../api-spec#OP-09 กำหนด/ปรับปรุงเกณฑ์ทางคลินิก|api-spec.md § OP-09]],
  [[../api-spec#OP-10 รับรองเกณฑ์ทางคลินิก|api-spec.md § OP-10]]
- [[../db-spec#2.5 ClinicalCriteria (เกณฑ์ทางคลินิก)|db-spec.md § ClinicalCriteria]],
  [[../db-spec#2.4 NCDGroup (กลุ่มโรค NCDs)|db-spec.md § NCDGroup]]
- [[../../feature-list#4. เกณฑ์ทางคลินิกสำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs|feature-list.md § ฟีเจอร์ 4]]
- [[../../user-journey#Journey 2: บุคลากรทางการแพทย์ทบทวนและรับรองเกณฑ์ความเสี่ยงโรคแทรกซ้อน NCDs|user-journey.md § Journey 2]]
- [[../../../03-testing/01-test-plan/test-cases/clinical-risk-criteria|test-cases/clinical-risk-criteria.md]]
- [[complication-risk-analysis]] — ผู้ใช้เกณฑ์ที่รับรองแล้วในการวิเคราะห์จริง (ฟีเจอร์ 5)
- [[../technology-stack]] — ผลการตัดสินใจ technology stack ที่เอกสารนี้อ้างอิงชื่อ stack จริง (Cloud Firestore)
- [[firestore-data-model]] — โครงสร้าง collection `clinicalCriteria` และ `ncdGroups` ใน Cloud
  Firestore ที่เก็บ ClinicalCriteria/NCDGroup ของฟีเจอร์นี้จริง
