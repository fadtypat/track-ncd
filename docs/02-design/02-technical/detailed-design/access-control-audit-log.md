# Detailed Design: ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง

การออกแบบระดับ component ของ
[[../../feature-list#6. ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง|ฟีเจอร์ 6]] แปลงจาก
[[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]],
[[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|OP-11]],
[[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]],
[[../api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-13]] และ
[[../api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-14]] ใน [[../api-spec|api-spec.md]] — ฟีเจอร์นี้
ครอบคลุม 2 ฝั่งของการควบคุมสิทธิ์ตาม [[../../../01-requirements/backlog|NFR-02]]: (ก)
**enforcement** (ตรวจสอบ/บังคับใช้สิทธิ์ก่อนเข้าถึงข้อมูลผู้ป่วย — OP-04) และ (ข) **provisioning**
(กำหนด/ปรับปรุง/เพิกถอนว่าใครมีสิทธิ์เข้าถึงผู้ป่วยรายใด — OP-12/OP-13/OP-14 เพิ่มเข้ามาใน
[[../api-spec|api-spec.md]] เมื่อ 2026-08-26 เพื่อปิดช่องว่างที่
[[../nfr-review#ประวัติ: NFR-02 — ไม่มี operation กำหนด/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย (ปิดแล้ว 2026-08-26)|nfr-review.md § NFR-02]]
เคยตรวจพบ — ดูหมายเหตุที่ [[#3. State Diagram — PatientAccessGrant.สถานะสิทธิ์]] ว่าช่องว่างนี้ปิดแล้ว)
ส่วนการบันทึก audit log (OP-11) เป็น **cross-cutting concern** ตาม
[[../architecture#Logical Components และขอบเขตความรับผิดชอบ|architecture.md § Component "ส่วนบันทึก audit log"]]
— ไม่ได้เกิดเป็น flow แยกต่างหาก แต่ถูกเรียกจากทุก operation ที่เข้าถึงข้อมูลผู้ป่วย
([[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|OP-05]]) เอกสารนี้จึงเน้นอธิบายกลไก OP-04/OP-11/OP-12/
OP-13/OP-14 เอง มากกว่าจะซ้ำ sequence เต็มของฟีเจอร์อื่น (ดู [[connect-identify-patient-hosxp]]
สำหรับ sequence แบบเห็นบริบทเต็มของ Journey 1) ตรงกับ test case ใน
[[../../../03-testing/01-test-plan/test-cases/access-control-audit-log|test-cases/access-control-audit-log.md]]
(ครอบคลุมทั้งฝั่ง enforcement/audit — OP-04/OP-11 — ผ่าน TC-06-01 ถึง TC-06-05 และฝั่ง provisioning —
OP-12/OP-13/OP-14 — ผ่าน TC-06-06 ถึง TC-06-14 ที่เพิ่มเข้ามาแล้ว)

> **อัปเดตเมื่อ 2026-09-08**: [[../technology-stack]] ตัดสินใจครบทุกแกนแล้วเมื่อ 2026-09-07 — กลไก
> session token ที่ OP-04 ใช้ตรวจสอบ "ผู้ใช้ปัจจุบัน" คือ **Firebase Authentication**
> ([[../technology-stack]] § 2.7) และที่เก็บข้อมูลของระบบ (PatientAccessGrant/AuditLogEntry) คือ
> **Cloud Firestore** ([[../technology-stack]] § 2.4) เอกสารนี้ถูกปรับปรุงให้อ้างอิงชื่อ stack จริง
> ในจุดที่เกี่ยวข้องแล้ว (ไม่กระทบ business rule เดิม)

## 1. Sequence Diagram

### 1.1 ตรวจสอบสิทธิ์และบันทึก Audit Log (Enforcement — OP-04/OP-11)

```mermaid
sequenceDiagram
    participant Caller as Operation ใดๆ ที่เข้าถึงข้อมูลผู้ป่วย<br/>(เช่น ก่อน OP-05/OP-06/OP-07)
    participant Auth as Authentication & Authorization<br/>(OP-04)<br/>tech: Firebase Authentication
    participant Audit as Audit Logging<br/>(OP-11)
    participant AppDB as Application Data Store<br/>tech: Cloud Firestore

    Caller->>Auth: OP-04 ตรวจสอบสิทธิ์ (HN, ผู้ใช้ปัจจุบัน)
    Auth->>Auth: ตรวจสอบว่า session token (ออกโดย Firebase Authentication) ยังใช้งานได้<br/>(สถานะ "ใช้งานอยู่") ก่อนตรวจสอบ PatientAccessGrant ต่อ
    Auth->>AppDB: อ่าน PatientAccessGrant ของผู้ใช้ปัจจุบันที่ HN นี้<br/>(เฉพาะรายการสถานะ "มีผลใช้งาน")
    AppDB-->>Auth: ผลตรวจสอบ (มีสิทธิ์ / ไม่มีสิทธิ์)

    alt ไม่มีสิทธิ์
        Auth->>Audit: OP-11 (HN, ผู้ใช้, เวลา, ผลลัพธ์ = "ถูกปฏิเสธ", เหตุผล)
        Audit->>AppDB: สร้าง AuditLogEntry
        Auth-->>Caller: ปฏิเสธการเข้าถึงทันที ไม่คืนข้อมูลผู้ป่วยแม้แต่บางส่วน
    else มีสิทธิ์
        Auth-->>Caller: อนุญาต (ดำเนินการต่อ เช่น เรียก OP-05)
        Note over Caller: เมื่อการเข้าถึงข้อมูลผู้ป่วยสำเร็จจริง (เช่น OP-05 สำเร็จ)
        Caller->>Audit: OP-11 (HN, ผู้ใช้, เวลา, ผลลัพธ์ = "สำเร็จ")
        Audit->>AppDB: สร้าง AuditLogEntry
    end
```

### 1.2 มอบ/ปรับปรุง/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย (Provisioning — OP-12/OP-13/OP-14)

Precondition: ผู้ใช้ที่เรียก operation กลุ่มนี้ผ่านการเข้าสู่ระบบแล้ว (ดู [[login-provider-id-hosxp]])
บทบาท "แพทย์/พยาบาลคลินิก NCD" คนใดก็เรียกได้เท่ากัน (self-service ไม่มี hierarchy พิเศษ — ข้อสมมติ
ที่เลือกไว้แล้วที่ชั้น [[../api-spec#5. สมมติฐานสำคัญที่เลือกระหว่างออกแบบ (โปรดตรวจสอบ)|api-spec.md § 5]]
เอกสารนี้อ้างอิงตามนั้น ไม่ตัดสินใจซ้ำ) แผนภาพนี้รวม 3 operation ไว้ใน diagram เดียวเพราะเป็น
lifecycle เดียวกันของ entity เดียวกัน (PatientAccessGrant) เรียกโดย role เดียวกัน — ใช้ pattern
เดียวกับ [[clinical-risk-criteria#1. Sequence Diagram|clinical-risk-criteria.md § OP-08/09/10]]
เพื่อความสอดคล้องของเอกสารทั้งชุด (เป็นการเลือกด้าน format การนำเสนอเอกสาร ไม่กระทบพฤติกรรมที่ผู้ใช้เห็น)

```mermaid
sequenceDiagram
    actor Staff as แพทย์/พยาบาลคลินิก NCD<br/>(ผู้มอบสิทธิ์)
    participant Client as ฝั่งไคลเอนต์ (Client)<br/>หน้าจอจัดการสิทธิ์
    participant Auth as Authentication & Authorization<br/>(OP-12/13/14)
    participant AppDB as Application Data Store<br/>tech: Cloud Firestore

    Staff->>Client: ระบุผู้ใช้ที่จะรับสิทธิ์ + HN ผู้ป่วย + ขอบเขตสิทธิ์ (NFR-02)
    Client->>Auth: OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย
    Auth->>AppDB: ตรวจสอบว่ามี PatientAccessGrant สถานะ "มีผลใช้งาน"<br/>ของผู้ใช้+HN คู่นี้อยู่แล้วหรือไม่

    alt มีสิทธิ์ "มีผลใช้งาน" ซ้ำอยู่แล้ว
        AppDB-->>Auth: พบรายการซ้ำ
        Auth-->>Client: ปฏิเสธการสร้างซ้ำ แนะนำให้ใช้ OP-13 แทน
        Client-->>Staff: แสดงข้อความแนะนำให้ปรับปรุงรายการเดิม
    else ข้อมูลไม่ครบ (ไม่ระบุผู้ใช้/HN/ขอบเขตสิทธิ์)
        Auth-->>Client: ปฏิเสธการสร้าง แจ้ง field ที่ขาด
        Client-->>Staff: แสดงข้อความแจ้ง field ที่ต้องกรอกเพิ่ม
    else ไม่มีรายการซ้ำและข้อมูลครบ
        Auth->>AppDB: สร้าง PatientAccessGrant<br/>สถานะ = "มีผลใช้งาน", ผู้มอบสิทธิ์ = ผู้ใช้ปัจจุบัน, เวลาที่มอบสิทธิ์ = เวลาปัจจุบัน
        AppDB-->>Auth: PatientAccessGrant ที่สร้างแล้ว
        Auth-->>Client: สร้างสิทธิ์สำเร็จ
        Client-->>Staff: แสดงรายการสิทธิ์ที่เพิ่งสร้าง
    end

    Note over Staff,AppDB: ภายหลัง — ปรับปรุงขอบเขตสิทธิ์ของรายการเดิม
    Staff->>Client: แก้ไข "ขอบเขตสิทธิ์" ของ PatientAccessGrant ที่มีอยู่
    Client->>Auth: OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย (รหัสสิทธิ์, ขอบเขตสิทธิ์ใหม่)
    Auth->>AppDB: อ่านสถานะปัจจุบันของ PatientAccessGrant ตามรหัสสิทธิ์

    alt ไม่พบ PatientAccessGrant ตามรหัสที่ระบุ
        AppDB-->>Auth: ไม่พบ
        Auth-->>Client: แจ้ง error ไม่พบสิทธิ์
        Client-->>Staff: แสดงข้อความไม่พบสิทธิ์
    else สถานะปัจจุบัน = "ถูกเพิกถอน"
        AppDB-->>Auth: สถานะ = ถูกเพิกถอน
        Auth-->>Client: ปฏิเสธการปรับปรุง (สถานะสุดท้าย) แนะนำสร้างใหม่ผ่าน OP-12
        Client-->>Staff: แสดงข้อความแนะนำให้สร้างสิทธิ์ใหม่
    else สถานะปัจจุบัน = "มีผลใช้งาน"
        Auth->>AppDB: ปรับปรุงเฉพาะ "ขอบเขตสิทธิ์" ("สถานะสิทธิ์" ไม่เปลี่ยนแปลง)
        AppDB-->>Auth: PatientAccessGrant ที่ปรับปรุงแล้ว
        Auth-->>Client: ปรับปรุงสำเร็จ
        Client-->>Staff: แสดงขอบเขตสิทธิ์ใหม่
    end

    Note over Staff,AppDB: ภายหลัง — เพิกถอนสิทธิ์เมื่อไม่ต้องการให้เข้าถึงอีกต่อไป
    Staff->>Client: เลือกเพิกถอน PatientAccessGrant รายการหนึ่ง
    Client->>Auth: OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย (รหัสสิทธิ์)
    Auth->>AppDB: อ่านสถานะปัจจุบันของ PatientAccessGrant ตามรหัสสิทธิ์

    alt ไม่พบ PatientAccessGrant ตามรหัสที่ระบุ
        AppDB-->>Auth: ไม่พบ
        Auth-->>Client: แจ้ง error ไม่พบสิทธิ์
        Client-->>Staff: แสดงข้อความไม่พบสิทธิ์
    else สถานะปัจจุบัน = "ถูกเพิกถอน" อยู่แล้ว
        AppDB-->>Auth: สถานะ = ถูกเพิกถอน
        Auth-->>Client: ปฏิเสธ (ป้องกันการเพิกถอนซ้ำ) แจ้งเตือนชัดเจน
        Client-->>Staff: แสดงข้อความว่าถูกเพิกถอนไปแล้ว
    else สถานะปัจจุบัน = "มีผลใช้งาน"
        Auth->>AppDB: เปลี่ยนสถานะ = "ถูกเพิกถอน"<br/>ผู้เพิกถอนสิทธิ์ = ผู้ใช้ปัจจุบัน, เวลาที่เพิกถอน = เวลาปัจจุบัน
        AppDB-->>Auth: PatientAccessGrant ที่เพิกถอนแล้ว
        Auth-->>Client: เพิกถอนสำเร็จ
        Client-->>Staff: แสดงสถานะ "ถูกเพิกถอน"
        Note over Auth,AppDB: OP-04 ครั้งถัดไปของผู้ใช้ที่ถูกเพิกถอนกับ HN นี้ต้องปฏิเสธทันที (ดู § 1.1)
    end
```

## 2. Operation ↔ Entity ที่กระทบ

| Operation | Entity ที่กระทบ | ชนิดผลกระทบ | เงื่อนไข/ลำดับก่อน-หลัง |
|---|---|---|---|
| [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|OP-04]] | [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)\|PatientAccessGrant]] | อ่าน (เฉพาะสถานะ "มีผลใช้งาน") | ต้องถูกเรียกและผ่านก่อนทุกครั้งที่จะไปถึง OP-05/OP-06/OP-07 ([[../architecture#Data Flow Diagrams\|architecture.md § Journey 1]]) |
| [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|OP-11]] | [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|AuditLogEntry]] | สร้าง (append-only — ไม่มี operation ใดแก้ไข/ลบ) | เรียกทั้งกรณี OP-04 ปฏิเสธ (ผลลัพธ์ = ถูกปฏิเสธ) **และ** กรณี OP-05 สำเร็จ (ผลลัพธ์ = สำเร็จ) ไม่ขึ้นกับการกระทำเพิ่มเติมของผู้ใช้ |
| [[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|OP-12]] | PatientAccessGrant | สร้าง | ปฏิเสธถ้ามีรายการสถานะ "มีผลใช้งาน" ของผู้ใช้+HN คู่เดียวกันอยู่แล้ว (ต้องใช้ OP-13 แทน); ไม่เชื่อมต่อ HOSXP เพื่อตรวจสอบ HN ณ ขั้นตอนนี้ (ดู [[../api-spec#5. สมมติฐานสำคัญที่เลือกระหว่างออกแบบ (โปรดตรวจสอบ)\|api-spec.md § 5]]) |
| [[../api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|OP-13]] | PatientAccessGrant | แก้ไข (เฉพาะ "ขอบเขตสิทธิ์" — ห้ามใช้เปลี่ยน "สถานะสิทธิ์") | ใช้ได้เฉพาะรายการสถานะปัจจุบัน = "มีผลใช้งาน" เท่านั้น; ปฏิเสธถ้ารายการนั้น "ถูกเพิกถอน" แล้ว |
| [[../api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|OP-14]] | PatientAccessGrant | แก้ไข (สถานะ → "ถูกเพิกถอน", บันทึกผู้เพิกถอน+เวลา) | ปฏิเสธถ้ารายการนั้น "ถูกเพิกถอน" อยู่แล้ว (ป้องกันเพิกถอนซ้ำ); หลังเพิกถอนสำเร็จ OP-04 ครั้งถัดไปของผู้ใช้กับ HN นี้ต้องปฏิเสธทันที; เป็นสถานะสุดท้าย ไม่มี operation ใดทำให้กลับเป็น "มีผลใช้งาน" ได้อีก (ต้องสร้างใหม่ผ่าน OP-12) |

## 3. State Diagram — PatientAccessGrant.สถานะสิทธิ์

```mermaid
stateDiagram-v2
    [*] --> มีผลใช้งาน : OP-12 สร้างสิทธิ์ใหม่ (ค่าเริ่มต้นเสมอ)
    มีผลใช้งาน --> มีผลใช้งาน : OP-13 ปรับปรุง "ขอบเขตสิทธิ์"<br/>(สถานะไม่เปลี่ยนแปลง)
    มีผลใช้งาน --> ถูกเพิกถอน : OP-14 เพิกถอนสิทธิ์<br/>(บันทึกผู้เพิกถอน + เวลาที่เพิกถอน)
    ถูกเพิกถอน --> [*] : สถานะสุดท้าย — ไม่มี operation ใดทำให้กลับเป็น<br/>"มีผลใช้งาน" ได้อีก ต้องสร้างใหม่ผ่าน OP-12
```

> **หมายเหตุ (ช่องว่างเดิมได้รับการปิดแล้ว)**: เดิมไฟล์นี้เคยบันทึกไว้ว่า [[../db-spec|db-spec.md]]
> นิยาม [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)|PatientAccessGrant]] และ
> attribute "สถานะสิทธิ์" ไว้ชัดเจน แต่ [[../api-spec|api-spec.md]] มีเฉพาะ
> [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]] สำหรับ**อ่าน**ค่านี้ ไม่มี
> operation ที่สร้าง/ปรับปรุง/เพิกถอนได้จริง (ตรงกับที่
> [[../nfr-review#ประวัติ: NFR-02 — ไม่มี operation กำหนด/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย (ปิดแล้ว 2026-08-26)|nfr-review.md § NFR-02]]
> เคยตรวจพบ) — ช่องว่างนี้ถูกปิดแล้วเมื่อ [[../api-spec|api-spec.md]] เพิ่ม
> [[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]],
> [[../api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-13]] และ
> [[../api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-14]] เมื่อ 2026-08-26 แผนภาพข้างต้นจึงแสดง
> operation ที่ทำให้เกิด transition แต่ละครั้งแล้ว (ดู [[#1.2 มอบ/ปรับปรุง/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย (Provisioning — OP-12/OP-13/OP-14)]]
> สำหรับ sequence เต็ม)

## 4. Edge Case และวิธีจัดการ

| Edge Case | อ้างอิง | วิธีจัดการ |
|---|---|---|
| ผู้ใช้ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ป่วยรายที่ระบุ | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-02 (สูง) — Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|acceptance-criteria.md § NFR-02 AC-2]] | ปฏิเสธทันที ไม่คืนข้อมูลผู้ป่วยแม้แต่บางส่วน (ไม่รั่วชื่อ/ประวัติ/ผลแล็บใดๆ) |
| การเข้าถึงที่ถูกปฏิเสธต้องถูกบันทึก log ด้วย | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-05 (สูง) — Auditability: บันทึก log การเข้าถึงข้อมูลผู้ป่วย\|acceptance-criteria.md § NFR-05 AC-2]] | OP-11 ต้องถูกเรียกทั้งกรณีสำเร็จและกรณีถูกปฏิเสธ ระบุ "เหตุผล" เมื่อผลลัพธ์ = ถูกปฏิเสธ |
| AuditLogEntry ต้องไม่ถูกแก้ไข/ลบย้อนหลัง | [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|db-spec.md § AuditLogEntry]] | เก็บแยกเชิงตรรกะจาก entity อื่น (append-only) — ไม่มี operation ใดใน api-spec.md ที่แก้ไข/ลบ AuditLogEntry ที่บันทึกไปแล้ว เพื่อรองรับการตรวจสอบย้อนหลัง |
| ต้องเชื่อมต่อ HOSXP แบบ read-only เท่านั้นทุกจุด | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-01 (สูง) — Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น\|acceptance-criteria.md § NFR-01 AC-1]] | บังคับที่ระดับ component (HOSXP Access Orchestrator, Authentication & Authorization เฉพาะตอนตรวจสอบ credential HOSXP) ไม่มี component อื่นเชื่อมตรง (ดู [[../architecture#Component Diagram\|architecture.md § Component Diagram]]) |
| OP-11 ล้มเหลว (ไม่สามารถบันทึก log ได้) | [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-11 กรณี error]] | ไม่มีกรณี business error ที่ต้องแสดงต่อผู้ใช้ — ถือเป็นข้อบกพร่องของระบบเองหากเกิดขึ้น (ต้องสำเร็จเสมอเมื่อถูกเรียก) |
| สร้างสิทธิ์ซ้ำ (OP-12) เมื่อมีรายการสถานะ "มีผลใช้งาน" ของผู้ใช้+HN คู่เดียวกันอยู่แล้ว | [[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-12 กรณี error]] | ปฏิเสธการสร้างซ้ำ แนะนำให้ใช้ OP-13 ปรับปรุงรายการเดิมแทน |
| ข้อมูลไม่ครบเมื่อเรียก OP-12 (ไม่ระบุผู้ใช้/HN/ขอบเขตสิทธิ์) | [[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-12 กรณี error]] | ปฏิเสธการสร้าง แจ้ง field ที่ขาดชัดเจน |
| OP-12 ไม่ตรวจสอบว่า HN มีอยู่จริงใน HOSXP หรือไม่ | [[../api-spec#5. สมมติฐานสำคัญที่เลือกระหว่างออกแบบ (โปรดตรวจสอบ)\|api-spec.md § 5]] | เป็นข้อสมมติที่เลือกไว้แล้วที่ชั้น api-spec (ไม่เชื่อมต่อ HOSXP นอกเหนือจาก HOSXP Access Orchestrator/Authentication) — ความถูกต้องของ HN ถูกตรวจสอบภายหลังตอนเรียก OP-05 จริงแทน (FR-14) |
| ปรับปรุง (OP-13) หรือเพิกถอนซ้ำ (OP-14) รายการที่ไม่พบตามรหัสสิทธิ์ที่ระบุ | [[../api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-13 กรณี error]], [[../api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-14 กรณี error]] | แจ้ง error ไม่พบสิทธิ์ ไม่ดำเนินการต่อ |
| ปรับปรุง (OP-13) หรือเพิกถอนซ้ำ (OP-14) รายการที่สถานะเป็น "ถูกเพิกถอน" อยู่แล้ว | [[../api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-13 กรณี error]], [[../api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-14 กรณี error]] | ปฏิเสธการดำเนินการ ("ถูกเพิกถอน" เป็นสถานะสุดท้าย ห้าม reactivate — ดู [[../db-spec#6. Business Rules ที่กระทบโครงสร้างข้อมูล\|db-spec.md § Business Rules]]) แนะนำให้สร้างสิทธิ์ใหม่ผ่าน OP-12 แทนหากต้องการมอบสิทธิ์อีกครั้ง |
| หลังเพิกถอนสิทธิ์สำเร็จ ผู้ใช้ที่ถูกเพิกถอนพยายามเข้าถึงข้อมูลผู้ป่วย HN เดิมอีก | [[../api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-14]] | OP-04 ครั้งถัดไปของผู้ใช้กับ HN นี้ต้องปฏิเสธทันที (ดู § 1.1) เสมือนไม่เคยมีสิทธิ์มาก่อน |

## เอกสารอ้างอิง

- [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-04]],
  [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-11]],
  [[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-12]],
  [[../api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-13]],
  [[../api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-14]]
- [[../api-spec#5. สมมติฐานสำคัญที่เลือกระหว่างออกแบบ (โปรดตรวจสอบ)|api-spec.md § 5 สมมติฐานสำคัญ]] —
  ที่มาของกฎ self-service ไม่มี hierarchy พิเศษที่ OP-12/13/14 ยึดตาม
- [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § PatientAccessGrant]],
  [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § AuditLogEntry]]
- [[../../feature-list#6. ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง|feature-list.md § ฟีเจอร์ 6]]
- [[../nfr-review#ประวัติ: NFR-02 — ไม่มี operation กำหนด/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย (ปิดแล้ว 2026-08-26)|nfr-review.md § NFR-02]]
  — รายงานที่ตรวจพบช่องว่างซึ่งปิดแล้วด้วย OP-12–OP-14 (ดู [[#3. State Diagram — PatientAccessGrant.สถานะสิทธิ์]])
- [[../../../03-testing/01-test-plan/test-cases/access-control-audit-log|test-cases/access-control-audit-log.md]]
  — ครอบคลุมทั้งฝั่ง enforcement/audit (TC-06-01–TC-06-05) และฝั่ง provisioning OP-12/13/14
  (TC-06-06–TC-06-14)
- [[connect-identify-patient-hosxp]] — บริบทเต็มของ OP-04/OP-11 ใน flow จริง (ฟีเจอร์ 1)
- [[login-provider-id-hosxp]] — จุดเชื่อมต่อ HOSXP แบบ read-only อีกจุดที่ NFR-01 ครอบคลุม (ฟีเจอร์ 7)
- [[../technology-stack]] — ผลการตัดสินใจ technology stack ที่เอกสารนี้อ้างอิงชื่อ stack จริง (Firebase Authentication, Cloud Firestore)
- [[firestore-data-model]] — โครงสร้าง collection `patientAccessGrants`/`auditLogEntries` ใน Cloud
  Firestore ที่ OP-04/OP-11/OP-12/OP-13/OP-14 ในเอกสารนี้ใช้ พร้อม composite index ที่ query pattern
  ของ operation เหล่านี้ต้องใช้ (ตรวจสอบสิทธิ์ตาม granteeUserId/patientHN, ค้นหา audit log ตาม
  patientHN/accessedByUserId)
