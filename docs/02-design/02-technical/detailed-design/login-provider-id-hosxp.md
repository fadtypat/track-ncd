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
                Auth-->>Client: เข้าสู่ระบบสำเร็จ + คืน session token<br/>และ "โทเคนต่ออายุ session" (refreshToken, ไม่บังคับ — เพิ่มเมื่อ 2026-12-12)
                Client->>Client: เก็บ session token + refreshToken ไว้ที่ที่เก็บ session ฝั่งไคลเอนต์<br/>(ดู § 1.1 ต่ออายุ session)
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
                Auth-->>Client: เข้าสู่ระบบสำเร็จ + คืน session token<br/>และ "โทเคนต่ออายุ session" (refreshToken, ไม่บังคับ — เพิ่มเมื่อ 2026-12-12)
                Client->>Client: เก็บ session token + refreshToken ไว้ที่ที่เก็บ session ฝั่งไคลเอนต์<br/>(ดู § 1.1 ต่ออายุ session)
                Client-->>User: เข้าใช้งานฟีเจอร์อื่นต่อ (เริ่ม Journey 1)
            end
        end
    end
```

> **หมายเหตุ (เพิ่มเมื่อ 2026-12-12)**: refreshToken ใน output ของ OP-02/OP-03 (และ
> [[login-email-password-self-registration|OP-16]]) เป็นค่าที่ส่งต่อให้ Client เท่านั้น **ไม่ persist** ลง entity
> ใดๆ (ไม่เพิ่ม attribute ใน LoginSession/User — [[../api-spec#OP-19 ต่ออายุ session|api-spec.md § OP-19]]) และเป็น
> attribute "ไม่บังคับ" — session ที่ออกโดยไม่มี refreshToken (เช่น session เก่าก่อนมีความสามารถนี้) ยังใช้งานได้ตามปกติ
> เพียงแต่ต่ออายุไม่ได้ (ดู § 1.1)

### 1.1 ต่ออายุ session อัตโนมัติเมื่อ session token หมดอายุ (OP-19)

*เพิ่มเมื่อ 2026-12-12* — พฤติกรรมเชิงเทคนิคระดับ session ที่แทรกระหว่างการใช้งานทุกฟีเจอร์ที่ต้อง login
([[../architecture#Journey 6: ต่ออายุ session อัตโนมัติเมื่อ session token หมดอายุ (technical flow)|architecture.md § Journey 6]],
[[../api-spec#OP-19 ต่ออายุ session|OP-19]]) **ไม่ใช่ฟีเจอร์แยกใน [[../../feature-list]] และไม่มี FR/NFR รองรับโดยตรง**
(ผู้ใช้เลือกไม่เพิ่ม requirement) จึงบันทึกไว้ในเอกสารนี้ร่วมกับฝั่ง session/login — ใช้ร่วมกับ session ที่ออกจาก
OP-02/OP-03/OP-16 ทั้งสามช่องทาง ไม่มี operation ใหม่ นอกจาก OP-19 และไม่แตะ entity ใดๆ

```mermaid
sequenceDiagram
    actor User as ผู้ใช้
    participant Client as ฝั่งไคลเอนต์ (Client)<br/>+ ที่เก็บ session ฝั่งไคลเอนต์
    participant Auth as Authentication & Authorization<br/>(OP-19 / operation ที่ต้อง login)
    participant IdSvc as บริการยืนยันตัวตนที่ออก session<br/>(ภายนอก)

    User->>Client: ใช้งานฟีเจอร์ที่ต้อง login
    Client->>Auth: operation ที่ต้อง login (แนบ session token ล่าสุด)
    Auth-->>Client: ปฏิเสธ: session หมดอายุ

    alt ไม่มี refreshToken ในที่เก็บ session (session เก่า)
        Client->>Client: ล้าง session ฝั่งไคลเอนต์
        Client-->>User: ออกจากระบบ ต้อง login ใหม่ (พฤติกรรมเดิม)
    else มี refreshToken
        Note over Client: single-flight: request อื่นที่ถูกปฏิเสธพร้อมกัน<br/>รอผลการต่ออายุครั้งเดียวร่วมกัน ไม่เรียกต่ออายุซ้ำ
        Client->>Auth: OP-19 ต่ออายุ session (ส่งเฉพาะ refreshToken ล่าสุด ไม่แนบ session token เดิม)
        Auth->>IdSvc: แลกโทเคนต่ออายุ (กุญแจอยู่ฝั่ง Backend เท่านั้น)

        alt เชื่อมต่อบริการยืนยันตัวตนไม่ได้ (ไม่ใช่การปฏิเสธโทเคน)
            IdSvc-->>Auth: ไม่สามารถเชื่อมต่อได้
            Auth-->>Client: ต่ออายุไม่สำเร็จเพราะเชื่อมต่อไม่ได้
            Client-->>User: แจ้งเตือน (คง session และ refreshToken เดิมไว้ ไม่ออกจากระบบ)
        else refreshToken ใช้ไม่ได้/หมดอายุ/ถูกเพิกถอน
            IdSvc-->>Auth: ปฏิเสธ
            Auth-->>Client: ปฏิเสธ: session หมดอายุ ต้อง login ใหม่
            Client->>Client: ล้าง session ฝั่งไคลเอนต์
            Client-->>User: ออกจากระบบ ให้ login ใหม่
        else แลกสำเร็จ
            IdSvc-->>Auth: session token ใหม่ + refreshToken ล่าสุด
            Auth-->>Client: session token ใหม่ + refreshToken ล่าสุด<br/>(ไม่ตรวจบทบาท/สถานะบัญชีซ้ำ, ไม่สร้าง audit log)
            Client->>Client: แทนที่ค่าเดิมทั้งสองค่าด้วยค่าล่าสุดเสมอ
            Client->>Auth: ลอง operation เดิมซ้ำ หนึ่งครั้ง ด้วย session token ใหม่
            Auth->>Auth: ตรวจ session/บทบาท/สถานะบัญชีตามปกติ (NFR-02 ที่ OP-04)
            Auth-->>Client: ผลลัพธ์ตามปกติ หรือปฏิเสธตามสิทธิ์ปัจจุบัน<br/>(ถ้ายังถูกปฏิเสธ = ผลของ request นั้น ไม่ต่ออายุซ้ำ ไม่วนลูป)
            Client-->>User: แสดงผลต่อเนื่องโดยไม่ต้อง login ซ้ำ
        end
    end
