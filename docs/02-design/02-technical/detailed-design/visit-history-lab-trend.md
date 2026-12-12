# Detailed Design: ประวัติการรักษาและผลแล็บ 5 visit ล่าสุด

การออกแบบระดับ component ของ [[../../feature-list#3. ประวัติการรักษาและผลแล็บ 5 visit ล่าสุด|ฟีเจอร์ 3]]
แปลงจาก [[../api-spec#OP-06 ดึงประวัติ visit และผล lab 5 รายการล่าสุด|OP-06]] ใน [[../api-spec|api-spec.md]]
อ้างอิง entity จาก [[../db-spec|db-spec.md]] และ flow จาก
[[../../user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|Journey 1]]
ขั้นตอนที่ 7-10 ตรงกับ test case ใน
[[../../../03-testing/01-test-plan/test-cases/visit-history-lab-trend|test-cases/visit-history-lab-trend.md]]

> **อัปเดตเมื่อ 2026-09-08**: [[../technology-stack]] ตัดสินใจครบทุกแกนแล้วเมื่อ 2026-09-07 —
> การเชื่อมต่อ HOSXP ของ OP-06 ผ่าน driver `mysql2` พร้อม timeout 5 วินาที/retry 2 ครั้ง
> ([[../technology-stack]] § 2.5, § 2.10) เอกสารนี้ถูกปรับปรุงให้อ้างอิงชื่อ stack จริงในจุดที่
> เกี่ยวข้องแล้ว (ไม่กระทบ business rule เดิม — FR-01/FR-14 ที่แก้ไขเมื่อวันนี้ไม่กระทบฟีเจอร์นี้โดยตรง
> เพราะฟีเจอร์นี้เริ่มหลัง OP-05 สำเร็จแล้วเท่านั้น)

> **แก้ไขเมื่อ 2026-09-13 (FR-20)**: [[../api-spec#OP-06 ดึงประวัติ visit และผล lab 5 รายการล่าสุด|api-spec.md § OP-06]]
> เพิ่มบทบาท **ผู้ดูแลระบบ (admin, superuser)** เป็นผู้เรียกได้เพิ่มเติมเทียบเท่าแพทย์/พยาบาล ไม่กระทบ
> กฎการดึง/กรอง/เลือกประวัติ visit ในเอกสารนี้แต่อย่างใด — รายละเอียดการตรวจสอบสิทธิ์ก่อนถึงฟีเจอร์นี้
> (OP-04 ซึ่งเลิกตรวจสอบ PatientAccessGrant แล้ว) ดู [[access-control-audit-log]]

> **แก้ไขเมื่อ 2026-12-12 (FR-05)**: จำนวน visit ล่าสุดที่มีผล lab ที่แสดงเปลี่ยนจาก **3 เป็น 5 รายการ**
> ตาม [[../api-spec#OP-06 ดึงประวัติ visit และผล lab 5 รายการล่าสุด|api-spec.md § OP-06]] ล่าสุด —
> ลำดับกฎ (เรียง → กรอง → เลือก) ไม่เปลี่ยน มีผลเฉพาะจำนวนที่เลือกและช่วงของกรณี "น้อยกว่าครบ"
> (จาก 1-2 เป็น 1-4 รายการ) ชื่อไฟล์ (slug `visit-history-lab-trend`) คงเดิมเพราะไม่มีตัวเลขจำนวน
> และต้องตรงกับไฟล์ test case ของฟีเจอร์เดียวกัน

## 1. Sequence Diagram

Precondition: [[connect-identify-patient-hosxp|OP-05 สำเร็จแล้ว]] (พบผู้ป่วยและแสดงข้อมูลพื้นฐานแล้ว)

```mermaid
sequenceDiagram
    actor User as แพทย์/พยาบาล หรือ<br/>ผู้ดูแลระบบ (admin, superuser — FR-20)
    participant Client as ฝั่งไคลเอนต์ (Client)
    participant GW as HOSXP Access Orchestrator<br/>(OP-06)<br/>tech: driver mysql2, timeout 5s/retry 2
    participant HOSXP as ฐานข้อมูล HOSXP<br/>(ภายนอก, read-only)

    Client->>GW: OP-06 ดึงประวัติ visit และผล lab ตาม HN
    GW->>HOSXP: อ่าน Visit ทั้งหมดของผู้ป่วยแบบ read-only (FR-03)
    alt เชื่อมต่อ HOSXP ไม่สำเร็จระหว่างดึงประวัติ/ผลแล็บ (ครบ 5 วินาที + retry 2 ครั้งแล้วยังไม่สำเร็จ)
        HOSXP-->>GW: connection error / timeout
        GW-->>Client: แจ้งเตือนเชื่อมต่อ HOSXP ไม่ได้แทนการแสดงประวัติเปล่า (NFR-08)
        Client-->>User: แสดงข้อความแจ้งเตือน
    else เชื่อมต่อสำเร็จ
        HOSXP-->>GW: รายการ Visit ทั้งหมด (พร้อม "มีผล lab แนบหรือไม่")
        GW->>GW: (1) เรียง Visit ล่าสุด→เก่าสุด (FR-03)<br/>(2) กรองเฉพาะ Visit ที่มีผล lab แนบ (FR-04)<br/>(3) เลือก 5 รายการแรกจากผลกรอง (FR-05)
        alt มี Visit ที่ผ่านกรองครบ ≥ 5 รายการ
            GW->>HOSXP: อ่าน LabResult ของ 5 Visit ที่เลือก แบบ read-only (FR-06)
            HOSXP-->>GW: รายละเอียดผล lab ของแต่ละ visit
            GW-->>Client: 5 visit ล่าสุด + รายละเอียดผล lab (NFR-03)
            Client-->>User: แสดงประวัติ 5 visit + ผล lab เพื่อเปรียบเทียบแนวโน้ม<br/>(ต่อเนื่องไปยัง OP-07 ดู [[complication-risk-analysis]])
        else มี Visit ที่ผ่านกรอง 1-4 รายการ
            GW->>HOSXP: อ่าน LabResult ของ visit ที่มีจริง แบบ read-only
            HOSXP-->>GW: รายละเอียดผล lab
            GW-->>Client: เท่าที่มีจริง (1-4 รายการ) ไม่มี placeholder แทนรายการที่ขาด
            Client-->>User: แสดงประวัติเท่าที่มีจริง
        else ไม่มี Visit ที่ผ่านกรองเลย (0 รายการ)
            GW-->>Client: สถานะ "ไม่มีประวัติ visit ที่มีผล lab"
            Client-->>User: แสดงสถานะไม่มีข้อมูล (ไม่ใช่ error/หน้าจอว่างที่สับสน)
        end
    end
```

## 2. Operation ↔ Entity ที่กระทบ

| ลำดับ | Operation/ขั้นตอนย่อย | Entity ที่กระทบ | ชนิดผลกระทบ | เงื่อนไข/ลำดับก่อน-หลัง |
|---|---|---|---|---|
| 1 | [[../api-spec#OP-06 ดึงประวัติ visit และผล lab 5 รายการล่าสุด\|OP-06]] — ดึง Visit ทั้งหมด | [[../db-spec#3.2 Visit (การเข้ารับบริการ)\|Visit]] (กลุ่ม B, ภายนอก) | อ่าน (read-only) | เรียงล่าสุด→เก่าสุดด้วย "วันที่เข้ารับบริการ" |
| 2 | OP-06 — กรอง + เลือก 5 รายการ | Visit | ประมวลผลในหน่วยความจำ (ไม่เขียนกลับ) | กรองด้วย "มีผล lab แนบหรือไม่" = จริง ก่อน แล้วจึงเลือก 5 รายการแรก — ลำดับนี้ตายตัว (FR-03→FR-04→FR-05) |
| 3 | OP-06 — ดึงรายละเอียดผล lab | [[../db-spec#3.3 LabResult (ผลตรวจทางห้องปฏิบัติการ)\|LabResult]] (กลุ่ม B, ภายนอก) | อ่าน (read-only) | ดึงเฉพาะของ Visit ที่ผ่านการเลือกในขั้นตอนที่ 2 เท่านั้น |

## 3. State Diagram — สถานะผลลัพธ์ของการดึงประวัติ (process status)

Visit/LabResult ไม่มี attribute สถานะให้ persist ในระบบนี้ (อ่านอย่างเดียวจาก HOSXP) แผนภาพนี้แสดงผล
ลัพธ์ที่เป็นไปได้ของกระบวนการกรอง/เลือกต่อหนึ่งครั้งที่เรียก OP-06

```mermaid
stateDiagram-v2
    [*] --> กำลังดึงประวัติ : เรียก OP-06
    กำลังดึงประวัติ --> เชื่อมต่อไม่สำเร็จ : connection error/timeout (NFR-08)
    กำลังดึงประวัติ --> กรองและเลือก : เชื่อมต่อสำเร็จ
    กรองและเลือก --> แสดงครบ5รายการ : ผ่านกรอง ≥ 5 รายการ (FR-05 AC-1)
    กรองและเลือก --> แสดงเท่าที่มี : ผ่านกรอง 1-4 รายการ (FR-05 AC-2)
    กรองและเลือก --> ไม่มีประวัติที่มีผลlab : ผ่านกรอง 0 รายการ (FR-05 AC-3)
    เชื่อมต่อไม่สำเร็จ --> [*]
    แสดงครบ5รายการ --> [*] : ต่อเนื่องไปยัง OP-07
    แสดงเท่าที่มี --> [*] : ต่อเนื่องไปยัง OP-07
    ไม่มีประวัติที่มีผลlab --> [*]
```

## 4. Edge Case และวิธีจัดการ

| Edge Case | อ้างอิง | วิธีจัดการ |
|---|---|---|
| เชื่อมต่อฐานข้อมูล HOSXP ไม่สำเร็จระหว่างดึงประวัติ/ผลแล็บ | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-08 (สูง) — Availability/Reliability: แจ้งเตือนเมื่อฐานข้อมูล HOSXP เชื่อมต่อไม่ได้/down\|acceptance-criteria.md § NFR-08 AC-2]] | แสดงข้อความแจ้งเตือนที่ชัดเจนแทนการแสดงประวัติเปล่าๆ หรือค้างหน้าจอโดยไม่มีคำอธิบาย |
| มี Visit ที่ผ่านการกรองน้อยกว่า 5 รายการ (1-4 รายการ) | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-05 (สูง) — แสดง 5 visit ล่าสุดที่มีผล lab\|acceptance-criteria.md § FR-05 AC-2]] | แสดงเท่าที่มีอยู่จริง ไม่แสดง error หรือ placeholder แทนรายการที่ไม่มีอยู่จริง |
| ไม่มี Visit ที่ผ่านการกรองเลย (0 รายการ) | [[../../../03-testing/01-test-plan/acceptance-criteria#FR-05 (สูง) — แสดง 5 visit ล่าสุดที่มีผล lab\|acceptance-criteria.md § FR-05 AC-3]] | แสดงสถานะ "ไม่มีประวัติ visit ที่มีผล lab" แทนการแสดง error หรือหน้าจอว่างที่สับสน |
| ต้องแสดงผลรวดเร็วเพียงพอต่อ workflow ตรวจผู้ป่วย | [[../../../01-requirements/backlog|NFR-03]] | จำกัดปริมาณข้อมูลที่ดึงต่อครั้งให้ตรงกับสิ่งที่ต้องแสดงจริง (เฉพาะ 5 visit ที่ผ่านกรองเท่านั้น ไม่ดึง LabResult ของ visit ที่ไม่ถูกเลือก) |

## เอกสารอ้างอิง

- [[../api-spec#OP-06 ดึงประวัติ visit และผล lab 5 รายการล่าสุด|api-spec.md § OP-06]]
- [[../db-spec#3.2 Visit (การเข้ารับบริการ)|db-spec.md § Visit]],
  [[../db-spec#3.3 LabResult (ผลตรวจทางห้องปฏิบัติการ)|db-spec.md § LabResult]]
- [[../../feature-list#3. ประวัติการรักษาและผลแล็บ 5 visit ล่าสุด|feature-list.md § ฟีเจอร์ 3]]
- [[../../user-journey#Journey 1: แพทย์/พยาบาลดูประวัติการรักษาและผลวิเคราะห์ความเสี่ยงระหว่างตรวจผู้ป่วย NCD|user-journey.md § Journey 1]]
- [[../../../03-testing/01-test-plan/test-cases/visit-history-lab-trend|test-cases/visit-history-lab-trend.md]]
- [[connect-identify-patient-hosxp]] — precondition ของฟีเจอร์นี้ (ฟีเจอร์ 1)
- [[complication-risk-analysis]] — ใช้ผล lab จากฟีเจอร์นี้เป็น input (ฟีเจอร์ 5)
- [[../technology-stack]] — ผลการตัดสินใจ technology stack ที่เอกสารนี้อ้างอิงชื่อ stack จริง (driver `mysql2`, timeout/retry)
