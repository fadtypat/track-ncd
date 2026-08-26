# Detailed Design: ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง

การออกแบบระดับ component ของ
[[../../feature-list#6. ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง|ฟีเจอร์ 6]] แปลงจาก
[[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]] และ
[[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|OP-11]] ใน [[../api-spec|api-spec.md]]
ฟีเจอร์นี้เป็น **cross-cutting concern** ตาม
[[../architecture#Logical Components และขอบเขตความรับผิดชอบ|architecture.md § Component "ส่วนบันทึก audit log"]]
— ไม่ได้เกิดเป็น flow แยกต่างหาก แต่ถูกเรียกจากทุก operation ที่เข้าถึงข้อมูลผู้ป่วย
([[../api-spec#OP-05 ดึงข้อมูลผู้ป่วยตาม HN|OP-05]]) เอกสารนี้จึงเน้นอธิบายกลไก OP-04/OP-11 เอง
มากกว่าจะซ้ำ sequence เต็มของฟีเจอร์อื่น (ดู [[connect-identify-patient-hosxp]] สำหรับ sequence
แบบเห็นบริบทเต็มของ Journey 1) ตรงกับ test case ใน
[[../../../03-testing/01-test-plan/test-cases/access-control-audit-log|test-cases/access-control-audit-log.md]]

## 1. Sequence Diagram

```mermaid
sequenceDiagram
    participant Caller as Operation ใดๆ ที่เข้าถึงข้อมูลผู้ป่วย<br/>(เช่น ก่อน OP-05/OP-06/OP-07)
    participant Auth as Authentication & Authorization<br/>(OP-04)
    participant Audit as Audit Logging<br/>(OP-11)
    participant AppDB as Application Data Store

    Caller->>Auth: OP-04 ตรวจสอบสิทธิ์ (HN, ผู้ใช้ปัจจุบัน)
    Auth->>AppDB: อ่าน PatientAccessGrant ของผู้ใช้ปัจจุบันที่ HN นี้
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

## 2. Operation ↔ Entity ที่กระทบ

| Operation | Entity ที่กระทบ | ชนิดผลกระทบ | เงื่อนไข/ลำดับก่อน-หลัง |
|---|---|---|---|
| [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|OP-04]] | [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)\|PatientAccessGrant]] | อ่าน | ต้องถูกเรียกและผ่านก่อนทุกครั้งที่จะไปถึง OP-05/OP-06/OP-07 ([[../architecture#Data Flow Diagrams\|architecture.md § Journey 1]]) |
| [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|OP-11]] | [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|AuditLogEntry]] | สร้าง (append-only — ไม่มี operation ใดแก้ไข/ลบ) | เรียกทั้งกรณี OP-04 ปฏิเสธ (ผลลัพธ์ = ถูกปฏิเสธ) **และ** กรณี OP-05 สำเร็จ (ผลลัพธ์ = สำเร็จ) ไม่ขึ้นกับการกระทำเพิ่มเติมของผู้ใช้ |

## 3. State Diagram — PatientAccessGrant.สถานะสิทธิ์

```mermaid
stateDiagram-v2
    [*] --> มีผลใช้งาน
    มีผลใช้งาน --> ถูกเพิกถอน
    ถูกเพิกถอน --> [*]
```

> **หมายเหตุช่องว่างที่พบระหว่างออกแบบ**: [[../db-spec|db-spec.md]] นิยาม
> [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)|PatientAccessGrant]] และ attribute
> "สถานะสิทธิ์" (มีผลใช้งาน/ถูกเพิกถอน) ไว้ชัดเจน และ [[../api-spec|api-spec.md]] มี
> [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]] สำหรับ**อ่าน**ค่านี้ แต่**ไม่มี
> operation ใดใน api-spec.md ที่สร้าง/ปรับปรุง/เพิกถอน PatientAccessGrant**
> (ไม่มี "OP-XX มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย" หรือเทียบเท่า) แผนภาพข้างต้นจึงแสดงได้เพียง 2 สถานะ
> ตามที่ db-spec นิยามไว้ โดยไม่มี operation ใดที่ทำให้เกิด transition ระหว่าง 2 สถานะนี้ได้จริงในขอบเขต
> ปัจจุบัน — **ไม่ใช่ FR/NFR ใหม่ที่ต้องเพิ่มเข้า backlog** (สเปกต้นทางไม่ได้ระบุกลไกการมอบสิทธิ์เป็น
> requirement แยกต่างหาก) แต่เป็นช่องว่างระดับ operation contract ที่ api-spec/db-spec ควรมี
> operation จัดการ PatientAccessGrant ให้ครบวงจร แนะนำให้รัน `sync-api-db` เพิ่มเติมเพื่อพิจารณาเพิ่ม
> operation นี้ (ดูสรุปท้าย log)

## 4. Edge Case และวิธีจัดการ

| Edge Case | อ้างอิง | วิธีจัดการ |
|---|---|---|
| ผู้ใช้ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ป่วยรายที่ระบุ | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-02 (สูง) — Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|acceptance-criteria.md § NFR-02 AC-2]] | ปฏิเสธทันที ไม่คืนข้อมูลผู้ป่วยแม้แต่บางส่วน (ไม่รั่วชื่อ/ประวัติ/ผลแล็บใดๆ) |
| การเข้าถึงที่ถูกปฏิเสธต้องถูกบันทึก log ด้วย | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-05 (สูง) — Auditability: บันทึก log การเข้าถึงข้อมูลผู้ป่วย\|acceptance-criteria.md § NFR-05 AC-2]] | OP-11 ต้องถูกเรียกทั้งกรณีสำเร็จและกรณีถูกปฏิเสธ ระบุ "เหตุผล" เมื่อผลลัพธ์ = ถูกปฏิเสธ |
| AuditLogEntry ต้องไม่ถูกแก้ไข/ลบย้อนหลัง | [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|db-spec.md § AuditLogEntry]] | เก็บแยกเชิงตรรกะจาก entity อื่น (append-only) — ไม่มี operation ใดใน api-spec.md ที่แก้ไข/ลบ AuditLogEntry ที่บันทึกไปแล้ว เพื่อรองรับการตรวจสอบย้อนหลัง |
| ต้องเชื่อมต่อ HOSXP แบบ read-only เท่านั้นทุกจุด | [[../../../03-testing/01-test-plan/acceptance-criteria#NFR-01 (สูง) — Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น\|acceptance-criteria.md § NFR-01 AC-1]] | บังคับที่ระดับ component (HOSXP Access Orchestrator, Authentication & Authorization เฉพาะตอนตรวจสอบ credential HOSXP) ไม่มี component อื่นเชื่อมตรง (ดู [[../architecture#Component Diagram\|architecture.md § Component Diagram]]) |
| OP-11 ล้มเหลว (ไม่สามารถบันทึก log ได้) | [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย\|api-spec.md § OP-11 กรณี error]] | ไม่มีกรณี business error ที่ต้องแสดงต่อผู้ใช้ — ถือเป็นข้อบกพร่องของระบบเองหากเกิดขึ้น (ต้องสำเร็จเสมอเมื่อถูกเรียก) |

## เอกสารอ้างอิง

- [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-04]],
  [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-11]]
- [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § PatientAccessGrant]],
  [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § AuditLogEntry]]
- [[../../feature-list#6. ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง|feature-list.md § ฟีเจอร์ 6]]
- [[../../../03-testing/01-test-plan/test-cases/access-control-audit-log|test-cases/access-control-audit-log.md]]
- [[connect-identify-patient-hosxp]] — บริบทเต็มของ OP-04/OP-11 ใน flow จริง (ฟีเจอร์ 1)
- [[login-provider-id-hosxp]] — จุดเชื่อมต่อ HOSXP แบบ read-only อีกจุดที่ NFR-01 ครอบคลุม (ฟีเจอร์ 7)