```

**ตาราง Operation ↔ Entity ของ OP-19**: ไม่กระทบ entity ใดใน [[../db-spec|db-spec.md]] (ไม่สร้าง/แก้ไข LoginSession,
ไม่แตะ User, ไม่เรียก [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|OP-11]]) — refreshToken และ session
token เก็บเฉพาะฝั่ง Client

## 2. Operation ↔ Entity ที่กระทบ

| ลำดับ | Operation | Entity ที่กระทบ | ชนิดผลกระทบ | เงื่อนไข/ลำดับก่อน-หลัง |
|---|---|---|---|---|
| 1 | [[../api-spec#OP-01 เริ่มกระบวนการเข้าสู่ระบบด้วย Provider ID\|OP-01]] | ไม่มี (ไม่บันทึกข้อมูลใดๆ — ห้ามเก็บ credential ตาม NFR-06) | — | เรียกก่อน OP-02 เสมอ; อิสระจาก OP-03 โดยสมบูรณ์ (NFR-07) |
| 2 | [[../api-spec#OP-02 ยืนยันผลการเข้าสู่ระบบด้วย Provider ID\|OP-02]] | [[../db-spec#2.2 LoginSession (เซสชันการเข้าสู่ระบบ)\|LoginSession]] | สร้าง (เมื่อสำเร็จ) | เรียกต่อเนื่องจาก OP-01 เท่านั้น |
| 2 | OP-02 | [[../db-spec#2.1 User (ผู้ใช้ระบบ)\|User]] | แก้ไข ("Provider ID ที่ผูกบัญชี" — เฉพาะเมื่อยังไม่เคยมีค่า) | เกิดขึ้นเฉพาะเมื่อสำเร็จและพบ Provider ID (ครั้งแรกที่ผูกบัญชี) |
| 3 | [[../api-spec#OP-03 เข้าสู่ระบบด้วยบัญชี HOSXP\|OP-03]] | [[../db-spec#2.2 LoginSession (เซสชันการเข้าสู่ระบบ)\|LoginSession]] | สร้าง (เมื่อสำเร็จ) | อิสระจาก OP-01/OP-02 โดยสมบูรณ์ (FR-13) — เรียกได้ทุกครั้งโดยไม่ต้องผ่าน OP-01/OP-02 ก่อน |
| 3 | OP-03 | [[../db-spec#2.1 User (ผู้ใช้ระบบ)\|User]] | อ่าน (อ้างอิง "ชื่อผู้ใช้ HOSXP ที่อ้างอิง") | ตรวจสอบ credential กับ HOSXP โดยตรง **ห้ามเก็บ password ของ HOSXP ไว้ในระบบนี้** |
| 4 | [[../api-spec#OP-19 ต่ออายุ session\|OP-19]] *(เพิ่มเมื่อ 2026-12-12)* | ไม่มี (ไม่สร้าง/แก้ไข entity ใด, ไม่เรียก OP-11) | — | เรียกเฉพาะเมื่อ operation ที่ต้อง login ถูกปฏิเสธเพราะ session หมดอายุ และ Client มี refreshToken ที่ได้จาก OP-02/OP-03/OP-16; ไม่ต้อง login/ไม่แนบ session token เดิม; ไม่ตรวจบทบาท/สถานะบัญชีซ้ำ (ตรวจที่ OP-04 ของ request ที่ลองซ้ำตามเดิม) |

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

> **หมายเหตุ (เพิ่มเมื่อ 2026-12-12)**: การต่ออายุ session ผ่าน [[../api-spec#OP-19 ต่ออายุ session|OP-19]]
> **ไม่ทำให้เกิด LoginSession ใหม่และไม่เปลี่ยนสถานะของ LoginSession entity ใน diagram นี้** (ไม่ persist ใดๆ) —
> สถานะของ session ที่ Client ถืออยู่ระหว่างต่ออายุแสดงแยกใน § 3.3 ซึ่งเป็นสถานะฝั่ง Client ไม่ใช่ entity

### 3.2 User."Provider ID ที่ผูกบัญชี" (nullable → มีค่า)

```mermaid
stateDiagram-v2
    [*] --> ไม่มี_ProviderID_ผูกบัญชี : User ใหม่ (ยังไม่เคยเข้าสู่ระบบด้วย Provider ID)
    ไม่มี_ProviderID_ผูกบัญชี --> มี_ProviderID_ผูกบัญชี : OP-02 สำเร็จครั้งแรก (พบ Provider ID)
    มี_ProviderID_ผูกบัญชี --> มี_ProviderID_ผูกบัญชี : OP-02 สำเร็จครั้งถัดไป (ค่าเดิมไม่เปลี่ยน)
