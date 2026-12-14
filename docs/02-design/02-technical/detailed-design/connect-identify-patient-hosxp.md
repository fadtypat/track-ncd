# Detailed Design: กรอก/ค้นหา HN เพื่อระบุตัวผู้ป่วยและเชื่อมต่อข้อมูล HOSXP

การออกแบบระดับ component ของ
[[../../feature-list#1. กรอก/ค้นหา HN เพื่อระบุตัวผู้ป่วยและเชื่อมต่อข้อมูล HOSXP|ฟีเจอร์ 1]]
แปลงจาก [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]] และ
[[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|OP-05]] ใน [[../api-spec|api-spec.md]] อ้างอิง entity จาก
[[../db-spec|db-spec.md]] และ flow จาก
[[../../user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|Journey 1]]
ขั้นตอนที่ 1-6 ตรงกับ test case ใน
[[../../../03-testing/01-test-plan/test-cases/connect-identify-patient-hosxp|test-cases/connect-identify-patient-hosxp.md]]

> **อัปเดตเมื่อ 2026-09-08**: [[../technology-stack]] ตัดสินใจครบทุกแกนแล้วเมื่อ 2026-09-07
> เอกสารนี้จึงอ้างอิงชื่อ technology จริงในจุดที่เกี่ยวข้องโดยตรง (driver `mysql2`, Cloud Firestore,
> timeout/retry) เช่นเดียวกับ [[../api-spec]]/[[../db-spec]]/[[../architecture]] — ยังคงไม่ลงรายละเอียด
> ระดับ implementation ที่ลึกกว่านี้ (เช่น query จริง, error code เจาะจง) นอกจากนี้ **FR-01/FR-14 ถูก
> แก้ไขเนื้อหาจริงเมื่อ 2026-09-08** เป็น "ผู้ใช้กรอก/ค้นหา HN ของผู้ป่วยเองในระบบนี้โดยตรง เป็นวิธี
> เดียว ไม่มีกลไกรับค่าอัตโนมัติจาก HOSXP" ([[../technology-stack]] § 2.11 — ดู
> [[../../../05-log/20260908-log|05-log/20260908-log.md]]) เอกสารนี้ถูกตรวจสอบและแก้ไข Precondition/
> sequence diagram/edge case ด้านล่างให้ตรงกับเวอร์ชันใหม่นี้แล้ว (เดิมเขียนผิดไว้ว่า HN "ได้รับจาก
> โปรแกรม HOSXP ที่ใช้งานอยู่จริง") พร้อมแก้ wikilink ไปยัง [[../../feature-list]] ที่ชื่อหัวข้อฟีเจอร์ 1
> เปลี่ยนไปแล้วให้ตรงกันด้วย

> **แก้ไขเมื่อ 2026-12-14 (รอบที่ 2 — เป็นสถานะปัจจุบัน)**: ผู้ใช้ตัดสินใจเลิกใช้ Firebase Authentication และ Cloud Firestore ทั้งหมด —
> session token ที่ OP-04 ตรวจเป็น JWT (HS256 อายุ 1 ชั่วโมง) ที่ backend ออกเอง และ User/AuditLogEntry อยู่ใน MySQL `trackncd`
> ([[../technology-stack]] § 2.4/§ 2.7, [[../db-spec]]) — ข้อความ "Firebase Authentication"/"Cloud Firestore" ในหมายเหตุ 2026-09-08 ด้านบนเป็นประวัติ;
> diagram ด้านล่างแก้ชื่อ component แล้ว ไม่กระทบลำดับ/business rule

> **แก้ไขเมื่อ 2026-12-10**: PatientAccessGrant/OP-12–OP-14 ถูกถอดถาวร (ดู [[access-control-audit-log]]) —
> ข้อความเกี่ยวกับ PatientAccessGrant ในเอกสารนี้เป็นประวัติการเปลี่ยนแปลงของ OP-04 เท่านั้น
> flow ปัจจุบัน (OP-04 ตรวจบทบาท+สถานะบัญชี → OP-05 → OP-11) ไม่กระทบ

> **แก้ไขเมื่อ 2026-09-13 (NFR-02 ผ่อนคลาย + FR-20)**: [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-04]]
> เลิกตรวจสอบ [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)|PatientAccessGrant]]
> แล้ว เปลี่ยนเป็นตรวจสอบเพียง "บทบาทผู้ใช้ (แพทย์/พยาบาลคลินิก NCD หรือผู้ดูแลระบบ)" +
> "สถานะบัญชี (ใช้งานได้)" ของ User เท่านั้น (ตัด field "HN" ออกจาก Input ของ OP-04 ด้วย) —
> sequence diagram/state diagram/edge case ด้านล่างปรับปรุงให้ตรงกับกลไกใหม่นี้แล้ว พร้อมเพิ่มบทบาท
> **ผู้ดูแลระบบ (admin, superuser — [[../../../01-requirements/backlog|FR-20]])** เป็นผู้เรียก OP-05
> ได้เพิ่มเติมเทียบเท่าแพทย์/พยาบาล — รายละเอียดเต็มของกลไก OP-04 ดู [[access-control-audit-log|access-control-audit-log.md § 1.1]]
> (เอกสารนี้แสดงเฉพาะในบริบทของฟีเจอร์ 1 เท่านั้น ไม่ซ้ำรายละเอียดเต็ม)

