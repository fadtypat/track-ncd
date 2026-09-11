# สถาปัตยกรรมระบบ (Architecture)

เอกสารนี้อธิบายสถาปัตยกรรมระดับ **hi-level (logical/conceptual)** ของระบบแสดงประวัติการรักษาและ
วิเคราะห์ความเสี่ยงโรคแทรกซ้อนผู้ป่วย NCDs (เชื่อมต่อ HOSXP) แปลงมาจาก [[feature-list]] และ
[[user-journey]] (ซึ่งอ้างอิงมาจาก [[backlog]] และเอกสาร spec ต้นทาง
[[20260822-01-ncd-visit-history-complication-risk-hosxp]]) เป็น component หลักของระบบและ
data flow ระหว่าง component เหล่านั้น

> **หมายเหตุสำคัญเรื่องขอบเขตเอกสาร (อัปเดตเมื่อ 2026-09-07)**: [[technology-stack]] ถูกตัดสินใจ
> ครบทุกแกนแล้วในวันนี้ผ่านการสัมภาษณ์ผู้ใช้จริง เอกสารนี้จึงถูกปรับปรุงให้อ้างอิงชื่อ technology จริง
> ในจุดที่เกี่ยวข้อง (ตาราง Logical Components, Component Diagram, NFR Mapping) โดยยังคงรักษาระดับ
> การอธิบายเป็น **logical component** เป็นหลัก (รายละเอียดระดับ implementation ยังคงเป็นงานของชั้น
> `detailed-design/` ต่อไป) หัวข้อ [[#ประเด็นรอตัดสินใจ]] เดิมถูกปรับเป็นตารางสรุปผลการตัดสินใจแล้ว
> ทั้งหมด — ไม่มีประเด็นเชิง tech stack ที่ยังค้างอยู่อีกในระดับ hi-level ดูเหตุผลเต็มที่ [[technology-stack]]
>
> **หมายเหตุความขัดแย้งที่ต้องแก้ไขที่ต้นทาง (สำคัญ)**: การตัดสินใจเรื่องช่องทางรับค่า HN (FR-01) ใน
> [[technology-stack]] (§ 2.11) คือ "ผู้ใช้กรอก/ค้นหา HN เองในระบบนี้โดยตรง ไม่พึ่งกลไกส่งต่อจาก HOSXP"
> ซึ่ง**ขัดแย้งโดยตรง**กับข้อความ "นอกขอบเขต" ในสเปกต้นทาง
> ([[20260822-01-ncd-visit-history-complication-risk-hosxp#ขอบเขต|§ ขอบเขต]]: "การรับค่า HN ผ่าน
> ช่องทางอื่นนอกจากการเชื่อมต่อฐานข้อมูล HOSXP โดยตรง (เช่น กรอกมือ, สแกนบัตร, นำเข้าไฟล์) ยังไม่อยู่ใน
> ขอบเขตของเฟสนี้" และข้อความยืนยันเดิม "การเชื่อมต่อข้อมูลใช้วิธีอ่านฐานข้อมูล HOSXP โดยตรงแบบ
> read-only ไม่ใช่การกรอก HN มือหรือ import ไฟล์") รวมถึงคำอธิบาย FR-01/FR-14 ที่ยังเขียนไว้ใน
> [[feature-list]]/[[user-journey]] ว่า HN มาจาก HOSXP โดยตรง เอกสารนี้เลือก**สะท้อนการตัดสินใจ tech
> stack** ที่ผ่านการยืนยันกับผู้ใช้จริงแล้วในหัวข้อ Component Diagram/Data Flow ด้านล่าง (ตามคำสั่งงาน
> ที่ระบุมาชัดเจนสำหรับรอบนี้) แต่**ไม่ได้แก้ไข**สเปกต้นทาง/feature-list/user-journey เอง ตามกฎการ
> ทำงานของ agent นี้ — ได้รายงานความขัดแย้งนี้ไว้ที่ `docs/05-log/20260907-log.md` และแนะนำให้เรียก
> `requirement-writer` ปรับปรุง FR-01/ขอบเขตของสเปกต้นทางให้ตรงกับการตัดสินใจนี้ก่อน แล้วจึงรัน
> `sync-feature-journey` เพื่อ sync [[feature-list]]/[[user-journey]] ต่อไป

## ภาพรวม

ระบบมีผู้ใช้งานหลักคือแพทย์/พยาบาลคลินิก NCD ที่ต้องเข้าสู่ระบบก่อน ([[user-journey#Journey 3: ผู้ใช้เข้าสู่ระบบก่อนใช้งาน (Provider ID กระทรวงสาธารณสุข หรือ HOSXP)|Journey 3]])
จากนั้นเปิดดูข้อมูลผู้ป่วยรายหนึ่งโดย**กรอก/ค้นหาเลข HN เองโดยตรงในระบบนี้** (FR-01 — ตัดสินใจแล้วผ่าน
[[technology-stack]] § 2.11 ว่าไม่พึ่งกลไกที่ HOSXP ส่งค่า HN มาให้อัตโนมัติ ดูหมายเหตุความขัดแย้งกับ
สเปกต้นทางที่หัวเอกสารนี้)
([[user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|Journey 1]])
ระบบจะ**อ่านข้อมูลจากฐานข้อมูล HOSXP แบบ read-only เท่านั้น** (ห้ามเขียน/แก้ไขกลับเข้า HOSXP ไม่ว่า
กรณีใด) เพื่อดึงข้อมูลผู้ป่วยและประวัติ visit/ผล lab มาแสดงผล แล้ววิเคราะห์ความเสี่ยงโรคแทรกซ้อนแบบ
rule-based เทียบกับเกณฑ์ทางคลินิกที่ผ่านการรับรองไว้ล่วงหน้า
([[user-journey#Journey 2: บุคลากรทางการแพทย์ทบทวนและรับรองเกณฑ์ความเสี่ยงโรคแทรกซ้อน NCDs|Journey 2]])
โดยตลอดกระบวนการต้องมีการควบคุมสิทธิ์การเข้าถึงและบันทึก audit log กำกับทุกครั้ง

ระบบมีจุดเชื่อมต่อกับภายนอกที่สำคัญ 2 จุด ซึ่งทั้งคู่ไม่ได้อยู่ภายใต้การควบคุมของระบบนี้เอง:
1. **ฐานข้อมูล HOSXP** — ระบบเดิมของโรงพยาบาล เชื่อมต่อแบบอ่านอย่างเดียว (read-only) ผ่าน driver
   `mysql2` (MySQL/MariaDB) ตาม [[technology-stack]] § 2.5
2. **บริการยืนยันตัวตนของกระทรวงสาธารณสุข** — สำหรับ login ด้วย Provider ID (ทางเลือกคู่ขนานกับ
   การ login ด้วย credential ของ HOSXP)

### สรุป Technology Stack ที่เลือกแล้ว (อ้างอิง [[technology-stack]])

ตารางนี้สรุปเฉพาะแกนที่กระทบเอกสารนี้โดยตรง ดูเหตุผลการตัดสินใจแบบเต็มที่ [[technology-stack]]:

| แกน | ที่เลือก |
|---|---|
| Client | React (เว็บ responsive อย่างเดียว ไม่มี native/hybrid app แยก) |
| Backend Service | Node.js + TypeScript + Express.js (service เดียว/monolith ไม่แยก microservices) |
| Application Data Store | Cloud Firestore (NoSQL document store, managed) |
| การเชื่อมต่อ HOSXP (read-only) | driver `mysql2` (รองรับทั้ง MySQL และ MariaDB) |
| Hosting/Infrastructure | Google Cloud Run (backend) + Cloud Firestore (data store) |
| Session/Authentication | Firebase Authentication + custom provider สำหรับ Provider ID/HOSXP |
| API style | REST + JSON |
| Caching (NFR-03) | ไม่มี caching layer แยก — ดึงข้อมูลสดทุกครั้งจาก HOSXP/Firestore |
| Timeout/retry (NFR-08) | timeout 5 วินาที, retry 2 ครั้ง ต่อการเรียก HOSXP ทุกจุด |

## Logical Components และขอบเขตความรับผิดชอบ

| Component | ขอบเขตความรับผิดชอบ | เกี่ยวข้องกับฟีเจอร์ ([[feature-list]]) |
|---|---|---|
| **ฝั่งไคลเอนต์ (Client)**<br/>*(tech: React, เว็บ responsive อย่างเดียว — [[technology-stack]] § 2.3)* | ส่วนติดต่อผู้ใช้ที่แพทย์/พยาบาลใช้งานโดยตรง: **ให้ผู้ใช้กรอก/ค้นหาเลข HN เองโดยตรง**เป็นจุดเริ่มต้นของ session (FR-01 — ตัดสินใจแล้วว่าไม่รับค่าจาก HOSXP อัตโนมัติ ดู [[technology-stack]] § 2.11 และหมายเหตุความขัดแย้งกับสเปกต้นทางที่หัวเอกสารนี้), แสดงหน้าจอเข้าสู่ระบบ, แสดงข้อมูลผู้ป่วย/ประวัติ/ผลวิเคราะห์, แสดงข้อความแจ้งเตือน/error ทุกประเภทให้ผู้ใช้เห็นชัดเจน ไม่ทำ business logic หรือเข้าถึงฐานข้อมูลใดๆ โดยตรงเอง | ฟีเจอร์ 1, 2, 3, 5, 7 |
| **ส่วนยืนยันตัวตนและจัดการสิทธิ์ (Authentication & Authorization)**<br/>*(tech: Firebase Authentication + custom provider สำหรับ Provider ID/HOSXP — [[technology-stack]] § 2.7)* | ตรวจสอบตัวตนผู้ใช้ทั้ง 2 เส้นทาง (Provider ID ผ่านบริการภายนอก / credential ของ HOSXP แบบ read-only), ออก session ให้ผู้ใช้ที่ผ่านการยืนยันตัวตนแล้ว, ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วยรายบุคคลก่อนอนุญาตทุก request | ฟีเจอร์ 6, 7 |
| **ส่วนเชื่อมต่อและดึงข้อมูลจาก HOSXP (HOSXP Access Orchestrator)**<br/>*(tech: driver `mysql2` เชื่อมต่อ MySQL/MariaDB, timeout 5 วินาที/retry 2 ครั้ง — [[technology-stack]] § 2.5, § 2.10)* | เป็น**จุดเดียว**ในระบบที่คุยกับฐานข้อมูล HOSXP โดยตรง (บังคับ read-only ที่ระดับ component นี้เท่านั้น ห้าม component อื่นเชื่อมตรงเอง) รับผิดชอบดึงข้อมูลผู้ป่วยตาม HN ที่ผู้ใช้กรอก/ค้นหาจาก Client, ดึงประวัติ visit ทั้งหมด, กรอง visit ที่มีผล lab แนบ, เลือก 3 visit ล่าสุด, ดึงรายละเอียดผล lab ต่อ visit, ตรวจจับสถานะการเชื่อมต่อ (สำเร็จ/ไม่สำเร็จ/ไม่พบข้อมูล) และแปลงเป็นสถานะที่ชัดเจนส่งกลับ ไม่มี caching layer แยก (ดึงสดทุกครั้ง) | ฟีเจอร์ 1, 2, 3 |
| **เครื่องมือวิเคราะห์ความเสี่ยงแบบ rule-based (Risk Analysis Engine)** | อ่านเกณฑ์ทางคลินิก (threshold) ที่ผ่านการรับรองแล้ว แล้วเทียบกับค่าผล lab ของแต่ละ visit ทีละเกณฑ์แบบ rule-based, ระบุ flag ความเสี่ยง/สาเหตุ/ชื่อโรคแทรกซ้อน, ตรวจจับกรณีข้อมูลขาดและทำเครื่องหมาย "ข้อมูลไม่เพียงพอ" เฉพาะเกณฑ์ที่ขาดโดยไม่กระทบเกณฑ์อื่น | ฟีเจอร์ 4, 5 |
| **ส่วนจัดการเกณฑ์ทางคลินิก (Clinical Criteria Management)** | ให้บุคลากรทางการแพทย์กำหนด/ทบทวน/ปรับปรุงเกณฑ์ threshold ของ 6 กลุ่มโรค NCDs ตามรหัส ICD-10 และบันทึกสถานะการรับรอง (รอรับรอง/รับรองแล้ว) ก่อนให้ Risk Analysis Engine นำไปใช้งานจริง | ฟีเจอร์ 4 |
| **ส่วนบันทึก audit log (Audit Logging)** | บันทึกการเข้าถึงข้อมูลผู้ป่วยทุกครั้งโดยอัตโนมัติ (HN ใด, ผู้ใช้ใด, เมื่อใด) เพื่อรองรับการตรวจสอบย้อนหลัง ทำงานเป็น cross-cutting concern ที่ถูกเรียกจาก component อื่นทุกครั้งที่มีการเข้าถึงข้อมูลผู้ป่วยสำเร็จ | ฟีเจอร์ 6 |
| **ที่เก็บข้อมูลของระบบ (Application Data Store)**<br/>*(tech: Cloud Firestore, NoSQL document store — [[technology-stack]] § 2.4)* | ที่เก็บข้อมูลที่ระบบนี้เป็นเจ้าของเอง (ไม่ใช่ HOSXP) ได้แก่ เกณฑ์ทางคลินิกและสถานะการรับรอง, audit log การเข้าถึงข้อมูลผู้ป่วย, ข้อมูลสิทธิ์การเข้าถึง/สิทธิ์ผู้ใช้ที่จำเป็นต่อการตรวจสอบใน Authorization | ฟีเจอร์ 4, 6 |
| **ฐานข้อมูล HOSXP (ภายนอก, read-only)** | ระบบเดิมของโรงพยาบาลที่มีอยู่แล้วจริง เป็นแหล่งความจริงเดียวของข้อมูลผู้ป่วย/visit/ผล lab/credential ผู้ใช้ (username-password ของ HOSXP) — อยู่นอกการควบคุมของระบบนี้ ระบบนี้เข้าถึงได้แบบอ่านอย่างเดียวเท่านั้นผ่าน driver `mysql2` (MySQL/MariaDB ตามมาตรฐานทั่วไปของ HOSXP) | ฟีเจอร์ 1, 3, 6, 7 |
| **บริการยืนยันตัวตนภายนอกของกระทรวงสาธารณสุข (External Identity Verification Service)** | บริการภายนอกของกระทรวงสาธารณสุขสำหรับยืนยันตัวตนด้วย Provider ID — อยู่นอกการควบคุมของระบบนี้เช่นกัน ระบบนี้เป็นเพียงผู้เรียกใช้ (consumer) ผ่านช่องทางที่ปลอดภัย | ฟีเจอร์ 7 |

**หมายเหตุ**: ทั้ง 5 component ภายใต้ "บริการฝั่งเซิร์ฟเวอร์ (Backend Service)" ในหัวข้อ [[#Component Diagram]] ด้านล่าง (Authentication & Authorization, HOSXP Access Orchestrator, Risk Analysis Engine, Clinical Criteria Management, Audit Logging) เป็นเพียง**module เชิงตรรกะภายใน service เดียวกัน** ไม่ใช่ microservices แยกกัน — deploy เป็น Node.js + TypeScript + Express.js service เดียวบน Google Cloud Run ([[technology-stack]] § 2.2, § 2.6, § 2.12)

## Component Diagram

```mermaid
flowchart LR
    User(["แพทย์/พยาบาลคลินิก NCD"])

    subgraph ClientLayer["ฝั่งไคลเอนต์ (Client)<br/>tech: React, responsive web"]
        UI["ส่วนติดต่อผู้ใช้ (UI)<br/>รวมช่องกรอก/ค้นหา HN"]
    end

    subgraph BackendLayer["บริการฝั่งเซิร์ฟเวอร์ (Backend Service)<br/>tech: Node.js + TypeScript + Express.js, service เดียว"]
        AUTH["ส่วนยืนยันตัวตนและจัดการสิทธิ์<br/>(Authentication & Authorization)<br/>tech: Firebase Authentication + custom provider"]
        GATEWAY["ส่วนเชื่อมต่อและดึงข้อมูลจาก HOSXP<br/>(HOSXP Access Orchestrator, read-only เท่านั้น)<br/>tech: driver mysql2, timeout 5s/retry 2"]
        ENGINE["เครื่องมือวิเคราะห์ความเสี่ยงแบบ rule-based<br/>(Risk Analysis Engine)"]
        CRITERIA["ส่วนจัดการเกณฑ์ทางคลินิก<br/>(Clinical Criteria Management)"]
        AUDIT["ส่วนบันทึก audit log<br/>(Audit Logging)"]
    end

    APPDB[("ที่เก็บข้อมูลของระบบ<br/>(Application Data Store)<br/>เกณฑ์คลินิก / audit log / สิทธิ์ผู้ใช้<br/>tech: Cloud Firestore")]
    HOSXPDB[("ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only เท่านั้น)<br/>เชื่อมต่อผ่าน driver mysql2")]
    IDP["บริการยืนยันตัวตนภายนอก<br/>ของกระทรวงสาธารณสุข<br/>(External Identity Verification Service)"]

    User --> UI
    UI --> AUTH
    UI -- ผู้ใช้กรอก/ค้นหา HN เอง (FR-01) --> GATEWAY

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
ฐานข้อมูล HOSXP โดยตรง (ผ่าน driver `mysql2`) และทุกการเชื่อมต่อนั้นเป็น **read-only เท่านั้น** (NFR-01)
— component อื่นทั้งหมดต้องเข้าถึงข้อมูล HOSXP ผ่าน 2 component นี้เท่านั้น ไม่เชื่อมตรงเอง

**หมายเหตุเรื่องช่องทางรับ HN (FR-01)**: `UI` **ไม่ได้**รับค่า HN มาจาก HOSXP โดยอัตโนมัติ — ผู้ใช้
กรอก/ค้นหาเลข HN เองในหน้าจอของ `UI` โดยตรง แล้วจึงส่งค่านั้นต่อให้ `GATEWAY` เพื่อค้นหาผู้ป่วยจาก
ฐานข้อมูล HOSXP (ตัดสินใจแล้วผ่าน [[technology-stack]] § 2.11 — ดูหมายเหตุความขัดแย้งกับสเปกต้นทาง
ที่หัวเอกสารนี้)

## Data Flow Diagrams

### Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD

อ้างอิง [[user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|Journey 1]]
ครอบคลุมฟีเจอร์ 1, 2, 3, 5, 6 ([[feature-list]])

```mermaid
sequenceDiagram
    actor User as แพทย์/พยาบาล
    participant Client as ฝั่งไคลเอนต์ (Client)<br/>tech: React
    participant Auth as Backend: ตรวจสอบสิทธิ์<br/>(Authorization)
    participant GW as Backend: ตัวเชื่อมต่อ HOSXP<br/>(HOSXP Access Orchestrator)<br/>tech: mysql2
    participant HOSXP as ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only)
    participant Engine as Backend: เครื่องมือวิเคราะห์<br/>ความเสี่ยง (Risk Analysis Engine)
    participant AppDB as ที่เก็บข้อมูลระบบ<br/>(Application Data Store)<br/>tech: Cloud Firestore
    participant Audit as Backend: บันทึก<br/>Audit Log

    User->>Client: กรอก/ค้นหาเลข HN ของผู้ป่วยที่ต้องการดูข้อมูลเอง (FR-01)<br/>(ผู้ใช้กรอกเอง ไม่รับค่าจาก HOSXP อัตโนมัติ — technology-stack.md § 2.11)
    Client->>Auth: ตรวจสอบสิทธิ์เข้าถึงข้อมูลผู้ป่วยรายนี้ (NFR-02)
    Auth->>AppDB: อ่านสิทธิ์การเข้าถึงของผู้ใช้
    AppDB-->>Auth: ผลตรวจสอบสิทธิ์

    alt ไม่มีสิทธิ์
        Auth-->>Client: ปฏิเสธการเข้าถึง + แจ้งเตือน (NFR-02)
        Client-->>User: แสดงข้อความปฏิเสธการเข้าถึง
    else มีสิทธิ์
        Auth-->>Client: อนุญาต
        Client->>GW: ขอข้อมูลผู้ป่วยตาม HN ที่ผู้ใช้กรอก/ค้นหา
        GW->>HOSXP: เชื่อมต่อแบบ read-only เพื่อดึงข้อมูลผู้ป่วย (FR-02, NFR-01, timeout 5s/retry 2 ครั้ง)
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
                GW->>HOSXP: ดึงประวัติ visit ทั้งหมด (FR-03, timeout 5s/retry 2 ครั้ง)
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
    participant AppDB as ที่เก็บข้อมูลระบบ<br/>(Application Data Store)<br/>tech: Cloud Firestore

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
    participant Auth as Backend: ยืนยันตัวตน<br/>(Authentication)<br/>tech: Firebase Authentication + custom provider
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
        Auth->>HOSXP: ตรวจสอบ credential แบบ read-only เท่านั้น (NFR-01, timeout 5s/retry 2 ครั้ง)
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
และแนวทางเชิงหลักการที่ต้องคำนึงถึงเมื่อออกแบบรายละเอียดในชั้นถัดไป — คอลัมน์สุดท้ายอ้างอิงชื่อ
technology จริงตามที่ตัดสินใจแล้วใน [[technology-stack]] ในจุดที่เกี่ยวข้องโดยตรง

| รหัส NFR | คำอธิบายสั้น | Component ที่รับผิดชอบหลัก | แนวทางเชิงหลักการ (พร้อมอ้างอิง tech stack ที่ตัดสินใจแล้ว) |
|---|---|---|---|
| NFR-01 | Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น | HOSXP Access Orchestrator, Authentication & Authorization (เฉพาะตอนตรวจสอบ credential HOSXP) | จำกัดสิทธิ์การเชื่อมต่อ HOSXP ให้เป็นแบบอ่านอย่างเดียวที่ระดับ component ที่คุยกับ HOSXP โดยตรงเท่านั้น ห้าม component อื่นเชื่อมตรงเอง และห้ามมี operation เขียน/แก้ไข/ลบใดๆ ในเส้นทางนี้ — ใช้ driver `mysql2` พร้อม credential ระดับ read-only user เท่านั้น ([[technology-stack]] § 2.5) |
| NFR-02 | Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วย | Authentication & Authorization | ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วยรายบุคคลก่อนทุก request ที่จะไปถึง HOSXP Access Orchestrator หรือ Risk Analysis Engine ปฏิเสธและแจ้งเตือนทันทีหากไม่มีสิทธิ์ — ตรวจสอบ session/token ที่ออกโดย Firebase Authentication ก่อนทุก request ([[technology-stack]] § 2.7) |
| NFR-03 | Performance: แสดงผลรวดเร็วเพียงพอต่อ workflow ตรวจผู้ป่วย | HOSXP Access Orchestrator, Client | จำกัดปริมาณข้อมูลที่ดึงต่อครั้งให้ตรงกับสิ่งที่ต้องแสดงจริง (เฉพาะ 3 visit ล่าสุดที่มีผล lab) ออกแบบขั้นตอนกรอง/เลือกข้อมูลให้มีประสิทธิภาพ และให้ Client แสดงผลทันทีที่ข้อมูลพร้อมโดยไม่ต้องรอทุกขั้นตอนเสร็จพร้อมกันหากไม่จำเป็น — ตัดสินใจแล้วว่า**ไม่มี caching layer แยก** เพราะการจำกัดปริมาณข้อมูลเพียงพอแล้วที่ scale นี้ ([[technology-stack]] § 2.9) |
| NFR-04 | Reliability/Data Accuracy: เกณฑ์คลินิกต้องผ่านการรับรองจากบุคลากรทางการแพทย์ | Clinical Criteria Management, Application Data Store | เก็บสถานะเกณฑ์แยกกัน ("รอการรับรอง" / "รับรองแล้ว") บังคับให้ Risk Analysis Engine อ่านและใช้ได้เฉพาะเกณฑ์สถานะ "รับรองแล้ว" เท่านั้น ห้ามใช้เกณฑ์ที่ยังไม่ผ่านการรับรองไปวิเคราะห์ผู้ป่วยจริงเด็ดขาด — จัดเก็บเป็น document ใน Cloud Firestore ([[technology-stack]] § 2.4) |
| NFR-05 | Auditability: บันทึก log การเข้าถึงข้อมูลผู้ป่วย | Audit Logging, Application Data Store | บันทึก log โดยอัตโนมัติทุกครั้งที่มีการเข้าถึงข้อมูลผู้ป่วยสำเร็จ (ไม่ขึ้นกับการกระทำของผู้ใช้) เก็บอย่างน้อย HN, ผู้ใช้, เวลา แยกที่เก็บออกจาก Application Data Store ส่วนอื่นเชิงตรรกะเพื่อรองรับการตรวจสอบย้อนหลังโดยไม่ถูกแก้ไข — จัดเก็บเป็น collection แยกใน Cloud Firestore ([[technology-stack]] § 2.4) |
| NFR-06 | Security: ช่องทางยืนยันตัวตนกับกระทรวงฯ ต้องปลอดภัย | Authentication & Authorization, External Identity Verification Service (ภายนอก) | ส่งข้อมูลยืนยันตัวตนผ่านช่องทางที่เข้ารหัสเสมอ ไม่บันทึก/แคช credential ของผู้ใช้ไว้ในระบบโดยไม่จำเป็น — เขียน custom provider เพิ่มเติมนอกเหนือจาก Firebase Authentication เพราะ Provider ID/HOSXP ไม่ใช่ built-in provider ของ Firebase ([[technology-stack]] § 2.7) |
| NFR-07 | Availability: login ด้วย HOSXP ยังใช้งานได้แม้ระบบ Provider ID ล่ม | Authentication & Authorization | ออกแบบ 2 เส้นทางยืนยันตัวตน (Provider ID / HOSXP) ให้เป็นอิสระจากกันโดยสมบูรณ์ ไม่มี dependency ข้ามเส้นทาง เมื่อเส้นทาง Provider ID ล้มเหลว/ไม่พร้อมใช้งาน ต้อง fallback ให้ผู้ใช้เลือกเส้นทาง HOSXP ได้ทันทีโดยไม่กระทบการทำงานของเส้นทางนั้น |
| NFR-08 | Availability/Reliability: แจ้งเตือนเมื่อฐานข้อมูล HOSXP เชื่อมต่อไม่ได้/down | HOSXP Access Orchestrator, Authentication & Authorization (เฉพาะตอนตรวจสอบ credential HOSXP) | ทุกจุดที่เชื่อมต่อ HOSXP ต้องตรวจจับสถานะการเชื่อมต่อล้มเหลวอย่างชัดเจน (แยกจาก "ไม่พบข้อมูล") และส่ง error state ที่ชัดเจนกลับไปที่ Client เสมอ ไม่ปล่อยให้ค้างหน้าจอหรือแสดงข้อมูลเปล่า ครอบคลุมทั้งจุดดึงข้อมูลผู้ป่วย/ประวัติ/ผล lab (ฟีเจอร์ 1, 3) และจุดตรวจสอบ credential login ด้วย HOSXP (ฟีเจอร์ 7) — ค่า timeout/retry ที่ตัดสินใจแล้ว: **timeout 5 วินาที, retry 2 ครั้ง** ต่อการเรียก HOSXP ทุกจุด ([[technology-stack]] § 2.10) |

## ประเด็นรอตัดสินใจ

**อัปเดตเมื่อ 2026-09-07**: ทุกรายการด้านล่างได้รับการตัดสินใจแล้วผ่านการสัมภาษณ์ผู้ใช้จริงที่บันทึกไว้
ครบใน [[technology-stack]] (ตรวจสอบเนื้อหาแล้วว่ามีครบเมื่อ 2026-09-07) — ไม่มีประเด็นเชิง tech stack
ที่ยังค้างอยู่อีกในระดับ hi-level ของเอกสารนี้ (รายละเอียดระดับ implementation ลึกกว่านี้ยังเป็นงานของ
ชั้น `detailed-design/` ต่อไป) หัวข้อนี้ยังคงชื่อเดิมไว้เพื่อให้ wikilink จาก [[technology-stack]] ที่ชี้มา
ยังหัวข้อนี้ยังใช้งานได้:

| รายการเดิม | คำตอบที่ได้ | อ้างอิง |
|---|---|---|
| ช่องทางที่ Client รับค่า HN จาก HOSXP จริง (FR-01) | ผู้ใช้กรอก/ค้นหา HN เองในระบบนี้โดยตรง ไม่พึ่งกลไกส่งต่อจาก HOSXP — **ขัดแย้งกับข้อความ "นอกขอบเขต" ในสเปกต้นทาง ดูหมายเหตุหัวเอกสารนี้** | [[technology-stack]] § 2.11 |
| แพลตฟอร์มของ Client และ framework ที่ใช้พัฒนา | เว็บ responsive อย่างเดียว, React | [[technology-stack]] § 2.3 |
| Framework/ภาษาโปรแกรมของ Backend Service และวิธีแบ่ง component ภายใน | Node.js + TypeScript + Express.js, service เดียว (monolith) | [[technology-stack]] § 2.2, § 2.12 |
| Database engine ของ Application Data Store และวิธีเชื่อมต่อ/ไดรเวอร์ HOSXP | Cloud Firestore + driver `mysql2` | [[technology-stack]] § 2.4, § 2.5 |
| กลไก caching หรือการ optimize เชิง performance สำหรับ NFR-03 | ไม่มี caching layer แยก — ดึงข้อมูลสดทุกครั้ง | [[technology-stack]] § 2.9 |
| ค่า timeout/retry policy เจาะจงเป็นตัวเลขสำหรับ NFR-08 | timeout 5 วินาที, retry 2 ครั้ง ต่อการเรียก HOSXP ทุกจุด | [[technology-stack]] § 2.10 |
| กลไก session/token ของ Authentication & Authorization | Firebase Authentication (+ custom provider สำหรับ Provider ID/HOSXP ที่ไม่ใช่ built-in provider) | [[technology-stack]] § 2.7 |
| Hosting/infrastructure/deployment | Google Cloud Run (backend) + Cloud Firestore (data store) | [[technology-stack]] § 2.6 |

รายการต่อไปนี้ตอบแล้วเช่นกันแต่เป็นขอบเขตของเอกสารชั้นอื่น ไม่ใช่ของ architecture.md โดยตรง (ดู
[[technology-stack]] § 3 ประกอบ): รูปแบบการเรียก operation จริง (REST/GraphQL/gRPC) → REST + JSON
(ดู [[api-spec]] § 4), กลไก session/token ที่ใช้แทน LoginSession จริง และ database engine ของ
Application Data Store → Firebase Authentication + Cloud Firestore (ดู [[db-spec]] § 7) — หากยังไม่
ได้ sync ชื่อ stack เข้าไปในเอกสารเหล่านั้น แนะนำให้รัน `/sync-technical-spec` ต่อ

## เอกสารอ้างอิง

- [[feature-list]] — ที่มาของ component/data flow ทั้งหมดในเอกสารนี้
- [[user-journey]] — ที่มาของ Data Flow Diagram ทั้ง 3 journey
- [[backlog]] — ที่มาของรหัส FR/NFR ทั้งหมดที่ใช้ mapping
- [[20260822-01-ncd-visit-history-complication-risk-hosxp]] — เอกสาร spec ต้นทาง (มีความขัดแย้งกับ
  [[technology-stack]] § 2.11 เรื่องช่องทางรับค่า HN — ดูหมายเหตุหัวเอกสารนี้)
- [[technology-stack]] — ผลการตัดสินใจ technology stack เต็มรูปแบบ ที่เอกสารนี้อ้างอิงชื่อ stack จริง
  มาจากที่นี่ทั้งหมด