```

### 3.3 สถานะ session ฝั่ง Client (ไม่ใช่ entity — เพิ่มเมื่อ 2026-12-12)

สถานะเชิงพฤติกรรมของ session ที่ Client ถือ ตั้งแต่ login สำเร็จจนออกจากระบบ (ครอบคลุม session ที่ออกจาก
OP-02/OP-03/OP-16) ไม่ถูกจัดเก็บใน [[../db-spec|db-spec.md]] — "กำลังต่ออายุ" เป็นสถานะชั่วคราวเชิงตรรกะของ Client
(single-flight) ไม่ใช่สถานะที่ api-spec กำหนด

```mermaid
stateDiagram-v2
    state "ใช้งานได้ (มี refreshToken)" as ActiveRT
    state "ใช้งานได้ (ไม่มี refreshToken)" as ActiveNoRT
    state "กำลังต่ออายุ" as Renewing
    state "ออกจากระบบ (ล้าง session)" as LoggedOut

    [*] --> ActiveRT : OP-02/OP-03/OP-16 สำเร็จ + ได้ refreshToken
    [*] --> ActiveNoRT : login สำเร็จแต่ไม่ได้ refreshToken (session เก่า)
    ActiveRT --> Renewing : operation ที่ต้อง login ถูกปฏิเสธเพราะ session หมดอายุ
    Renewing --> ActiveRT : OP-19 สำเร็จ (แทนที่ session token + refreshToken ด้วยค่าล่าสุด<br/>แล้วลอง request เดิมซ้ำหนึ่งครั้ง)
    Renewing --> ActiveRT : เชื่อมต่อบริการต่ออายุไม่ได้ (คง session และ refreshToken เดิมไว้)
    Renewing --> LoggedOut : OP-19 ปฏิเสธ (refreshToken ใช้ไม่ได้/หมดอายุ/ถูกเพิกถอน)
    ActiveNoRT --> LoggedOut : operation ที่ต้อง login ถูกปฏิเสธเพราะ session หมดอายุ
    LoggedOut --> [*]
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
| *(เพิ่มเมื่อ 2026-12-12)* operation ที่ต้อง login ถูกปฏิเสธเพราะ session หมดอายุ และมี refreshToken | [[../api-spec#OP-19 ต่ออายุ session\|api-spec.md § OP-19]], [[../architecture#Journey 6: ต่ออายุ session อัตโนมัติเมื่อ session token หมดอายุ (technical flow)\|architecture.md § Journey 6]] | Client เรียก OP-19 ครั้งเดียวแบบ single-flight แล้วลอง request เดิมซ้ำ **หนึ่งครั้ง** ด้วย session token ล่าสุด; ผู้ใช้ไม่ต้อง login ซ้ำ |
| หลาย request ถูกปฏิเสธพร้อมกันเพราะ session หมดอายุ | OP-19 กฎทางธุรกิจ (single-flight) | ทุก request รอผลการต่ออายุครั้งเดียวร่วมกัน ไม่เรียก OP-19 ซ้ำต่อ request (refreshToken ที่ส่งไปแล้วอาจใช้ซ้ำไม่ได้) แล้วแต่ละ request ลองซ้ำ**หนึ่งครั้ง**ด้วย session token ใหม่ |
| ต่ออายุสำเร็จแต่ request ที่ลองซ้ำยังถูกปฏิเสธ | OP-19; architecture.md § Journey 6 หลักการข้อ 3 | ถือเป็นผลของ request นั้นตามปกติ (เช่น ปฏิเสธตามบทบาท/สถานะบัญชีปัจจุบันที่ OP-04) **ไม่ต่ออายุซ้ำ ไม่วนลูป** |
| refreshToken ใช้ไม่ได้/หมดอายุ/ถูกเพิกถอน/ไม่ส่งมา | OP-19 กรณี error | Client ล้าง session ฝั่งไคลเอนต์แล้วพาผู้ใช้ออกจากระบบให้ login ใหม่ |
| เชื่อมต่อบริการยืนยันตัวตนที่ใช้ต่ออายุไม่ได้ (ไม่ใช่การปฏิเสธโทเคน) | OP-19 กรณี error | แจ้งเตือนผู้ใช้ **คง session และ refreshToken เดิมไว้ ไม่ออกจากระบบ** (ต่างจากกรณีโทเคนถูกปฏิเสธ) ผู้ใช้ลองใหม่ภายหลังได้ |
| session เก่าที่ออกก่อนมีความสามารถนี้ (ไม่มี refreshToken) หมดอายุ | OP-19; refreshToken เป็น attribute ไม่บังคับใน OP-02/OP-03/OP-16 | ไม่เรียก OP-19; ออกจากระบบและต้อง login ใหม่เหมือนพฤติกรรมเดิม |
| บัญชีถูกระงับ/ปฏิเสธภายหลัง แต่ยังถือ refreshToken ที่ใช้ได้ | api-spec.md § OP-19 กฎ "ไม่ตรวจบทบาท/สถานะบัญชีซ้ำ"; NFR-02 | OP-19 ยังคืน session token ใหม่ได้ แต่ถูกกั้นที่ OP-04 ของ request ที่ลองซ้ำและ operation ถัดๆ ไปตามเดิม จึงไม่เปิดช่องเข้าถึงข้อมูลผู้ป่วย |
| การต่ออายุ session กับ audit log | OP-19; NFR-05 | ไม่สร้าง audit log (OP-11 ไม่ถูกเรียก) เพราะไม่ใช่การเข้าถึงข้อมูลผู้ป่วย |
| ห้ามส่งกุญแจเรียกบริการยืนยันตัวตนภายนอกให้ Client / ห้ามเก็บ refreshToken ที่ Backend | OP-19; NFR-06 | กุญแจอยู่ฝั่ง Backend เท่านั้น; ระบบไม่ persist refreshToken และไม่บันทึกลง log; Client ต้องเก็บค่าล่าสุดที่ได้รับกลับเสมอ |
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
- [[../api-spec#OP-19 ต่ออายุ session|api-spec.md § OP-19]],
  [[../architecture#Journey 6: ต่ออายุ session อัตโนมัติเมื่อ session token หมดอายุ (technical flow)|architecture.md § Journey 6]]
  — ที่มาของ § 1.1/§ 3.3 และ refreshToken ใน output ของ OP-02/OP-03 (เพิ่มเมื่อ 2026-12-12)
- [[connect-identify-patient-hosxp]] — journey ที่เริ่มต่อเนื่องหลังเข้าสู่ระบบสำเร็จ (ฟีเจอร์ 1, Journey 1)
- [[../technology-stack]] — ผลการตัดสินใจ technology stack ที่เอกสารนี้อ้างอิงชื่อ stack จริง (Firebase Authentication + custom provider, driver `mysql2`, timeout/retry, Cloud Firestore)
- [[firestore-data-model]] — โครงสร้าง collection `users` และ subcollection
  `users/{userId}/loginSessions` ใน Cloud Firestore ที่เก็บ User/LoginSession ของฟีเจอร์นี้จริง
- [[login-email-password-self-registration]] — ฟีเจอร์ 8 (เพิ่มเมื่อ 2026-09-11) ช่องทางเข้าสู่ระบบ
  เสริมที่ 3 (email/password) ที่สร้าง LoginSession entity เดียวกันผ่าน OP-16 (ไม่กระทบ FR-13/OP-01–03
  เดิมในเอกสารนี้แต่อย่างใด)
