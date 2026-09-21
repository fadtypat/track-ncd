# Detailed Design: ข้อมูลพื้นฐานผู้ป่วยประกอบการตรวจ

การออกแบบระดับ component ของ [[../../feature-list#2. ข้อมูลพื้นฐานผู้ป่วยประกอบการตรวจ|ฟีเจอร์ 2]]
ฟีเจอร์นี้**ไม่มี operation แยกของตัวเอง** — เป็นส่วนหนึ่งของ output ที่
[[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|OP-05]] คืนกลับมาแล้วอยู่แล้ว (ดู
[[connect-identify-patient-hosxp]] สำหรับ sequence เต็มของ OP-04/OP-05) เอกสารนี้จึงเน้นเฉพาะส่วน
การแสดงผลข้อมูลพื้นฐานผู้ป่วยและกฎการ derive "กลุ่มโรค NCDs ที่วินิจฉัย" เท่านั้น ตรงกับ test case ใน
[[../../../03-testing/01-test-plan/test-cases/patient-basic-info|test-cases/patient-basic-info.md]]

> **แก้ไขเมื่อ 2026-09-13 (FR-20)**: [[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|api-spec.md § OP-05]]
> เพิ่มบทบาท **ผู้ดูแลระบบ (admin, superuser)** เป็นผู้เรียกได้เพิ่มเติมเทียบเท่าแพทย์/พยาบาล
> (ไม่กระทบเนื้อหา/กฎการแสดงผลข้อมูลพื้นฐานผู้ป่วยในเอกสารนี้แต่อย่างใด — เป็นเพียงสิทธิ์เข้าถึงหน้าจอ
> เดียวกัน) รายละเอียดการตรวจสอบสิทธิ์ (OP-04 ซึ่งเลิกตรวจสอบ PatientAccessGrant แล้ว) ดู
> [[connect-identify-patient-hosxp]]/[[access-control-audit-log]]

## 1. Sequence Diagram

```mermaid
sequenceDiagram
    actor User as แพทย์/พยาบาล หรือ<br/>ผู้ดูแลระบบ (admin, superuser — FR-20)
    participant Client as ฝั่งไคลเอนต์ (Client)
    participant GW as HOSXP Access Orchestrator<br/>(OP-05)<br/>tech: driver mysql2, timeout 5s/retry 2
    participant HOSXP as ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only)

    Note over Client,HOSXP: ต่อเนื่องจาก OP-04 ผ่านแล้ว (ดู [[connect-identify-patient-hosxp]])
    Client->>GW: OP-05 ดึงข้อมูลผู้ป่วยตาม HN (เรียกครั้งเดียวกับฟีเจอร์ 1)
    GW->>HOSXP: อ่านข้อมูลผู้ป่วย (ชื่อ-สกุล, HN, อายุ, รหัสวินิจฉัย ICD-10) แบบ read-only
    HOSXP-->>GW: ข้อมูลผู้ป่วยดิบ + รหัสวินิจฉัย
    GW->>GW: จับคู่รหัสวินิจฉัย (ICD-10) กับช่วงรหัสของ NCDGroup<br/>เพื่อระบุกลุ่มโรค NCDs ที่วินิจฉัย (0..N รายการ)
    GW-->>Client: ข้อมูลพื้นฐานผู้ป่วย (FR-10): ชื่อ-สกุล, HN, อายุ, กลุ่มโรค NCDs ที่วินิจฉัย
    Client-->>User: แสดงข้อมูลพื้นฐานผู้ป่วยที่ส่วนหัวหน้าจอ (patient header)<br/>เพื่อยืนยันตัวตนผู้ป่วยก่อนใช้ข้อมูลประกอบการตรวจ
```

## 2. Operation ↔ Entity ที่กระทบ

| Operation | Entity ที่กระทบ | ชนิดผลกระทบ | หมายเหตุ |
|---|---|---|---|
| [[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN\|OP-05]] | [[../db-spec#3.1 Patient (ผู้ป่วย)\|Patient]] (กลุ่ม B, ภายนอก) | อ่าน (read-only) | field ที่ใช้: ชื่อ-สกุล, HN, อายุ |
| [[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN\|OP-05]] | [[../db-spec#2.4 NCDGroup (กลุ่มโรค NCDs)\|NCDGroup]] | อ่าน (lookup คงที่) | จับคู่รหัส ICD-10 ของผู้ป่วยกับ "ช่วงรหัส ICD-10" ของ NCDGroup แต่ละกลุ่ม เพื่อ derive "กลุ่มโรค NCDs ที่วินิจฉัย" ของ Patient |

ไม่มีการเขียน/แก้ไขข้อมูลใดๆ ในฟีเจอร์นี้ — เป็น operation ประเภทอ่านล้วนๆ เช่นเดียวกับฟีเจอร์ 1
([[../db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล|db-spec.md § Business Rules]])

## 3. State Diagram

ไม่มี state diagram สำหรับฟีเจอร์นี้ — Patient เป็น entity อ่านอย่างเดียวจากภายนอก ไม่มี attribute
สถานะที่ระบบนี้ควบคุม/เปลี่ยนแปลงได้

## 4. Edge Case และวิธีจัดการ

| Edge Case | อ้างอิง | วิธีจัดการ |
|---|---|---|
| ผู้ป่วยไม่ได้อยู่ในกลุ่มโรค NCDs ทั้ง 6 กลุ่มเลย (รหัสวินิจฉัยไม่ตรงกับ NCDGroup ใด) | [[../db-spec#3.1 Patient (ผู้ป่วย)\|db-spec.md § Patient]] — attribute "กลุ่มโรค NCDs ที่วินิจฉัย" เป็น "ไม่ใช่ (อาจไม่มีเลย)" | แสดงข้อมูลพื้นฐานผู้ป่วยตามปกติโดยไม่มีรายการกลุ่มโรค NCDs แนบ (ไม่ใช่ error — เป็นค่าที่เป็นไปได้ตามธรรมชาติของข้อมูล) |
| ไม่พบผู้ป่วย/เชื่อมต่อ HOSXP ไม่สำเร็จ | ดู [[connect-identify-patient-hosxp#4. Edge Case และวิธีจัดการ\|connect-identify-patient-hosxp.md § Edge Case]] | ฟีเจอร์นี้ไม่แสดงผลเลยในกรณีเหล่านี้ เพราะ OP-05 หยุดก่อนจะถึงขั้นตอนแสดงข้อมูลพื้นฐาน (ดูฟีเจอร์ 1) |

## เอกสารอ้างอิง

- [[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|api-spec.md § OP-05]]
- [[../db-spec#3.1 Patient (ผู้ป่วย)|db-spec.md § Patient]],
  [[../db-spec#2.4 NCDGroup (กลุ่มโรค NCDs)|db-spec.md § NCDGroup]]
- [[../../feature-list#2. ข้อมูลพื้นฐานผู้ป่วยประกอบการตรวจ|feature-list.md § ฟีเจอร์ 2]]
- [[../../user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|user-journey.md § Journey 1]] ขั้นตอนที่ 6
- [[../../../03-testing/01-test-plan/test-cases/patient-basic-info|test-cases/patient-basic-info.md]]
- [[connect-identify-patient-hosxp]] — sequence เต็มของ OP-04/OP-05 ที่ฟีเจอร์นี้อ้างอิงต่อ (ฟีเจอร์ 1)
- [[../technology-stack]] — ผลการตัดสินใจ technology stack ที่เอกสารนี้อ้างอิงชื่อ stack จริง (driver `mysql2`, timeout/retry)