## 1. Sequence Diagram

Precondition: ผู้ใช้ผ่าน [[login-provider-id-hosxp|Journey 3 (ฟีเจอร์ 7)]] มาแล้ว และอยู่ที่หน้าจอหลัก
ซึ่งมีช่องกรอก/ค้นหา HN แสดงอยู่เสมอ — **ยังไม่มีค่า HN ใดๆ ก่อนหน้านี้** ผู้ใช้ (แพทย์/พยาบาล หรือ
ผู้ดูแลระบบในฐานะ superuser — FR-20) เป็นผู้กรอกหรือค้นหาเลข HN เองโดยตรงในช่องนี้เป็นวิธีเดียวในการ
ระบุตัวผู้ป่วย ไม่มีกลไกรับค่า HN อัตโนมัติจากโปรแกรม HOSXP หรือช่องทางอื่นใด
([[../../../01-requirements/backlog|FR-01]], [[../technology-stack]] § 2.11)

```mermaid
sequenceDiagram
    actor User as แพทย์/พยาบาล หรือ<br/>ผู้ดูแลระบบ (admin, superuser — FR-20)
    participant Client as ฝั่งไคลเอนต์ (Client)
    participant Auth as Authentication & Authorization<br/>(OP-04)<br/>tech: ตรวจ JWT (HS256) ที่ backend ออกเอง
    participant GW as HOSXP Access Orchestrator<br/>(OP-05)<br/>tech: driver mysql2, timeout 5s/retry 2
    participant HOSXP as ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only)
    participant Audit as Audit Logging<br/>(OP-11)
    participant AppDB as Application Data Store<br/>tech: MySQL trackncd

    User->>Client: กรอก/ค้นหาเลข HN ของผู้ป่วยเองในช่องบนหน้าจอหลัก (FR-01)<br/>(ผู้ใช้กรอกเอง ไม่รับค่าจาก HOSXP อัตโนมัติ — technology-stack.md § 2.11)
    Client->>Auth: OP-04 ตรวจสอบสิทธิ์ (ผู้ใช้ปัจจุบัน — ตัด field "HN" ออกจาก Input แล้วเมื่อ 2026-09-13)
    Auth->>Auth: ตรวจสอบว่า session token (JWT ที่ backend ออกเอง) ลายเซ็นถูกต้องและยังไม่หมดอายุ<br/>ก่อนตรวจสอบเงื่อนไขต่อ (แก้ 2026-12-14 รอบที่ 2)
    Auth->>AppDB: อ่าน "บทบาทผู้ใช้" และ "สถานะบัญชี" ของ User ปัจจุบัน<br/>(แก้ไขเมื่อ 2026-09-13 — เลิกอ่าน PatientAccessGrant แล้ว)
    AppDB-->>Auth: ค่า "บทบาทผู้ใช้"/"สถานะบัญชี" ปัจจุบัน

    alt session ใช้ไม่ได้/ไม่มีข้อมูลยืนยันตัวตน (ไม่ทราบตัวผู้ใช้)
        Auth-->>Client: ปฏิเสธทันที — ไม่บันทึก audit
        Client-->>User: แจ้งให้เข้าสู่ระบบใหม่
    else session ถูกต้อง แต่ไม่พบบัญชีผู้ใช้ หรือสถานะบัญชีไม่ใช่ "ใช้งานได้" (ถูกระงับ/รออนุมัติ)
        Auth->>Audit: OP-11 บันทึก audit log (ชนิด = รายผู้ป่วย, HN, ผลลัพธ์ = ถูกปฏิเสธ,<br/>เหตุผล = "ไม่พบบัญชีผู้ใช้" หรือ "บัญชีไม่อยู่ในสถานะใช้งานได้ (ถูกระงับหรือรออนุมัติ)")
        Audit->>AppDB: จัดเก็บ AuditLogEntry
        Auth-->>Client: ปฏิเสธการเข้าถึงทันที ไม่คืนข้อมูลผู้ป่วยแม้แต่บางส่วน
        Client-->>User: แสดงข้อความปฏิเสธการเข้าถึง
    else บัญชีใช้งานได้ แต่บทบาทผู้ใช้ไม่ตรงบทบาทที่ operation กำหนด
        Auth-->>Client: ปฏิเสธทันที ไม่คืนข้อมูล — ยังไม่บันทึก audit (ข้อสังเกต "ยังไม่ครอบคลุม" ตาม api-spec § OP-11)
        Client-->>User: แสดงข้อความปฏิเสธการเข้าถึง
    else บัญชีใช้งานได้และบทบาทผ่านเงื่อนไข
        Auth-->>Client: อนุญาต (ไม่ต้องตรวจสอบสิทธิ์เข้าถึงผู้ป่วยเป็นรายบุคคล/PatientAccessGrant อีกต่อไป)
        Client->>GW: OP-05 ดึงข้อมูลผู้ป่วยตาม HN
        GW->>HOSXP: เชื่อมต่อแบบ read-only เพื่อค้นหาผู้ป่วยตาม HN (FR-02, NFR-01)<br/>ผ่าน driver mysql2, timeout 5 วินาที/retry 2 ครั้ง
        alt เชื่อมต่อ HOSXP ไม่สำเร็จ (ครบ 5 วินาที + retry 2 ครั้งแล้วยังไม่สำเร็จ)
            HOSXP-->>GW: connection error / timeout
            GW-->>Client: แจ้งเตือนเชื่อมต่อ HOSXP ไม่ได้ + คำแนะนำเบื้องต้น (NFR-08) หยุดทันที
            Client-->>User: แสดงข้อความแจ้งเตือน
        else เชื่อมต่อสำเร็จ
            HOSXP-->>GW: ผลค้นหาผู้ป่วยตาม HN
            alt ไม่พบผู้ป่วย
                GW-->>Client: แจ้งเตือนไม่พบข้อมูลผู้ป่วย หยุดการแสดงผลทันที (FR-14)<br/>ไม่เรียกต่อไปยัง OP-06/OP-07
                Client-->>User: แสดงข้อความไม่พบผู้ป่วย<br/>ช่องกรอก/ค้นหา HN ยังคงพร้อมใช้งานอยู่บนหน้าจอเดิม (ไม่ reload ทั้งหน้า)
                Note over Client,User: ผู้ใช้กรอก/ค้นหา HN ใหม่ในช่องเดิมได้ทันที<br/>(วนกลับไปเรียก OP-04/OP-05 ซ้ำด้วย HN ใหม่ — FR-14 อัปเดตเมื่อ 2026-09-08)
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
| 1 | [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|OP-04]] | [[../db-spec#2.1 User (ผู้ใช้ระบบ)\|User]] ("บทบาทผู้ใช้"/"สถานะบัญชี" — แก้ไขเมื่อ 2026-09-13, เดิมอ่าน PatientAccessGrant) | อ่าน | ต้องเรียกและผ่านก่อน OP-05 เสมอ — เลิกตรวจสอบ PatientAccessGrant รายบุคคลแล้วตั้งแต่ 2026-09-13 (ดู [[access-control-audit-log]]) |
| 2a | [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|OP-11]] (เมื่อ OP-04 ปฏิเสธ) | [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|AuditLogEntry]] | สร้าง (ผลลัพธ์ = ถูกปฏิเสธ, ชนิด = รายผู้ป่วย พร้อม HN) | เรียกทันทีหลัง OP-04 ปฏิเสธ ก่อนตอบกลับ Client **เฉพาะ**เมื่อ session ถูกต้องแต่ไม่พบบัญชีผู้ใช้/บัญชีไม่อยู่ในสถานะใช้งานได้ (เหตุผล 2 แบบ); **ไม่เรียก**เมื่อ session ใช้ไม่ได้/ไม่มี header หรือปฏิเสธเพราะบทบาท (แก้ไขเมื่อ 2026-12-13 รอบที่ 3 — ตรง api-spec § OP-11) |
| 2b | [[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN\|OP-05]] | [[../db-spec#3.1 Patient (ผู้ป่วย)\|Patient]] (กลุ่ม B, ภายนอก) | อ่าน (read-only เท่านั้น) | เรียกได้เฉพาะเมื่อ OP-04 ผ่านแล้ว |
| 3 | [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|OP-11]] (เมื่อ OP-05 สำเร็จ) | [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|AuditLogEntry]] | สร้าง (ผลลัพธ์ = สำเร็จ) | เรียกทันทีหลัง OP-05 สำเร็จ (พบผู้ป่วย) — ไม่เรียกถ้า OP-05 คืนผล "ไม่พบผู้ป่วย" หรือ "เชื่อมต่อไม่สำเร็จ" |

## 3. State Diagram — สถานะของกระบวนการระบุตัวผู้ป่วย (process status, ไม่ใช่สถานะที่ persist ของ entity ใด)

Patient (กลุ่ม B) ไม่มี attribute สถานะให้ persist ในระบบนี้ (อ่านอย่างเดียว) แผนภาพนี้แสดง "สถานะของ
กระบวนการค้นหา/ระบุตัวผู้ป่วยต่อหนึ่งครั้งที่เรียก" เท่านั้น เพื่อให้เห็นผลลัพธ์ที่เป็นไปได้ทั้งหมดชัดเจน

```mermaid
stateDiagram-v2
    [*] --> กำลังตรวจสอบสิทธิ์ : เรียก OP-04
    กำลังตรวจสอบสิทธิ์ --> ถูกปฏิเสธ : บทบาทผู้ใช้/สถานะบัญชีไม่ผ่านเงื่อนไข (NFR-02, แก้ไขเมื่อ 2026-09-13 — เดิมคือ "ไม่มีสิทธิ์เข้าถึงผู้ป่วยรายนี้")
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
| ผู้ใช้ปัจจุบันมีบทบาทผู้ใช้ไม่ใช่แพทย์/พยาบาลหรือผู้ดูแลระบบ หรือสถานะบัญชีไม่ใช่ "ใช้งานได้" (แก้ไขเมื่อ 2026-09-13 — เดิมคือ "ไม่มีสิทธิ์เข้าถึงผู้ป่วยรายนี้") | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-02 (สูง) — Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|acceptance-criteria.md § NFR-02 AC-2]] | OP-04 ปฏิเสธทันที **ไม่คืนข้อมูลผู้ป่วยแม้แต่บางส่วน** ไม่เรียก OP-05 ต่อ; บันทึกความพยายามที่ถูกปฏิเสธผ่าน OP-11 **เฉพาะ**กรณีบัญชีใช้งานไม่ได้/ไม่พบบัญชี (session ถูกต้อง) — กรณีปฏิเสธเพราะบทบาทและ session ใช้ไม่ได้/ไม่มี header ยังไม่บันทึก (แก้ไขเมื่อ 2026-12-13 รอบที่ 3) (ดู [[access-control-audit-log]] สำหรับกลไกเต็ม — ไม่ใช่การตรวจสอบสิทธิ์เข้าถึงผู้ป่วยเป็นรายบุคคล/PatientAccessGrant อีกต่อไป) |
| เชื่อมต่อฐานข้อมูล HOSXP ไม่สำเร็จระหว่าง OP-05 (ครบ 5 วินาที + retry 2 ครั้งแล้วยังไม่สำเร็จ — [[../technology-stack]] § 2.10) | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-08 (สูง) — Availability/Reliability: แจ้งเตือนเมื่อฐานข้อมูล HOSXP เชื่อมต่อไม่ได้/down\|acceptance-criteria.md § NFR-08 AC-1]] | แสดงข้อความแจ้งเตือนที่ชัดเจนพร้อมคำแนะนำเบื้องต้น หยุดการแสดงผลทันที ไม่เรียก OP-11 (ยังไม่ถือว่าเข้าถึงข้อมูลผู้ป่วยได้จริง) |
| ไม่พบผู้ป่วยจาก HN ที่ระบุ (ผู้ใช้กรอก/ค้นหาเอง — FR-01 อัปเดตเมื่อ 2026-09-08) | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-14 (สูง) — แจ้งเตือนเมื่อไม่พบข้อมูลผู้ป่วยจาก HN\|acceptance-criteria.md § FR-14 AC-1]] | แสดงข้อความแจ้งเตือนชัดเจนว่าไม่พบข้อมูลผู้ป่วย **หยุดการแสดงผลทันที ไม่คืนข้อมูลใดๆ ต่อ** ไม่เรียกต่อไปยัง OP-06/OP-07 เพื่อป้องกันความเสี่ยงแสดงข้อมูลผิดคน **โดยช่องกรอก/ค้นหา HN ต้องยังคงพร้อมใช้งานอยู่บนหน้าจอเดิม (ไม่ reload ทั้งหน้า) เพื่อให้ผู้ใช้กรอก/ค้นหา HN ใหม่ในช่องเดิมได้ทันที** ([[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN\|api-spec.md § OP-05]]) |
| ป้องกันการเขียน/แก้ไขข้อมูลกลับเข้า HOSXP | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-01 (สูง) — Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น\|acceptance-criteria.md § NFR-01 AC-1]] | OP-05 เชื่อมต่อ HOSXP แบบอ่านอย่างเดียวเท่านั้น (บังคับที่ระดับ HOSXP Access Orchestrator ตาม [[../architecture#Component Diagram\|architecture.md § Component Diagram]]) ไม่มี operation ใดใน [[../api-spec]] ที่เขียน/แก้ไข/ลบ Patient |

## เอกสารอ้างอิง

- [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-04]],
  [[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|api-spec.md § OP-05]],
  [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-11]]
- [[../db-spec#2.1 User (ผู้ใช้ระบบ)|db-spec.md § 2.1 User]] — attribute "บทบาทผู้ใช้"/"สถานะบัญชี" ที่
  OP-04 อ่านจริงตั้งแต่ 2026-09-13 (แทน PatientAccessGrant เดิม),
  [[../db-spec#3.1 Patient (ผู้ป่วย)|db-spec.md § Patient]],
  [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § AuditLogEntry]]
- [[../../feature-list#1. กรอก/ค้นหา HN เพื่อระบุตัวผู้ป่วยและเชื่อมต่อข้อมูล HOSXP|feature-list.md § ฟีเจอร์ 1]]
- [[../technology-stack]] — ผลการตัดสินใจ technology stack ที่เอกสารนี้อ้างอิงชื่อ stack จริง (driver `mysql2`, MySQL `trackncd`, JWT ที่ backend ออกเอง, timeout/retry, ช่องทางรับค่า HN — *แก้ 2026-12-14: Cloud Firestore/Firebase Authentication เลิกใช้แล้ว*)
- [[firestore-data-model]] — **(ประวัติ เลิกใช้แล้ว 2026-12-14 — ปัจจุบันเป็นตาราง `users`/`audit_log_entries` ใน MySQL)** โครงสร้าง collection `users`/`auditLogEntries` เดิมที่
  OP-04 (อ่าน `userRole`/`accountStatus` ใน `users` — แก้ไขเมื่อ 2026-09-13, เลิกอ่าน
  `patientAccessGrants` แล้ว)/OP-11 (`auditLogEntries`) เคยอ่าน/เขียนในฟีเจอร์นี้
- [[../../user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|user-journey.md § Journey 1]]
- [[../../../03-testing/01-test-plan/test-cases/connect-identify-patient-hosxp|test-cases/connect-identify-patient-hosxp.md]]
- [[patient-basic-info]] — การออกแบบต่อเนื่องเมื่อ OP-05 สำเร็จ (ฟีเจอร์ 2)
- [[visit-history-lab-trend]] — การออกแบบต่อเนื่องหลังแสดงข้อมูลพื้นฐาน (ฟีเจอร์ 3)
- [[access-control-audit-log]] — รายละเอียดกลไกควบคุมสิทธิ์/audit log แบบ cross-cutting (ฟีเจอร์ 6)
