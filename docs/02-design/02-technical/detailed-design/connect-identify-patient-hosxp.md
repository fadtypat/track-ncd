# Detailed Design: เชื่อมต่อและระบุตัวผู้ป่วยจาก HOSXP

การออกแบบระดับ component ของ [[../../feature-list#1. เชื่อมต่อและระบุตัวผู้ป่วยจาก HOSXP|ฟีเจอร์ 1]]
แปลงจาก [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]] และ
[[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|OP-05]] ใน [[../api-spec|api-spec.md]] อ้างอิง entity จาก
[[../db-spec|db-spec.md]] และ flow จาก
[[../../user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|Journey 1]]
ขั้นตอนที่ 1-6 ตรงกับ test case ใน
[[../../../03-testing/01-test-plan/test-cases/connect-identify-patient-hosxp|test-cases/connect-identify-patient-hosxp.md]]

> ไม่ระบุ framework/protocol/database engine ใดๆ ในเอกสารนี้ (ดูเหตุผลที่
> [[../api-spec#4. ประเด็นรอตัดสินใจ|api-spec.md § ประเด็นรอตัดสินใจ]] และ
> [[../architecture#ประเด็นรอตัดสินใจ|architecture.md § ประเด็นรอตัดสินใจ]])

## 1. Sequence Diagram

Precondition: ผู้ใช้ผ่าน [[login-provider-id-hosxp|Journey 3 (ฟีเจอร์ 7)]] มาแล้ว และมีค่า HN ที่ได้รับ
จากโปรแกรม HOSXP ที่ใช้งานอยู่จริง ([[../../../01-requirements/backlog|FR-01]])

```mermaid
sequenceDiagram
    actor User as แพทย์/พยาบาล
    participant Client as ฝั่งไคลเอนต์ (Client)
    participant Auth as Authentication & Authorization<br/>(OP-04)
    participant GW as HOSXP Access Orchestrator<br/>(OP-05)
    participant HOSXP as ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only)
    participant Audit as Audit Logging<br/>(OP-11)
    participant AppDB as Application Data Store

    User->>Client: เปิดหน้าจอผู้ป่วยจาก HOSXP พร้อมค่า HN (FR-01)
    Client->>Auth: OP-04 ตรวจสอบสิทธิ์เข้าถึงข้อมูลผู้ป่วยตาม HN
    Auth->>AppDB: อ่าน PatientAccessGrant ของผู้ใช้ปัจจุบัน
    AppDB-->>Auth: ผลตรวจสอบสิทธิ์

    alt ไม่มีสิทธิ์
        Auth->>Audit: OP-11 บันทึก audit log (ผลลัพธ์ = ถูกปฏิเสธ, เหตุผล)
        Audit->>AppDB: จัดเก็บ AuditLogEntry
        Auth-->>Client: ปฏิเสธการเข้าถึงทันที ไม่คืนข้อมูลผู้ป่วยแม้แต่บางส่วน
        Client-->>User: แสดงข้อความปฏิเสธการเข้าถึง
    else มีสิทธิ์
        Auth-->>Client: อนุญาต
        Client->>GW: OP-05 ดึงข้อมูลผู้ป่วยตาม HN
        GW->>HOSXP: เชื่อมต่อแบบ read-only เพื่อค้นหาผู้ป่วยตาม HN (FR-02, NFR-01)
        alt เชื่อมต่อ HOSXP ไม่สำเร็จ
            HOSXP-->>GW: connection error / timeout
            GW-->>Client: แจ้งเตือนเชื่อมต่อ HOSXP ไม่ได้ + คำแนะนำเบื้องต้น (NFR-08) หยุดทันที
            Client-->>User: แสดงข้อความแจ้งเตือน
        else เชื่อมต่อสำเร็จ
            HOSXP-->>GW: ผลค้นหาผู้ป่วยตาม HN
            alt ไม่พบผู้ป่วย
                GW-->>Client: แจ้งเตือนไม่พบข้อมูลผู้ป่วย หยุดการแสดงผลทันที (FR-14)<br/>ไม่เรียกต่อไปยัง OP-06/OP-07
                Client-->>User: แสดงข้อความไม่พบผู้ป่วย
            else พบผู้ป่วย
                GW-->>Client: ข้อมูลพื้นฐานผู้ป่วย (FR-10, ดู [[patient-basic-info]])
                GW->>Audit: OP-11 บันทึก audit log (ผลลัพธ์ = สำเร็จ) (NFR-05)
                Audit->>AppDB: จัดเก็บ AuditLogEntry
                Client-->>User: แสดงข้อมูลพื้นฐานผู้ป่วยเพื่อยืนยันตัวตน<br/>(ต่อเนื่องไปยัง OP-06 ดู [[visit-history-lab-trend]])
            end
        end
    end
```

## 2. Operation ↔ Entity ที่กระทบ

| ลำดับ | Operation | Entity ที่กระทบ | ชนิดผลกระทบ | เงื่อนไข/ลำดับก่อน-หลัง |
|---|---|---|---|---|
| 1 | [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|OP-04]] | [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)\|PatientAccessGrant]] | อ่าน | ต้องเรียกและผ่านก่อน OP-05 เสมอ |
| 2a | [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|OP-11]] (เมื่อ OP-04 ปฏิเสธ) | [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|AuditLogEntry]] | สร้าง (ผลลัพธ์ = ถูกปฏิเสธ) | เรียกทันทีหลัง OP-04 ปฏิเสธ ก่อนตอบกลับ Client |
| 2b | [[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN\|OP-05]] | [[../db-spec#3.1 Patient (ผู้ป่วย)\|Patient]] (กลุ่ม B, ภายนอก) | อ่าน (read-only เท่านั้น) | เรียกได้เฉพาะเมื่อ OP-04 ผ่านแล้ว |
| 3 | [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|OP-11]] (เมื่อ OP-05 สำเร็จ) | [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|AuditLogEntry]] | สร้าง (ผลลัพธ์ = สำเร็จ) | เรียกทันทีหลัง OP-05 สำเร็จ (พบผู้ป่วย) — ไม่เรียกถ้า OP-05 คืนผล "ไม่พบผู้ป่วย" หรือ "เชื่อมต่อไม่สำเร็จ" |

## 3. State Diagram — สถานะของกระบวนการระบุตัวผู้ป่วย (process status, ไม่ใช่สถานะที่ persist ของ entity ใด)

Patient (กลุ่ม B) ไม่มี attribute สถานะให้ persist ในระบบนี้ (อ่านอย่างเดียว) แผนภาพนี้แสดง "สถานะของ
กระบวนการค้นหา/ระบุตัวผู้ป่วยต่อหนึ่งครั้งที่เรียก" เท่านั้น เพื่อให้เห็นผลลัพธ์ที่เป็นไปได้ทั้งหมดชัดเจน

```mermaid
stateDiagram-v2
    [*] --> กำลังตรวจสอบสิทธิ์ : เรียก OP-04
    กำลังตรวจสอบสิทธิ์ --> ถูกปฏิเสธ : ไม่มีสิทธิ์ (NFR-02)
    กำลังตรวจสอบสิทธิ์ --> กำลังเชื่อมต่อHOSXP : มีสิทธิ์ → เรียก OP-05
    กำลังเชื่อมต่อHOSXP --> เชื่อมต่อไม่สำเร็จ : connection error/timeout (NFR-08)
    กำลังเชื่อมต่อHOSXP --> ไม่พบผู้ป่วย : เชื่อมต่อสำเร็จแต่ไม่พบ HN (FR-14)
    กำลังเชื่อมต่อHOSXP --> พบผู้ป่วย : เชื่อมต่อสำเร็จและพบ HN
    ถูกปฏิเสธ --> [*]
    เชื่อมต่อไม่สำเร็จ --> [*]
    ไม่พบผู้ป่วย --> [*]
    พบผู้ป่วย --> [*] : ต่อเนื่องไปยัง OP-06 (ดู [[visit-history-lab-trend]])
```

## 4. Edge Case และวิธีจัดการ

| Edge Case | อ้างอิง | วิธีจัดการ |
|---|---|---|
| ผู้ใช้ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ป่วยรายนี้ | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-02 (สูง) — Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|acceptance-criteria.md § NFR-02 AC-2]] | OP-04 ปฏิเสธทันที **ไม่คืนข้อมูลผู้ป่วยแม้แต่บางส่วน** ไม่เรียก OP-05 ต่อ และต้องเรียก OP-11 บันทึกความพยายามที่ถูกปฏิเสธ (ดู [[access-control-audit-log]]) |
| เชื่อมต่อฐานข้อมูล HOSXP ไม่สำเร็จระหว่าง OP-05 | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-08 (สูง) — Availability/Reliability: แจ้งเตือนเมื่อฐานข้อมูล HOSXP เชื่อมต่อไม่ได้/down\|acceptance-criteria.md § NFR-08 AC-1]] | แสดงข้อความแจ้งเตือนที่ชัดเจนพร้อมคำแนะนำเบื้องต้น หยุดการแสดงผลทันที ไม่เรียก OP-11 (ยังไม่ถือว่าเข้าถึงข้อมูลผู้ป่วยได้จริง) |
| ไม่พบผู้ป่วยจาก HN ที่ระบุ | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-14 (สูง) — แจ้งเตือนเมื่อไม่พบข้อมูลผู้ป่วยจาก HN\|acceptance-criteria.md § FR-14 AC-1]] | แสดงข้อความแจ้งเตือนชัดเจนว่าไม่พบข้อมูลผู้ป่วย **หยุดการแสดงผลทันที ไม่คืนข้อมูลใดๆ ต่อ** ไม่เรียกต่อไปยัง OP-06/OP-07 เพื่อป้องกันความเสี่ยงแสดงข้อมูลผิดคน |
| ป้องกันการเขียน/แก้ไขข้อมูลกลับเข้า HOSXP | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-01 (สูง) — Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น\|acceptance-criteria.md § NFR-01 AC-1]] | OP-05 เชื่อมต่อ HOSXP แบบอ่านอย่างเดียวเท่านั้น (บังคับที่ระดับ HOSXP Access Orchestrator ตาม [[../architecture#Component Diagram\|architecture.md § Component Diagram]]) ไม่มี operation ใดใน [[../api-spec]] ที่เขียน/แก้ไข/ลบ Patient |

## เอกสารอ้างอิง

- [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-04]],
  [[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|api-spec.md § OP-05]],
  [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-11]]
- [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § PatientAccessGrant]],
  [[../db-spec#3.1 Patient (ผู้ป่วย)|db-spec.md § Patient]],
  [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § AuditLogEntry]]
- [[../../feature-list#1. เชื่อมต่อและระบุตัวผู้ป่วยจาก HOSXP|feature-list.md § ฟีเจอร์ 1]]
- [[../../user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|user-journey.md § Journey 1]]
- [[../../../03-testing/01-test-plan/test-cases/connect-identify-patient-hosxp|test-cases/connect-identify-patient-hosxp.md]]
- [[patient-basic-info]] — การออกแบบต่อเนื่องเมื่อ OP-05 สำเร็จ (ฟีเจอร์ 2)
- [[visit-history-lab-trend]] — การออกแบบต่อเนื่องหลังแสดงข้อมูลพื้นฐาน (ฟีเจอร์ 3)
- [[access-control-audit-log]] — รายละเอียดกลไกควบคุมสิทธิ์/audit log แบบ cross-cutting (ฟีเจอร์ 6)
