# สถาปัตยกรรมระบบ (Architecture)

เอกสารนี้อธิบายสถาปัตยกรรมระดับ **hi-level (logical/conceptual)** ของระบบแสดงประวัติการรักษาและ
วิเคราะห์ความเสี่ยงโรคแทรกซ้อนผู้ป่วย NCDs (เชื่อมต่อ HOSXP) แปลงมาจาก [[feature-list]] และ
[[user-journey]] (ซึ่งอ้างอิงมาจาก [[backlog]] และเอกสาร spec ต้นทาง
[[20260822-01-ncd-visit-history-complication-risk-hosxp]]) เป็น component หลักของระบบและ
data flow ระหว่าง component เหล่านั้น

> **หมายเหตุสำคัญเรื่องขอบเขตเอกสาร**: ตรวจสอบแล้วเมื่อ 2026-08-26 ว่า
> [[technology-stack]] ยังไม่มีไฟล์/เนื้อหาใดๆ (ยังไม่ตัดสินใจเรื่อง tech stack) เอกสารนี้จึงเขียนใน
> ระดับ **logical component** ล้วนๆ — ไม่ระบุชื่อ framework, ภาษาโปรแกรม, database engine หรือ
> hosting/cloud provider ใดๆ ทั้งสิ้น ประเด็นเชิงเทคนิคที่ต้องตัดสินใจภายหลังถูกรวบรวมไว้ในหัวข้อ
> [[#ประเด็นรอตัดสินใจ]] ท้ายเอกสาร หากมีการเติมเนื้อหาลงใน `technology-stack.md` ในอนาคต ให้กลับมา
> ทบทวนเอกสารนี้อีกครั้งว่าควรอ้างอิงชื่อ stack จริงหรือไม่

## ภาพรวม

ระบบมีผู้ใช้งานหลักคือแพทย์/พยาบาลคลินิก NCD ที่ต้องเข้าสู่ระบบก่อน ([[user-journey#Journey 3: ผู้ใช้เข้าสู่ระบบก่อนใช้งาน (Provider ID กระทรวงสาธารณสุข หรือ HOSXP)|Journey 3]])
จากนั้นเปิดดูข้อมูลผู้ป่วยรายหนึ่งโดยรับค่า HN มาจากโปรแกรม HOSXP ที่ใช้งานอยู่จริง
([[user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|Journey 1]])
ระบบจะ**อ่านข้อมูลจากฐานข้อมูล HOSXP แบบ read-only เท่านั้น** (ห้ามเขียน/แก้ไขกลับเข้า HOSXP ไม่ว่า
กรณีใด) เพื่อดึงข้อมูลผู้ป่วยและประวัติ visit/ผล lab มาแสดงผล แล้ววิเคราะห์ความเสี่ยงโรคแทรกซ้อนแบบ
rule-based เทียบกับเกณฑ์ทางคลินิกที่ผ่านการรับรองไว้ล่วงหน้า
([[user-journey#Journey 2: บุคลากรทางการแพทย์ทบทวนและรับรองเกณฑ์ความเสี่ยงโรคแทรกซ้อน NCDs|Journey 2]])
โดยตลอดกระบวนการต้องมีการควบคุมสิทธิ์การเข้าถึงและบันทึก audit log กำกับทุกครั้ง

ระบบมีจุดเชื่อมต่อกับภายนอกที่สำคัญ 2 จุด ซึ่งทั้งคู่ไม่ได้อยู่ภายใต้การควบคุมของระบบนี้เอง:
1. **ฐานข้อมูล HOSXP** — ระบบเดิมของโรงพยาบาล เชื่อมต่อแบบอ่านอย่างเดียว (read-only)
2. **บริการยืนยันตัวตนของกระทรวงสาธารณสุข** — สำหรับ login ด้วย Provider ID (ทางเลือกคู่ขนานกับ
   การ login ด้วย credential ของ HOSXP)

## Logical Components และขอบเขตความรับผิดชอบ

| Component | ขอบเขตความรับผิดชอบ | เกี่ยวข้องกับฟีเจอร์ ([[feature-list]]) |
|---|---|---|
| **ฝั่งไคลเอนต์ (Client)** | ส่วนติดต่อผู้ใช้ที่แพทย์/พยาบาลใช้งานโดยตรง: รับค่า HN ที่ส่งมาจาก HOSXP เป็นจุดเริ่มต้นของ session, แสดงหน้าจอเข้าสู่ระบบ, แสดงข้อมูลผู้ป่วย/ประวัติ/ผลวิเคราะห์, แสดงข้อความแจ้งเตือน/error ทุกประเภทให้ผู้ใช้เห็นชัดเจน ไม่ทำ business logic หรือเข้าถึงฐานข้อมูลใดๆ โดยตรงเอง | ฟีเจอร์ 1, 2, 3, 5, 7 |
| **ส่วนยืนยันตัวตนและจัดการสิทธิ์ (Authentication & Authorization)** | ตรวจสอบตัวตนผู้ใช้ทั้ง 2 เส้นทาง (Provider ID ผ่านบริการภายนอก / credential ของ HOSXP แบบ read-only), ออก session ให้ผู้ใช้ที่ผ่านการยืนยันตัวตนแล้ว, ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วยรายบุคคลก่อนอนุญาตทุก request | ฟีเจอร์ 6, 7 |
| **ส่วนเชื่อมต่อและดึงข้อมูลจาก HOSXP (HOSXP Access Orchestrator)** | เป็น**จุดเดียว**ในระบบที่คุยกับฐานข้อมูล HOSXP โดยตรง (บังคับ read-only ที่ระดับ component นี้เท่านั้น ห้าม component อื่นเชื่อมตรงเอง) รับผิดชอบดึงข้อมูลผู้ป่วยตาม HN, ดึงประวัติ visit ทั้งหมด, กรอง visit ที่มีผล lab แนบ, เลือก 3 visit ล่าสุด, ดึงรายละเอียดผล lab ต่อ visit, ตรวจจับสถานะการเชื่อมต่อ (สำเร็จ/ไม่สำเร็จ/ไม่พบข้อมูล) และแปลงเป็นสถานะที่ชัดเจนส่งกลับ | ฟีเจอร์ 1, 2, 3 |
| **เครื่องมือวิเคราะห์ความเสี่ยงแบบ rule-based (Risk Analysis Engine)** | อ่านเกณฑ์ทางคลินิก (threshold) ที่ผ่านการรับรองแล้ว แล้วเทียบกับค่าผล lab ของแต่ละ visit ทีละเกณฑ์แบบ rule-based, ระบุ flag ความเสี่ยง/สาเหตุ/ชื่อโรคแทรกซ้อน, ตรวจจับกรณีข้อมูลขาดและทำเครื่องหมาย "ข้อมูลไม่เพียงพอ" เฉพาะเกณฑ์ที่ขาดโดยไม่กระทบเกณฑ์อื่น | ฟีเจอร์ 4, 5 |
| **ส่วนจัดการเกณฑ์ทางคลินิก (Clinical Criteria Management)** | ให้บุคลากรทางการแพทย์กำหนด/ทบทวน/ปรับปรุงเกณฑ์ threshold ของ 6 กลุ่มโรค NCDs ตามรหัส ICD-10 และบันทึกสถานะการรับรอง (รอรับรอง/รับรองแล้ว) ก่อนให้ Risk Analysis Engine นำไปใช้งานจริง | ฟีเจอร์ 4 |
| **ส่วนบันทึก audit log (Audit Logging)** | บันทึกการเข้าถึงข้อมูลผู้ป่วยทุกครั้งโดยอัตโนมัติ (HN ใด, ผู้ใช้ใด, เมื่อใด) เพื่อรองรับการตรวจสอบย้อนหลัง ทำงานเป็น cross-cutting concern ที่ถูกเรียกจาก component อื่นทุกครั้งที่มีการเข้าถึงข้อมูลผู้ป่วยสำเร็จ | ฟีเจอร์ 6 |
| **ที่เก็บข้อมูลของระบบ (Application Data Store)** | ที่เก็บข้อมูลที่ระบบนี้เป็นเจ้าของเอง (ไม่ใช่ HOSXP) ได้แก่ เกณฑ์ทางคลินิกและสถานะการรับรอง, audit log การเข้าถึงข้อมูลผู้ป่วย, ข้อมูลสิทธิ์การเข้าถึง/สิทธิ์ผู้ใช้ที่จำเป็นต่อการตรวจสอบใน Authorization | ฟีเจอร์ 4, 6 |
| **ฐานข้อมูล HOSXP (ภายนอก, read-only)** | ระบบเดิมของโรงพยาบาลที่มีอยู่แล้วจริง เป็นแหล่งความจริงเดียวของข้อมูลผู้ป่วย/visit/ผล lab/credential ผู้ใช้ (username-password ของ HOSXP) — อยู่นอกการควบคุมของระบบนี้ ระบบนี้เข้าถึงได้แบบอ่านอย่างเดียวเท่านั้น | ฟีเจอร์ 1, 3, 6, 7 |
| **บริการยืนยันตัวตนภายนอกของกระทรวงสาธารณสุข (External Identity Verification Service)** | บริการภายนอกของกระทรวงสาธารณสุขสำหรับยืนยันตัวตนด้วย Provider ID — อยู่นอกการควบคุมของระบบนี้เช่นกัน ระบบนี้เป็นเพียงผู้เรียกใช้ (consumer) ผ่านช่องทางที่ปลอดภัย | ฟีเจอร์ 7 |

## Component Diagram

```mermaid
flowchart LR
    User(["แพทย์/พยาบาลคลินิก NCD"])

    subgraph ClientLayer["ฝั่งไคลเอนต์ (Client)"]
        UI["ส่วนติดต่อผู้ใช้ (UI)"]
    end

    subgraph BackendLayer["บริการฝั่งเซิร์ฟเวอร์ (Backend Service)"]
        AUTH["ส่วนยืนยันตัวตนและจัดการสิทธิ์<br/>(Authentication & Authorization)"]
        GATEWAY["ส่วนเชื่อมต่อและดึงข้อมูลจาก HOSXP<br/>(HOSXP Access Orchestrator, read-only เท่านั้น)"]
        ENGINE["เครื่องมือวิเคราะห์ความเสี่ยงแบบ rule-based<br/>(Risk Analysis Engine)"]
        CRITERIA["ส่วนจัดการเกณฑ์ทางคลินิก<br/>(Clinical Criteria Management)"]
        AUDIT["ส่วนบันทึก audit log<br/>(Audit Logging)"]
    end

    APPDB[("ที่เก็บข้อมูลของระบบ<br/>(Application Data Store)<br/>เกณฑ์คลินิก / audit log / สิทธิ์ผู้ใช้")]
    HOSXPDB[("ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only เท่านั้น)")]
    IDP["บริการยืนยันตัวตนภายนอก<br/>ของกระทรวงสาธารณสุข<br/>(External Identity Verification Service)"]

    User --> UI
    UI --> AUTH
    UI --> GATEWAY

    AUTH -- ยืนยันตัวตนด้วย Provider ID --> IDP
    AUTH -- ตรวจสอบ credential แบบ read-only --> HOSXPDB
    AUTH -- ตรวจสอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย --> APPDB
    AUTH --> AUDIT

    GATEWAY -- อ่านข้อมูลผู้ป่วย/visit/ผล lab แบบ read-only --> HOSXPDB
    GATEWAY --> ENGINE
    GATEWAY --> AUDIT
    GATEWAY --> UI

    ENGINE -- อ่านเกณฑ์ที่รับรองแล้ว --> APPDB
    ENGINE --> UI

    CRITERIA -- จัดเก็บ/ปรับปรุงเกณฑ์ --> APPDB

    AUDIT -- บันทึก log --> APPDB
```

**หลักการสำคัญที่ diagram นี้บังคับใช้**: มีเพียง **HOSXP Access Orchestrator** และ
**Authentication & Authorization** (เฉพาะตอนตรวจสอบ credential ของ HOSXP) เท่านั้นที่เชื่อมต่อ
ฐานข้อมูล HOSXP โดยตรง และทุกการเชื่อมต่อนั้นเป็น **read-only เท่านั้น** (NFR-01) — component อื่น
ทั้งหมดต้องเข้าถึงข้อมูล HOSXP ผ่าน 2 component นี้เท่านั้น ไม่เชื่อมตรงเอง

## Data Flow Diagrams

### Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD

อ้างอิง [[user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|Journey 1]]
ครอบคลุมฟีเจอร์ 1, 2, 3, 5, 6 ([[feature-list]])

```mermaid
sequenceDiagram
    actor User as แพทย์/พยาบาล
    participant Client as ฝั่งไคลเอนต์ (Client)
    participant Auth as Backend: ตรวจสอบสิทธิ์<br/>(Authorization)
    participant GW as Backend: ตัวเชื่อมต่อ HOSXP<br/>(HOSXP Access Orchestrator)
    participant HOSXP as ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only)
    participant Engine as Backend: เครื่องมือวิเคราะห์<br/>ความเสี่ยง (Risk Analysis Engine)
    participant AppDB as ที่เก็บข้อมูลระบบ<br/>(Application Data Store)
    participant Audit as Backend: บันทึก<br/>Audit Log

    User->>Client: เปิดหน้าจอผู้ป่วยจาก HOSXP (ส่งค่า HN) (FR-01)
    Client->>Auth: ตรวจสอบสิทธิ์เข้าถึงข้อมูลผู้ป่วยรายนี้ (NFR-02)
    Auth->>AppDB: อ่านสิทธิ์การเข้าถึงของผู้ใช้
    AppDB-->>Auth: ผลตรวจสอบสิทธิ์

    alt ไม่มีสิทธิ์
        Auth-->>Client: ปฏิเสธการเข้าถึง + แจ้งเตือน (NFR-02)
        Client-->>User: แสดงข้อความปฏิเสธการเข้าถึง
    else มีสิทธิ์
        Auth-->>Client: อนุญาต
        Client->>GW: ขอข้อมูลผู้ป่วยตาม HN
        GW->>HOSXP: เชื่อมต่อแบบ read-only เพื่อดึงข้อมูลผู้ป่วย (FR-02, NFR-01)
        alt เชื่อมต่อไม่สำเร็จ
            HOSXP-->>GW: connection error / timeout
            GW-->>Client: แจ้งเตือนเชื่อมต่อ HOSXP ไม่ได้ + คำแนะนำเบื้องต้น (NFR-08)
            Client-->>User: แสดงข้อความแจ้งเตือน
        else เชื่อมต่อสำเร็จ
            HOSXP-->>GW: ผลค้นหาผู้ป่วยตาม HN
            alt ไม่พบผู้ป่วย
                GW-->>Client: แจ้งเตือนไม่พบข้อมูลผู้ป่วย หยุดการแสดงผลทันที (FR-14)
                Client-->>User: แสดงข้อความไม่พบผู้ป่วย
            else พบผู้ป่วย
                GW-->>Client: ข้อมูลพื้นฐานผู้ป่วย (FR-10)
                Client-->>User: แสดงข้อมูลพื้นฐานผู้ป่วยเพื่อยืนยันตัวตน
                Client->>GW: ขอประวัติ visit และผล lab
                GW->>HOSXP: ดึงประวัติ visit ทั้งหมด (FR-03)
                alt เชื่อมต่อไม่สำเร็จระหว่างดึงประวัติ
                    HOSXP-->>GW: connection error / timeout
                    GW-->>Client: แจ้งเตือนเชื่อมต่อ HOSXP ไม่ได้แทนการแสดงประวัติเปล่า (NFR-08)
                    Client-->>User: แสดงข้อความแจ้งเตือน
                else เชื่อมต่อสำเร็จ
                    HOSXP-->>GW: รายการ visit ทั้งหมด
                    GW->>GW: กรอง visit ที่มีผล lab แนบ + เลือก 3 รายการล่าสุด (FR-04, FR-05)
                    GW-->>Client: ประวัติ 3 visit ล่าสุด + รายละเอียดผล lab (FR-06, NFR-03)
                    Client-->>User: แสดงประวัติและผล lab เพื่อเปรียบเทียบแนวโน้ม
                    Client->>Engine: ส่งผล lab ของแต่ละ visit เพื่อวิเคราะห์ (FR-08)
                    Engine->>AppDB: อ่านเกณฑ์ทางคลินิกที่ได้รับการรับรองแล้ว (FR-07, NFR-04)
                    AppDB-->>Engine: เกณฑ์ (threshold) ต่อกลุ่มโรค
                    Engine->>Engine: เทียบค่าผล lab กับเกณฑ์แบบ rule-based ทีละเกณฑ์
                    opt เกณฑ์บางรายการขาดค่าผล lab ที่จำเป็น
                        Engine->>Engine: ทำเครื่องหมาย "ข้อมูลไม่เพียงพอ" เฉพาะเกณฑ์นั้น<br/>ห้าม default เป็นไม่เสี่ยง ไม่กระทบเกณฑ์อื่น (FR-15)
                    end
                    Engine-->>Client: ผลวิเคราะห์ (flag ความเสี่ยง / ข้อมูลไม่เพียงพอ) (FR-09, FR-15)
                    Client-->>User: แสดง flag/คำเตือนพร้อมค่า lab ที่เป็นสาเหตุและชื่อโรคแทรกซ้อน
                    Client->>Audit: บันทึกการเข้าถึงข้อมูลผู้ป่วย (HN, ผู้ใช้, เวลา) (NFR-05)
                    Audit->>AppDB: จัดเก็บ audit log
                end
            end
        end
    end
```

### Journey 2: บุคลากรทางการแพทย์ทบทวนและรับรองเกณฑ์ความเสี่ยงโรคแทรกซ้อน NCDs

อ้างอิง [[user-journey#Journey 2: บุคลากรทางการแพทย์ทบทวนและรับรองเกณฑ์ความเสี่ยงโรคแทรกซ้อน NCDs|Journey 2]]
ครอบคลุมฟีเจอร์ 4 ([[feature-list]])

```mermaid
sequenceDiagram
    actor Staff as บุคลากรทางการแพทย์<br/>(ผู้รับรองเกณฑ์)
    participant Client as ฝั่งไคลเอนต์ (Client)<br/>หน้าจอจัดการเกณฑ์
    participant Auth as Backend: ตรวจสอบสิทธิ์
    participant Criteria as Backend: จัดการเกณฑ์<br/>ทางคลินิก (Criteria Management)
    participant AppDB as ที่เก็บข้อมูลระบบ<br/>(Application Data Store)

    Staff->>Client: เปิดหน้าจอกำหนด/ทบทวนเกณฑ์กลุ่มโรค NCDs (FR-07)
    Client->>Auth: ตรวจสอบสิทธิ์การจัดการเกณฑ์
    Auth-->>Client: อนุญาต
    Client->>Criteria: บันทึกเกณฑ์ (threshold) ของแต่ละกลุ่มโรค 6 กลุ่มตาม ICD-10 (FR-07)
    Criteria->>AppDB: จัดเก็บเกณฑ์ สถานะ "รอการรับรอง"
    Staff->>Client: ทบทวนเกณฑ์ที่กำหนดไว้ตามหลักคลินิก (NFR-04)

    alt เกณฑ์ไม่ผ่านการรับรอง
        Client->>Criteria: ส่งข้อเสนอแนะ/ขอปรับปรุงเกณฑ์
        Criteria->>AppDB: ปรับปรุงเกณฑ์ (สถานะยังคงรอการรับรอง) (FR-07)
        Note over Staff,AppDB: วนทบทวนซ้ำจนกว่าจะผ่านการรับรอง
    else เกณฑ์ผ่านการรับรอง
        Client->>Criteria: ยืนยันการรับรองเกณฑ์ (NFR-04)
        Criteria->>AppDB: เปลี่ยนสถานะเกณฑ์เป็น "รับรองแล้ว" พร้อมผู้รับรอง/เวลา
    end

    Note over AppDB: เฉพาะเกณฑ์สถานะ "รับรองแล้ว" เท่านั้นที่ Risk Analysis Engine<br/>นำไปใช้วิเคราะห์ความเสี่ยงจริงใน Journey 1
```

### Journey 3: ผู้ใช้เข้าสู่ระบบก่อนใช้งาน (Provider ID กระทรวงสาธารณสุข หรือ HOSXP)

อ้างอิง [[user-journey#Journey 3: ผู้ใช้เข้าสู่ระบบก่อนใช้งาน (Provider ID กระทรวงสาธารณสุข หรือ HOSXP)|Journey 3]]
ครอบคลุมฟีเจอร์ 7 ([[feature-list]]) — เกิดขึ้นระดับ session ก่อนเริ่ม Journey 1 เสมอ

```mermaid
sequenceDiagram
    actor User as แพทย์/พยาบาล
    participant Client as ฝั่งไคลเอนต์ (Client)<br/>หน้าจอเข้าสู่ระบบ
    participant Auth as Backend: ยืนยันตัวตน<br/>(Authentication)
    participant IDP as บริการยืนยันตัวตนภายนอก<br/>ของกระทรวงสาธารณสุข
    participant HOSXP as ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only)

    User->>Client: เปิดหน้าจอเข้าสู่ระบบ + เลือกวิธีอย่างเท่าเทียม (FR-13)

    alt เลือก Provider ID กระทรวงสาธารณสุข
        Client->>Auth: ขอเข้าสู่ระบบด้วย Provider ID (FR-11)
        Auth->>IDP: ยืนยันตัวตนผ่านช่องทางที่ปลอดภัย (NFR-06)
        alt บริการภายนอกไม่พร้อมใช้งาน
            IDP-->>Auth: ไม่สามารถเชื่อมต่อได้
            Auth-->>Client: แจ้งเตือน + แนะนำให้เข้าสู่ระบบด้วย HOSXP แทน (NFR-07)
            Client-->>User: แสดงคำแนะนำให้ใช้ HOSXP แทน
        else บริการภายนอกพร้อมใช้งาน
            IDP-->>Auth: ผลการยืนยันตัวตน
            alt ยืนยันตัวตนไม่สำเร็จ
                Auth-->>Client: แจ้งข้อผิดพลาด ให้เลือกวิธีเข้าสู่ระบบใหม่
                Client-->>User: แสดงข้อความแจ้งเตือน
            else ยืนยันตัวตนสำเร็จ แต่ไม่พบ Provider ID ผูกกับบัญชี
                Auth-->>Client: แจ้งเตือนไม่พบ Provider ID + แนะนำให้ใช้ HOSXP แทนทันที (FR-11)
                Client-->>User: แสดงคำแนะนำให้ใช้ HOSXP แทน
            else สำเร็จและพบ Provider ID
                Auth-->>Client: เข้าสู่ระบบสำเร็จ (session)
                Client-->>User: เข้าใช้งานฟีเจอร์อื่นต่อ (เริ่ม Journey 1)
            end
        end
    else เลือก username/password ของ HOSXP
        Client->>Auth: ขอเข้าสู่ระบบด้วย credential ของ HOSXP (FR-12)
        Auth->>HOSXP: ตรวจสอบ credential แบบ read-only เท่านั้น (NFR-01)
        alt เชื่อมต่อ HOSXP ไม่สำเร็จ
            HOSXP-->>Auth: connection error / timeout
            Auth-->>Client: แจ้งเตือนเชื่อมต่อ HOSXP ไม่ได้ + ให้เลือกวิธีเข้าสู่ระบบใหม่ (NFR-08)
            Client-->>User: แสดงข้อความแจ้งเตือน
        else เชื่อมต่อสำเร็จ
            HOSXP-->>Auth: ผลตรวจสอบ credential
            alt ยืนยันตัวตนไม่สำเร็จ
                Auth-->>Client: แจ้งข้อผิดพลาด ให้เลือกวิธีเข้าสู่ระบบใหม่
                Client-->>User: แสดงข้อความแจ้งเตือน
            else สำเร็จ
                Auth-->>Client: เข้าสู่ระบบสำเร็จ (session)
                Client-->>User: เข้าใช้งานฟีเจอร์อื่นต่อ (เริ่ม Journey 1)
            end
        end
    end
```

## NFR Mapping

ตารางสรุปว่า Component ใดใน [[#Component Diagram]] รับผิดชอบหลักต่อ NFR แต่ละข้อใน [[backlog]]
และแนวทางเชิงหลักการ (ไม่ระบุ technology) ที่ต้องคำนึงถึงเมื่อออกแบบรายละเอียดในชั้นถัดไป

| รหัส NFR | คำอธิบายสั้น | Component ที่รับผิดชอบหลัก | แนวทางเชิงหลักการ |
|---|---|---|---|
| NFR-01 | Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น | HOSXP Access Orchestrator, Authentication & Authorization (เฉพาะตอนตรวจสอบ credential HOSXP) | จำกัดสิทธิ์การเชื่อมต่อ HOSXP ให้เป็นแบบอ่านอย่างเดียวที่ระดับ component ที่คุยกับ HOSXP โดยตรงเท่านั้น ห้าม component อื่นเชื่อมตรงเอง และห้ามมี operation เขียน/แก้ไข/ลบใดๆ ในเส้นทางนี้ |
| NFR-02 | Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วย | Authentication & Authorization | ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วยรายบุคคลก่อนทุก request ที่จะไปถึง HOSXP Access Orchestrator หรือ Risk Analysis Engine ปฏิเสธและแจ้งเตือนทันทีหากไม่มีสิทธิ์ |
| NFR-03 | Performance: แสดงผลรวดเร็วเพียงพอต่อ workflow ตรวจผู้ป่วย | HOSXP Access Orchestrator, Client | จำกัดปริมาณข้อมูลที่ดึงต่อครั้งให้ตรงกับสิ่งที่ต้องแสดงจริง (เฉพาะ 3 visit ล่าสุดที่มีผล lab) ออกแบบขั้นตอนกรอง/เลือกข้อมูลให้มีประสิทธิภาพ และให้ Client แสดงผลทันทีที่ข้อมูลพร้อมโดยไม่ต้องรอทุกขั้นตอนเสร็จพร้อมกันหากไม่จำเป็น |
| NFR-04 | Reliability/Data Accuracy: เกณฑ์คลินิกต้องผ่านการรับรองจากบุคลากรทางการแพทย์ | Clinical Criteria Management, Application Data Store | เก็บสถานะเกณฑ์แยกกัน ("รอการรับรอง" / "รับรองแล้ว") บังคับให้ Risk Analysis Engine อ่านและใช้ได้เฉพาะเกณฑ์สถานะ "รับรองแล้ว" เท่านั้น ห้ามใช้เกณฑ์ที่ยังไม่ผ่านการรับรองไปวิเคราะห์ผู้ป่วยจริงเด็ดขาด |
| NFR-05 | Auditability: บันทึก log การเข้าถึงข้อมูลผู้ป่วย | Audit Logging, Application Data Store | บันทึก log โดยอัตโนมัติทุกครั้งที่มีการเข้าถึงข้อมูลผู้ป่วยสำเร็จ (ไม่ขึ้นกับการกระทำของผู้ใช้) เก็บอย่างน้อย HN, ผู้ใช้, เวลา แยกที่เก็บออกจาก Application Data Store ส่วนอื่นเชิงตรรกะเพื่อรองรับการตรวจสอบย้อนหลังโดยไม่ถูกแก้ไข |
| NFR-06 | Security: ช่องทางยืนยันตัวตนกับกระทรวงฯ ต้องปลอดภัย | Authentication & Authorization, External Identity Verification Service (ภายนอก) | ส่งข้อมูลยืนยันตัวตนผ่านช่องทางที่เข้ารหัสเสมอ ไม่บันทึก/แคช credential ของผู้ใช้ไว้ในระบบโดยไม่จำเป็น |
| NFR-07 | Availability: login ด้วย HOSXP ยังใช้งานได้แม้ระบบ Provider ID ล่ม | Authentication & Authorization | ออกแบบ 2 เส้นทางยืนยันตัวตน (Provider ID / HOSXP) ให้เป็นอิสระจากกันโดยสมบูรณ์ ไม่มี dependency ข้ามเส้นทาง เมื่อเส้นทาง Provider ID ล้มเหลว/ไม่พร้อมใช้งาน ต้อง fallback ให้ผู้ใช้เลือกเส้นทาง HOSXP ได้ทันทีโดยไม่กระทบการทำงานของเส้นทางนั้น |
| NFR-08 | Availability/Reliability: แจ้งเตือนเมื่อฐานข้อมูล HOSXP เชื่อมต่อไม่ได้/down | HOSXP Access Orchestrator, Authentication & Authorization (เฉพาะตอนตรวจสอบ credential HOSXP) | ทุกจุดที่เชื่อมต่อ HOSXP ต้องตรวจจับสถานะการเชื่อมต่อล้มเหลวอย่างชัดเจน (แยกจาก "ไม่พบข้อมูล") และส่ง error state ที่ชัดเจนกลับไปที่ Client เสมอ ไม่ปล่อยให้ค้างหน้าจอหรือแสดงข้อมูลเปล่า ครอบคลุมทั้งจุดดึงข้อมูลผู้ป่วย/ประวัติ/ผล lab (ฟีเจอร์ 1, 3) และจุดตรวจสอบ credential login ด้วย HOSXP (ฟีเจอร์ 7) |

## ประเด็นรอตัดสินใจ

รายการต่อไปนี้เป็นการตัดสินใจเชิงเทคนิคที่**ยังไม่เกิดขึ้น** เนื่องจาก [[technology-stack]] ยังไม่มี
เนื้อหา (ตรวจสอบล่าสุดเมื่อ 2026-08-26) จึงยังไม่สามารถระบุรายละเอียดระดับ implementation ได้ใน
เอกสารนี้ — ให้ผู้ที่ตัดสินใจเรื่อง tech stack กลับมาอ้างอิงหัวข้อนี้เมื่อเริ่มทำ `technology-stack.md`:

- **ช่องทางที่ Client รับค่า HN จาก HOSXP จริง** (FR-01): HOSXP ส่งค่า HN มาให้ Client ผ่านกลไกใด (เช่น เปิดหน้าต่าง/แท็บใหม่พร้อม parameter, เรียกผ่านโปรโตคอลเฉพาะ ฯลฯ) ยังไม่ได้ตัดสินใจ
- **แพลตฟอร์มของ Client** (เว็บ/desktop/มือถือ หรือหลายแพลตฟอร์มพร้อมกัน) และ framework ที่ใช้พัฒนา
- **Framework/ภาษาโปรแกรมของ Backend Service** และวิธีแบ่ง component ภายใน (deploy เป็นบริการเดียวหรือแยกหลายบริการ)
- **Database engine ของ Application Data Store** (เกณฑ์คลินิก, audit log, สิทธิ์ผู้ใช้) และวิธีเชื่อมต่อ/ไดรเวอร์เชื่อมต่อฐานข้อมูล HOSXP
- **กลไก caching หรือการ optimize เชิง performance** สำหรับ NFR-03 (ยังไม่ตัดสินใจว่าจะมี caching layer หรือไม่ และแบบใด)
- **ค่า timeout/retry policy เจาะจงเป็นตัวเลข** สำหรับ NFR-08 (spec ระบุไว้ชัดเจนแล้วว่ายังไม่กำหนดตัวเลข เพราะขึ้นกับการเลือก tech stack ภายหลัง)
- **กลไก session/token ของ Authentication & Authorization** (เช่น รูปแบบ session, อายุ session, การจัดเก็บ session)
- **Hosting/infrastructure/deployment** (on-premise ในโรงพยาบาล, cloud, หรือ hybrid) — มีนัยสำคัญเป็นพิเศษเพราะระบบต้องเข้าถึงฐานข้อมูล HOSXP ที่มักอยู่ภายในเครือข่ายโรงพยาบาล

## เอกสารอ้างอิง

- [[feature-list]] — ที่มาของ component/data flow ทั้งหมดในเอกสารนี้
- [[user-journey]] — ที่มาของ Data Flow Diagram ทั้ง 3 journey
- [[backlog]] — ที่มาของรหัส FR/NFR ทั้งหมดที่ใช้ mapping
- [[20260822-01-ncd-visit-history-complication-risk-hosxp]] — เอกสาร spec ต้นทาง
- [[technology-stack]] — จุดที่จะกำหนดรายละเอียดเชิงเทคนิคที่ระบุไว้ใน [[#ประเด็นรอตัดสินใจ]] เมื่อมีการตัดสินใจแล้วในอนาคต
