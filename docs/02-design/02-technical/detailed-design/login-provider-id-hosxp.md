# Detailed Design: เข้าสู่ระบบด้วย Provider ID กระทรวงสาธารณสุขหรือ HOSXP

การออกแบบระดับ component ของ
[[../../feature-list#7. เข้าสู่ระบบด้วย Provider ID กระทรวงสาธารณสุขหรือ HOSXP|ฟีเจอร์ 7]] แปลงจาก
[[../api-spec#OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID|OP-01]],
[[../api-spec#OP-02 ยืนยันผลการเข้าสู่ระบบด้วย Provider ID|OP-02]],
[[../api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP|OP-03]] ใน [[../api-spec|api-spec.md]] อ้างอิง entity
จาก [[../db-spec|db-spec.md]] และ flow จาก
[[../../user-journey#Journey 3: ผู้ใช้เข้าสู่ระบบก่อนใช้งาน (Provider ID กระทรวงสาธารณสุข หรือ HOSXP)|Journey 3]]
ตรงกับ test case ใน
[[../../../03-testing/01-test-plan/test-cases/login-provider-id-hosxp|test-cases/login-provider-id-hosxp.md]]

หมายเหตุ: journey นี้เกิดขึ้นระดับ session (ครั้งเดียวก่อนเริ่มใช้งาน ไม่ผูกกับ HN ผู้ป่วยรายใดรายหนึ่ง)
และต้องเสร็จสมบูรณ์ก่อนที่ผู้ใช้จะเริ่ม [[connect-identify-patient-hosxp|Journey 1]] ได้

> **อัปเดตเมื่อ 2026-09-08**: [[../technology-stack]] ตัดสินใจครบทุกแกนแล้วเมื่อ 2026-09-07 —
> กลไก session/token ของ LoginSession คือ **Firebase Authentication** พร้อม custom provider สำหรับ
> เส้นทาง Provider ID/HOSXP (ไม่ใช่ built-in provider ของ Firebase — [[../technology-stack]] § 2.7)
> และการตรวจสอบ credential ของ OP-03 เชื่อมต่อ HOSXP ผ่าน driver `mysql2` พร้อม timeout 5 วินาที/
> retry 2 ครั้ง ([[../technology-stack]] § 2.5, § 2.10) เอกสารนี้ถูกปรับปรุงให้อ้างอิงชื่อ stack จริง
> ในจุดที่เกี่ยวข้องแล้ว

## 1. Sequence Diagram

```mermaid
sequenceDiagram
    actor User as แพทย์/พยาบาลคลินิก NCD
    participant Client as ฝั่งไคลเอนต์ (Client)<br/>หน้าจอเข้าสู่ระบบ
    participant Auth as Authentication & Authorization<br/>(OP-01/OP-02/OP-03)<br/>tech: Firebase Authentication + custom provider
    participant IDP as External Identity Verification<br/>Service (ภายนอก, Health ID/Provider ID)
    participant HOSXP as ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only)<br/>tech: driver mysql2, timeout 5s/retry 2
    participant AppDB as Application Data Store<br/>tech: Cloud Firestore

    User->>Client: เปิดหน้าจอเข้าสู่ระบบ + เลือกวิธีอย่างเท่าเทียม (FR-13)

    alt เลือก Provider ID กระทรวงสาธารณสุข
        Client->>Auth: OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID
        Auth->>IDP: ส่งต่อไปยัง Health ID ผ่านช่องทางเข้ารหัส (NFR-06)
        alt Health ID ไม่พร้อมใช้งาน
            IDP-->>Auth: ไม่สามารถเชื่อมต่อได้ (NFR-07)
            Auth-->>Client: แนะนำให้เลือก OP-03 (HOSXP) แทน โดยไม่หยุดชะงักทั้งหมด
            Client-->>User: แสดงคำแนะนำให้ใช้ HOSXP แทน
        else Health ID พร้อมใช้งาน
            IDP-->>Auth: ส่งต่อผู้ใช้ไปยืนยันตัวตนสำเร็จ
            User->>Client: ยืนยันตัวตนที่ Health ID (นอกระบบนี้)
            Client->>Auth: OP-02 ยืนยันผลการเข้าสู่ระบบด้วย Provider ID (reference จาก OP-01)
            alt ยืนยันตัวตนที่ Health ID ไม่สำเร็จ
                Auth-->>Client: แจ้ง error ทั่วไป ให้เลือกวิธีเข้าสู่ระบบใหม่ทั้งหมด
                Client-->>User: แสดงข้อความแจ้งเตือน (วนกลับไปเลือกวิธี)
            else ยืนยันตัวตนสำเร็จ แต่ไม่พบ Provider ID ผูกกับบัญชี
                Auth-->>Client: แจ้งเตือนเฉพาะเจาะจง + แนะนำ OP-03 ทันที<br/>(ไม่วนกลับไปหน้าเลือกวิธีทั้งหมด)
                Client-->>User: แสดงคำแนะนำให้ใช้ HOSXP แทน
            else สำเร็จและพบ Provider ID
                Auth->>Auth: ออก session token ผ่าน Firebase Authentication<br/>พร้อม custom provider สำหรับ Provider ID
                Auth->>AppDB: สร้าง LoginSession (วิธี = Provider ID)<br/>บันทึก "Provider ID ที่ผูกบัญชี" ลง User หากยังไม่เคยมี
                AppDB-->>Auth: LoginSession ที่สร้างแล้ว
                Auth-->>Client: เข้าสู่ระบบสำเร็จ
                Client-->>User: เข้าใช้งานฟีเจอร์อื่นต่อ (เริ่ม Journey 1)
            end
        end
    else เลือก username/password ของ HOSXP
        Client->>Auth: OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP (username, password)
        Auth->>HOSXP: ตรวจสอบ credential แบบ read-only เท่านั้น (NFR-01)<br/>ผ่าน driver mysql2, timeout 5 วินาที/retry 2 ครั้ง
        alt เชื่อมต่อ HOSXP ไม่สำเร็จ (ครบ 5 วินาที + retry 2 ครั้งแล้วยังไม่สำเร็จ)
            HOSXP-->>Auth: connection error / timeout
            Auth-->>Client: แจ้งเตือนเชื่อมต่อ HOSXP ไม่ได้ + คำแนะนำเบื้องต้น (NFR-08)<br/>ให้เลือกวิธีเข้าสู่ระบบใหม่
            Client-->>User: แสดงข้อความแจ้งเตือน
        else เชื่อมต่อสำเร็จ
            HOSXP-->>Auth: ผลตรวจสอบ credential
            alt username/password ไม่ถูกต้อง
                Auth-->>Client: แจ้ง error ทั่วไป ให้เลือกวิธีเข้าสู่ระบบใหม่
                Client-->>User: แสดงข้อความแจ้งเตือน
            else สำเร็จ
                Auth->>Auth: ออก session token ผ่าน Firebase Authentication<br/>พร้อม custom provider สำหรับ HOSXP
                Auth->>AppDB: สร้าง LoginSession (วิธี = HOSXP)
                AppDB-->>Auth: LoginSession ที่สร้างแล้ว
                Auth-->>Client: เข้าสู่ระบบสำเร็จ
                Client-->>User: เข้าใช้งานฟีเจอร์อื่นต่อ (เริ่ม Journey 1)
            end
        end
    end
```

## 2. Operation ↔ Entity ที่กระทบ

| ลำดับ | Operation | Entity ที่กระทบ | ชนิดผลกระทบ | เงื่อนไข/ลำดับก่อน-หลัง |
|---|---|---|---|---|
| 1 | [[../api-spec#OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID\|OP-01]] | ไม่มี (ไม่บันทึกข้อมูลใดๆ — ห้ามเก็บ credential ตาม NFR-06) | — | เรียกก่อน OP-02 เสมอ; อิสระจาก OP-03 โดยสมบูรณ์ (NFR-07) |
| 2 | [[../api-spec#OP-02 ยืนยันผลการเข้าสู่ระบบด้วย Provider ID\|OP-02]] | [[../db-spec#2.2 LoginSession (เซสชันการเข้าสู่ระบบ)\|LoginSession]] | สร้าง (เมื่อสำเร็จ) | เรียกต่อเนื่องจาก OP-01 เท่านั้น |
| 2 | OP-02 | [[../db-spec#2.1 User (ผู้ใช้ระบบ)\|User]] | แก้ไข ("Provider ID ที่ผูกบัญชี" — เฉพาะเมื่อยังไม่เคยมีค่า) | เกิดขึ้นเฉพาะเมื่อสำเร็จและพบ Provider ID (ครั้งแรกที่ผูกบัญชี) |
| 3 | [[../api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP\|OP-03]] | [[../db-spec#2.2 LoginSession (เซสชันการเข้าสู่ระบบ)\|LoginSession]] | สร้าง (เมื่อสำเร็จ) | อิสระจาก OP-01/OP-02 โดยสมบูรณ์ (FR-13) — เรียกได้ทุกครั้งโดยไม่ต้องผ่าน OP-01/OP-02 ก่อน |
| 3 | OP-03 | [[../db-spec#2.1 User (ผู้ใช้ระบบ)\|User]] | อ่าน (อ้างอิง "ชื่อผู้ใช้ HOSXP ที่อ้างอิง") | ตรวจสอบ credential กับ HOSXP โดยตรง **ห้ามเก็บ password ของ HOSXP ไว้ในระบบนี้** |

## 3. State Diagram

### 3.1 LoginSession.สถานะ (เซสชันที่สร้างโดย OP-02/OP-03/OP-16)

> **อัปเดตเมื่อ 2026-09-11 (ฟีเจอร์ 8)**: เพิ่ม transition จาก
> [[../api-spec#OP-16 เข้าสู่ระบบด้วย Email/Password|OP-16]] เข้ามาในไดอะแกรมนี้ เพราะสร้าง
> LoginSession entity เดียวกัน (เพียงคนละ "วิธีที่ใช้เข้าสู่ระบบ") — ดูรายละเอียด sequence เต็มของ
> OP-16 ที่ [[login-email-password-self-registration#1.1 สมัครสมาชิกและเข้าสู่ระบบ (OP-15/OP-16) — ผู้ใช้ทั่วไป|login-email-password-self-registration.md § 1.1]]

```mermaid
stateDiagram-v2
    [*] --> ใช้งานอยู่ : OP-02 สำเร็จ (วิธี = Provider ID)<br/>หรือ OP-03 สำเร็จ (วิธี = HOSXP)<br/>หรือ OP-16 สำเร็จ (วิธี = email-password)
    ใช้งานอยู่ --> สิ้นสุดแล้ว
    สิ้นสุดแล้ว --> [*]
```

> **หมายเหตุ (อัปเดตเมื่อ 2026-09-08)**: ไม่มี operation ใดใน [[../api-spec|api-spec.md]] ที่ทำให้เกิด
> transition "ใช้งานอยู่ → สิ้นสุดแล้ว" (เช่น operation ออกจากระบบ/logout) อย่างชัดเจน — เดิมช่องนี้เคย
> ระบุว่ารอ [[../technology-stack]] ตัดสินใจกลไก session/token ก่อน แต่ปัจจุบัน [[../technology-stack]]
> ตัดสินใจแล้วว่าใช้ **Firebase Authentication** ([[../technology-stack]] § 2.7) ซึ่งจัดการอายุ/การ
> หมดอายุของ token ให้อัตโนมัติในระดับกลไกของผู้ให้บริการเอง — สิ่งที่**ยังขาดจริง**คือ [[../api-spec]]
> ไม่มี operation "ออกจากระบบ/logout" ที่ผู้ใช้เรียกเองได้โดยตรง (คนละประเด็นจากกลไก token ที่ตัดสินใจ
> แล้ว) หากต้องการ operation นี้ในอนาคต ต้องรัน `sync-api-db` เพื่อพิจารณาเพิ่ม operation ใหม่ก่อน
> ไม่ใช่สิ่งที่เอกสารนี้ตัดสินใจเองได้

### 3.2 User."Provider ID ที่ผูกบัญชี" (nullable → มีค่า)

```mermaid
stateDiagram-v2
    [*] --> ไม่มี_ProviderID_ผูกบัญชี : User ใหม่ (ยังไม่เคยเข้าสู่ระบบด้วย Provider ID)
    ไม่มี_ProviderID_ผูกบัญชี --> มี_ProviderID_ผูกบัญชี : OP-02 สำเร็จครั้งแรก (พบ Provider ID)
    มี_ProviderID_ผูกบัญชี --> มี_ProviderID_ผูกบัญชี : OP-02 สำเร็จครั้งถัดไป (ค่าเดิมไม่เปลี่ยน)
```

## 4. Edge Case และวิธีจัดการ

| Edge Case | อ้างอิง | วิธีจัดการ |
|---|---|---|
| บริการ Health ID ไม่พร้อมใช้งาน | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-07 (สูง) — Availability: login ด้วย HOSXP ยังใช้งานได้แม้ระบบ Provider ID ล่ม\|acceptance-criteria.md § NFR-07 AC-1]] | แจ้งเตือนผู้ใช้ และแนะนำให้เลือก OP-03 (HOSXP) แทนทันที โดยไม่ให้การเข้าใช้งานระบบหยุดชะงักทั้งหมด |
| ยืนยันตัวตนที่ Health ID ไม่สำเร็จ (รหัสผ่านผิด/ยกเลิก/authorization code หมดอายุ) | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-11 (สูง) — เข้าสู่ระบบด้วย Provider ID ของกระทรวงสาธารณสุข\|acceptance-criteria.md § FR-11 AC-2]] | แจ้ง error ทั่วไป **วนกลับไปหน้าเลือกวิธีเข้าสู่ระบบทั้งหมด** (ระหว่าง OP-01/OP-03) |
| ยืนยันตัวตนที่ Health ID สำเร็จแต่ไม่พบ Provider ID ผูกกับบัญชี | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-11 (สูง) — เข้าสู่ระบบด้วย Provider ID ของกระทรวงสาธารณสุข\|acceptance-criteria.md § FR-11 AC-3]] | แจ้งเตือนเฉพาะเจาะจงว่าไม่พบ Provider ID และแนะนำ OP-03 **ทันทีโดยไม่วนกลับไปหน้าเลือกวิธีทั้งหมด** (ต่างจากกรณียืนยันตัวตนไม่สำเร็จ) |
| เชื่อมต่อฐานข้อมูล HOSXP ไม่สำเร็จระหว่างตรวจสอบ credential (OP-03) (ครบ 5 วินาที + retry 2 ครั้งแล้วยังไม่สำเร็จ — [[../technology-stack]] § 2.10) | [[../../../03-testing/01-test-plan/acceptance-criteria#1. เชื่อมต่อและระบุตัวผู้ป่วยจาก HOSXP\|acceptance-criteria.md § NFR-08 ในฟีเจอร์ 1 AC-3]] | แสดงข้อความแจ้งเตือนที่ชัดเจนพร้อมคำแนะนำเบื้องต้น แล้ววนกลับไปให้ผู้ใช้เลือกวิธีเข้าสู่ระบบใหม่ (เช่น ลองวิธี Provider ID แทน หากยังพร้อมใช้งาน) |
| username/password ของ HOSXP ไม่ถูกต้อง | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-12 (สูง) — เข้าสู่ระบบด้วย username/password ของ HOSXP (read-only)\|acceptance-criteria.md § FR-12 AC-2]] | แจ้ง error ทั่วไป ให้ผู้ใช้เลือกวิธีเข้าสู่ระบบใหม่ |
| ห้ามให้วิธีใดเป็นวิธีหลัก/สำรองของอีกวิธีโดยอัตโนมัติ | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-13 (สูง) — เลือกวิธีเข้าสู่ระบบได้อย่างเท่าเทียมทุกครั้ง\|acceptance-criteria.md § FR-13 AC-1]] | ผู้ใช้ต้องเป็นผู้เลือกเองทุกครั้งระหว่าง OP-01 กับ OP-03 — แม้ทุกกรณี error ข้างต้นจะ "แนะนำ" ให้ลองอีกวิธี แต่ไม่มี logic ใดสลับไปโดยอัตโนมัติ |
| ห้ามเก็บ/แคช credential ของผู้ใช้ | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-06 (สูง) — Security: ช่องทางยืนยันตัวตนกับระบบภายนอกของกระทรวงสาธารณสุขต้องปลอดภัย\|acceptance-criteria.md § NFR-06 AC-1]] | OP-01 ไม่มี field ที่ผู้ใช้กรอกในระบบนี้เอง (กรอกที่หน้าเว็บ Health ID โดยตรง); OP-03 เก็บได้เฉพาะ username ของ HOSXP อ้างอิง **ห้ามเก็บ password** |

## เอกสารอ้างอิง

- [[../api-spec#OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID|api-spec.md § OP-01]],
  [[../api-spec#OP-02 ยืนยันผลการเข้าสู่ระบบด้วย Provider ID|api-spec.md § OP-02]],
  [[../api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP|api-spec.md § OP-03]]
- [[../db-spec#2.1 User (ผู้ใช้ระบบ)|db-spec.md § User]],
  [[../db-spec#2.2 LoginSession (เซสชันการเข้าสู่ระบบ)|db-spec.md § LoginSession]]
- [[../../feature-list#7. เข้าสู่ระบบด้วย Provider ID กระทรวงสาธารณสุขหรือ HOSXP|feature-list.md § ฟีเจอร์ 7]]
- [[../../user-journey#Journey 3: ผู้ใช้เข้าสู่ระบบก่อนใช้งาน (Provider ID กระทรวงสาธารณสุข หรือ HOSXP)|user-journey.md § Journey 3]]
- [[../../../03-testing/01-test-plan/test-cases/login-provider-id-hosxp|test-cases/login-provider-id-hosxp.md]]
- [[connect-identify-patient-hosxp]] — journey ที่เริ่มต่อเนื่องหลังเข้าสู่ระบบสำเร็จ (ฟีเจอร์ 1, Journey 1)
- [[../technology-stack]] — ผลการตัดสินใจ technology stack ที่เอกสารนี้อ้างอิงชื่อ stack จริง (Firebase Authentication + custom provider, driver `mysql2`, timeout/retry, Cloud Firestore)
- [[firestore-data-model]] — โครงสร้าง collection `users` และ subcollection
  `users/{userId}/loginSessions` ใน Cloud Firestore ที่เก็บ User/LoginSession ของฟีเจอร์นี้จริง
- [[login-email-password-self-registration]] — ฟีเจอร์ 8 (เพิ่มเมื่อ 2026-09-11) ช่องทางเข้าสู่ระบบ
  เสริมที่ 3 (email/password) ที่สร้าง LoginSession entity เดียวกันผ่าน OP-16 (ไม่กระทบ FR-13/OP-01–03
  เดิมในเอกสารนี้แต่อย่างใด)
