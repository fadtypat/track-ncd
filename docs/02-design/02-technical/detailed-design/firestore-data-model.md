# Firestore Data Model (Cloud Firestore Schema)

> **เลิกใช้เมื่อ 2026-12-14 (รอบที่ 2):** ระบบเลิกใช้ Cloud Firestore ทั้งหมดแล้ว ทุก collection (รวม `users`) ย้ายเป็นตาราง MySQL `trackncd` — ดู `backend/sql/app-data-schema.sql` เอกสารนี้เหลือเป็นประวัติของโครงสร้างเดิมและแหล่งอ้างอิง field ของ entity (ชื่อ field ใน MySQL เป็น snake_case ตรงกันกับ camelCase ด้านล่าง) ข้อความด้านล่างที่ระบุ Firestore/Firebase Authentication/security rules ไม่ใช้บังคับอีกต่อไป

> **ข้อควรระวังเมื่ออ่านเป็นประวัติ (เพิ่ม 2026-12-14 รอบที่ 2 ตรวจความสอดคล้องกับ [[../db-spec]]):** (1) entity ใหม่ [[../db-spec#2.8 RefreshToken (โทเคนต่ออายุ session)|RefreshToken]]
> (`refresh_tokens`), [[../db-spec#2.9 OAuthState (state ของ OAuth กัน CSRF)|OAuthState]] (`oauth_states`), [[../db-spec#2.10 AppSetting (ตั้งค่าระบบ)|AppSetting]] (`app_settings`)
> **ไม่เคยมีใน Firestore ตามเอกสารนี้** (OAuthState/AppSetting เคยอยู่ใน `oauthStates`/`settings/app` นอกเอกสารนี้ — ย้ายเป็นตาราง MySQL แล้ว) ดู db-spec และ `backend/sql/app-data-schema.sql`;
> (2) **§ 4 กฎ ID ของ `users` = Firebase Authentication UID ไม่ใช้อีกต่อไป** — ตาราง `users` ใน MySQL ใช้ `id` ข้อความ (VARCHAR) ที่ backend กำหนดเอง
> (เช่น `pid_{providerId}` สำหรับบัญชี Provider ID) เป็น primary key; (3) `credentialHash` ในเอกสารนี้ = `password_hash` แบบ scrypt ใน MySQL (ไม่อยู่ใน logical model ของ db-spec และไม่ส่งออกทาง API);
> (4) ส่วน § 3 composite index และ § 4 ID รูปแบบ Firestore auto-ID ไม่ใช้บังคับ — ดัชนี/คีย์จริงดู `app-data-schema.sql`

> **ปรับเมื่อ 2026-12-14 (ผู้ใช้ตัดสินใหม่):** Firestore เหลือเก็บ**เฉพาะข้อมูลผู้ใช้ (collection `users`)** ส่วน `auditLogEntries`, `users/{id}/loginSessions`, `hosxpLoginAttempts` และ `ncdGroups` ย้ายไปเป็นตาราง `audit_log_entries`, `login_sessions`, `hosxp_login_attempts`, `ncd_groups` ใน MySQL `trackncd` (ดู `backend/sql/app-data-schema.sql`, [[../db-spec]] หมายเหตุหัวข้อ 1) — ส่วนของ collection เหล่านั้นด้านล่างเป็นประวัติการออกแบบเดิม ไม่ใช่โครงสร้างปัจจุบัน; ดัชนีที่ยังจำเป็นกับ Firestore คือของ `users`

เอกสารนี้แปลง entity เชิง logical ใน [[../db-spec|db-spec.md]] § 2 (Entity ที่ระบบนี้เป็นเจ้าของ)
ให้เป็นโครงสร้างข้อมูลจริงของ **Cloud Firestore** ตามที่ [[../technology-stack|technology-stack.md]]
§ 2.4 ตัดสินใจไว้ (NoSQL document store) — เป็นเอกสารเสริมข้ามฟีเจอร์ (cross-cutting) ไม่ใช่ detailed
design ต่อฟีเจอร์เดียวแบบไฟล์อื่นในโฟลเดอร์นี้ เพราะโครงสร้าง collection ครอบคลุมหลายฟีเจอร์พร้อมกัน
(ฟีเจอร์ 6, 7 และจุดเชื่อมโยงกับฟีเจอร์อื่นผ่าน `patientHN`)

> **ขอบเขตเอกสาร**: ไม่ทดแทน [[../db-spec|db-spec.md]] — db-spec.md ยังคงเป็นแหล่งอ้างอิง logical
> model หลัก (attribute/ความสัมพันธ์/business rule) เอกสารนี้เพิ่มเฉพาะ**การตัดสินใจที่ผูกกับ
> Firestore โดยเฉพาะ** (โครงสร้าง collection/subcollection, กลยุทธ์ denormalize, composite index,
> รูปแบบ document ID) ตามที่ [[../technology-stack|technology-stack.md]] § 4 แนะนำให้ทำต่อหลัง
> ตัดสินใจ tech stack — Entity กลุ่ม B (Patient, Visit, LabResult) และกลุ่ม C
> (RiskAssessmentResult) **ไม่มี collection ใน Firestore** เพราะกลุ่ม B อ่านสดจาก HOSXP ผ่าน driver
> `mysql2` เสมอ ([[../db-spec#1. ภาพรวมโดเมนข้อมูล|db-spec.md § 1]], NFR-01) และกลุ่ม C คำนวณสด
> ไม่ persist ([[../db-spec#4. Entity คำนวณชั่วคราว (ไม่ persist ถาวรโดยไม่จำเป็น)|db-spec.md § 4]])

> **อัปเดตเมื่อ 2026-09-11 (ฟีเจอร์ 8)**: ขยาย collection `users` ให้ครอบคลุม attribute ใหม่ที่
> [[../db-spec#2.1 User (ผู้ใช้ระบบ)|db-spec.md § 2.1 User]] เพิ่มเข้ามาเมื่อ 2026-09-11 รองรับ
> [[../../feature-list#8. เข้าสู่ระบบด้วย Email/Password (Self-Registration) และการอนุมัติบัญชีโดยผู้ดูแลระบบ|ฟีเจอร์ 8]]
> ([[../../../01-requirements/backlog|FR-16–FR-19, NFR-09]]) — เป็นการเพิ่ม field ตามที่ db-spec.md
> นิยามไว้แล้วเท่านั้น (mapping ตรงตัว ไม่มีจุดกำกวมใหม่ในการแปลงเป็น Firestore) ไม่กระทบ field เดิม
> ของ `users`/`loginSessions` แต่อย่างใด — ดูรายละเอียด sequence/state diagram ที่ใช้ field เหล่านี้ที่
> [[login-email-password-self-registration]]
>
> **อัปเดตเมื่อ 2026-09-12 (ปิดช่องว่าง NFR-09)**: เพิ่ม field `failedLoginAttempts`/`lockedUntil` ใน
> `users` รองรับ attribute "จำนวนครั้งที่พยายาม login ผิดสะสม"/"เวลาที่ถูกล็อกจนถึง" ที่
> [[../db-spec#2.1 User (ผู้ใช้ระบบ)|db-spec.md § 2.1 User]] เพิ่มเข้ามาเมื่อ 2026-09-12 (ปิดช่องว่างที่
> [[../nfr-review#ช่องว่างใหม่: NFR-09 — db-spec.md ไม่มี attribute เก็บจำนวนครั้ง login ผิด/เวลาที่ถูกล็อกของ User (พบ 2026-09-12)|nfr-review.md]]
> ตรวจพบ) — เป็นการเพิ่ม field ตามที่ db-spec.md นิยามไว้แล้วเท่านั้น (mapping ตรงตัว) ไม่มี query pattern
> ใหม่ที่ต้องใช้ composite index เพิ่ม (อ่าน/แก้ไข field นี้ผ่าน document เดียวกันที่ query ด้วย `email`
> อยู่แล้วใน [[../api-spec#OP-16 เข้าสู่ระบบด้วย Email/Password|OP-16]]) ดูรายละเอียด business rule
> เงื่อนไข reset ที่ฟันธงแล้วที่ [[../../../05-log/20260912-log|05-log/20260912-log.md]]

> **แก้ไขเมื่อ 2026-09-13 (NFR-02 ผ่อนคลาย + FR-20 — สำคัญ)**: [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-04]]
> เลิกอ่าน collection `patientAccessGrants` แล้ว เปลี่ยนไปอ่าน `userRole`/`accountStatus` ของ
> document เดียวกับที่ Firebase Authentication UID ผูกไว้ใน `users` แทน (ไม่มี field ใหม่ — ทั้งสอง
> field มีอยู่แล้วใน schema เดิม) — **§ 2 และ § 3 ด้านล่างที่เคยอ้าง OP-04 เป็นเหตุผลของโครงสร้าง/
> composite index ของ `patientAccessGrants` ถูกแก้ไขให้ตรงกับความเป็นจริงใหม่นี้แล้ว** ไม่มี field/
> collection ใดถูกลบ — `patientAccessGrants` ยังคงอยู่และใช้งานได้ตามเดิมทุกประการผ่าน
> [[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]]–[[../api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-14]]
> เพียงแต่ไม่ใช่ collection ที่ OP-04 อ่านอีกต่อไป

> **แก้ไขเมื่อ 2026-12-10 (ถอดฟีเจอร์จัดการสิทธิ์เข้าถึงผู้ป่วยรายบุคคลออกถาวร — สำคัญ)**: ผู้ใช้สั่งถอด
> PatientAccessGrant และ [[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]]–[[../api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-14]]
> ออก**ถาวร** (ดู [[../db-spec|db-spec.md]]/[[../api-spec|api-spec.md]] หมายเหตุ "แก้ไขเมื่อ 2026-12-10") —
> collection **`patientAccessGrants` จึงมีสถานะ "ถอดถาวร 2026-12-10"**: ไม่ใช่ collection ที่ระบบเป็นเจ้าของ/
> อ่าน/เขียนอีกต่อไป และ composite index 2 รายการของมัน (ดู § 3) ไม่ต้องประกาศ/ใช้งานอีก — เนื้อหาเดิมใน
> § 1–§ 4 ที่เกี่ยวกับ `patientAccessGrants` **คงไว้เป็นประวัติการตัดสินใจ ไม่ลบ** (ข้อความที่ว่า
> "ยังคงอยู่และใช้งานได้ตามเดิมทุกประการ" ในหมายเหตุ 2026-09-13 ด้านบนไม่เป็นจริงอีกต่อไป) ส่วน
> `auditLogEntries` ([[../../../01-requirements/backlog|NFR-05]]) และ index ของมัน **ไม่กระทบ** ยังคงอยู่ครบ
> (ข้อมูลเดิมที่อาจค้างอยู่ใน collection นี้บน Firestore จริง/index/security rules เป็นเรื่องของ implementation
> ไม่ถูกลบโดยเอกสารนี้)

> **หมายเหตุ (เพิ่มเมื่อ 2026-12-13 — ยังไม่ได้ออกแบบ)**: [[../db-spec#2.7 NcdCriteriaSet (ชุดเกณฑ์ ncd_*)|db-spec.md § 2.7 NcdCriteriaSet]]
> เป็น entity ใหม่ที่ระบบนี้เป็นเจ้าของ (ใช้โดย OP-07/OP-20/OP-21 — ดู [[complication-risk-analysis]],
> [[clinical-risk-criteria]] § 5) แต่**ยังไม่มีการกำหนดโครงสร้าง collection/ส่วนประกอบของชุดในเอกสารนี้** เพราะ
> การแปลงส่วนประกอบของชุด (ปิงปองจราจร, นิยามโรคแทรกซ้อน, กฎรายระบบ, ระดับผลรวม, เป้าหมายควบคุม, care gap)
> ว่าจะฝังในเอกสารเดียวหรือแยกชั้นย่อย เป็นจุดตัดสินใจที่ต้องถามผู้ใช้ก่อน — ส่วน `clinicalCriteria` ด้านล่างยังคงเดิม
> (ไม่ถูกใช้ประเมินในหน้าผู้ป่วยแล้ว แต่ OP-08–OP-10 ยังใช้)
>
> **เพิ่มเมื่อ 2026-12-14 รอบที่ 2 (ยังไม่ได้ออกแบบโครงสร้าง)**: ส่วน care gap ของ NcdCriteriaSet มี 2 ส่วนย่อยใหม่ตาม
> [[../db-spec#2.7 NcdCriteriaSet (ชุดเกณฑ์ ncd_*)|db-spec § 2.7]] — ค่านิยามตัวเลข 5 ตัว และบันทึกยืนยันค่าเทียบ uPCR (nullable ทั้งก้อน,
> ผู้ยืนยันเป็นข้อความ) ใช้โดย OP-22 ([[care-gap-patient-detail]]) อยู่ภายใต้การรับรองทั้งชุดตาม NFR-04 และไม่มี operation แก้หลังสร้าง
> — การจัดวางใน collection ยังรอการตัดสินใจเรื่องโครงสร้างส่วนประกอบของชุดตามหมายเหตุด้านบน (ไม่ตัดสินในรอบนี้)

> **แก้ไขเมื่อ 2026-12-13 รอบที่ 2 (audit log — NFR-05; ไม่มี FR/NFR ใหม่)**: ปรับ `auditLogEntries` ให้ตรง
> [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § 2.6]] และโค้ดจริง
> (`backend/src/repositories/auditLogEntries.repository.ts`): (1) `patientHN` เป็น **null ได้**;
> (2) เพิ่ม field **`scope`** (ชนิดการเข้าถึง: `patient` / `patient_list` / `dashboard`);
> (3) กฎความสอดคล้อง: `scope = "patient"` ⇔ `patientHN` มีค่า (ชนิดอื่นต้องเป็น null) บันทึก 1 document ต่อ 1 การเรียก;
> (4) `reason` ไม่อ้าง "สิทธิ์รายผู้ป่วย" (PatientAccessGrant ถอดถาวรแล้ว) — ดู
> [[access-control-audit-log]] § 1.1/§ 4
>
> **แก้ไขเมื่อ 2026-12-13 รอบที่ 3 (ตรงโค้ดจริง — แก้ข้อ (4) ข้างต้นที่ล้ำหน้าโค้ด)**: รายการ `result = denied` มีเฉพาะ
> `scope = "patient"` (มี `patientHN`) เท่านั้น และ `reason` มีเพียง 2 ค่า: "บัญชีไม่อยู่ในสถานะใช้งานได้ (ถูกระงับหรือรออนุมัติ)" /
> "ไม่พบบัญชีผู้ใช้" (ตาม [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|api-spec.md § OP-11]] /
> [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)|db-spec.md § 2.6]]); รายการ `patient_list`/`dashboard` มีเฉพาะ
> `result = success` (`reason = null`); ยังไม่มีรายการ `denied` ที่มาจากการปฏิเสธเพราะบทบาท และไม่มีรายการเมื่อ session ใช้ไม่ได้/ไม่มี
> header (ไม่ทราบ `accessedByUserId`) — เป็นข้อสังเกต "ยังไม่ครอบคลุม" ไม่ใช่ข้อกำหนดใหม่
> *(หมายเหตุ: ถ้อยคำ "scope" ใน document เป็นชื่อ field จริงของโค้ด ส่วนใน db-spec ใช้ชื่อเชิง logical "ชนิดการเข้าถึง")*

## 1. โครงสร้าง Collection

```
users/{userId}
  ├── fullName: string
  ├── clinicalRole: string
  ├── userRole: "clinical_staff" | "admin"                    ← เพิ่มเมื่อ 2026-09-11 (ฟีเจอร์ 8)
  ├── providerId: string | null
  ├── hosxpUsername: string | null
  ├── email: string | null                                     ← เพิ่มเมื่อ 2026-09-11 (ฟีเจอร์ 8)
  ├── credentialHash: string | null                             ← เพิ่มเมื่อ 2026-09-11 (ฟีเจอร์ 8, sensitive)
  ├── approvalStatus: "pending_approval" | "approved" | "rejected" | null  ← เพิ่มเมื่อ 2026-09-11
  ├── rejectionReason: string | null                            ← เพิ่มเมื่อ 2026-09-11 (ฟีเจอร์ 8)
  ├── reviewedByUserId: string | null                           ← เพิ่มเมื่อ 2026-09-11 (ฟีเจอร์ 8)
  ├── reviewedAt: timestamp | null                              ← เพิ่มเมื่อ 2026-09-11 (ฟีเจอร์ 8)
  ├── failedLoginAttempts: number | null                         ← เพิ่มเมื่อ 2026-09-12 (NFR-09, เฉพาะบัญชี email/password, ค่าเริ่มต้น 0, reset เฉพาะเมื่อ login สำเร็จเท่านั้น)
  ├── lockedUntil: timestamp | null                              ← เพิ่มเมื่อ 2026-09-12 (NFR-09, เฉพาะบัญชี email/password, null = ไม่ได้ถูกล็อก)
  ├── accountStatus: "active" | "suspended"
  └── loginSessions/{sessionId}            ← subcollection
        ├── loginMethod: "provider_id" | "hosxp" | "email_password"  ← ค่า "email_password" เพิ่มเมื่อ 2026-09-11
        ├── loggedInAt: timestamp
        └── status: "active" | "ended"

patientAccessGrants/{grantId}              ← **ถอดถาวร 2026-12-10 (ประวัติ — ไม่มีใน schema ปัจจุบัน)** top-level (ไม่ nest ใต้ users)
  ├── granteeUserId: string
  ├── grantorUserId: string
  ├── patientHN: string                     ← logical ref ไป HOSXP เท่านั้น
  ├── scope: string
  ├── status: "active" | "revoked"
  ├── grantedAt: timestamp
  ├── revokedByUserId: string | null
  └── revokedAt: timestamp | null

clinicalCriteria/{criteriaId}
  ├── ncdGroupId: string
  ├── labParameter: string
  ├── comparisonOperator: "gt" | "lt" | "gte" | "lte"
  ├── thresholdValue: number
  ├── unit: string
  ├── relatedComplicationName: string
  ├── certificationStatus: "pending" | "certified"
  ├── certifiedByUserId: string | null
  ├── certifiedAt: timestamp | null
  └── lastUpdatedAt: timestamp

ncdGroups/{groupId}                         ← lookup คงที่ 6 รายการ
  ├── name: string
  └── icd10Range: string

auditLogEntries/{entryId}                   ← top-level, append-only
  ├── scope: "patient" | "patient_list" | "dashboard"   ← เพิ่มเมื่อ 2026-12-13 รอบที่ 2 (= "ชนิดการเข้าถึง" ใน db-spec § 2.6; รายการเก่าที่ไม่มี field นี้ถือเป็น "patient")
  ├── patientHN: string | null                          ← แก้ไขเมื่อ 2026-12-13 รอบที่ 2: มีค่าเมื่อ scope = "patient"; เป็น null เมื่อ scope = "patient_list"/"dashboard"
  ├── accessedByUserId: string
  ├── accessedAt: timestamp
  ├── result: "success" | "denied"                      ← แก้ไขเมื่อ 2026-12-13 รอบที่ 3: "denied" มีเฉพาะ scope = "patient"
  └── reason: string | null                             ← null เมื่อ success; เมื่อ denied = "บัญชีไม่อยู่ในสถานะใช้งานได้ (ถูกระงับหรือรออนุมัติ)" หรือ "ไม่พบบัญชีผู้ใช้"
```

| Collection (Firestore) | Entity เชิง logical ใน db-spec.md | Attribute mapping |
|---|---|---|
| `users` | [[../db-spec#2.1 User (ผู้ใช้ระบบ)\|User]] | field ตรงตัวทุก attribute (รวม attribute ที่เพิ่มเมื่อ 2026-09-11 สำหรับฟีเจอร์ 8: `userRole`, `email`, `credentialHash`, `approvalStatus`, `rejectionReason`, `reviewedByUserId`, `reviewedAt`; และ attribute ที่เพิ่มเมื่อ 2026-09-12 ปิดช่องว่าง NFR-09: `failedLoginAttempts`, `lockedUntil`) |
| `users/{userId}/loginSessions` | [[../db-spec#2.2 LoginSession (เซสชันการเข้าสู่ระบบ)\|LoginSession]] | "ผู้ใช้" ไม่ต้องมี field แยกเพราะเป็น parent ของ subcollection อยู่แล้ว |
| ~~`patientAccessGrants`~~ (**ถอดถาวร 2026-12-10**) | [[../db-spec#2.3 PatientAccessGrant (สิทธิ์การเข้าถึงข้อมูลผู้ป่วย)\|PatientAccessGrant]] (ถอดถาวร) | (ประวัติ) field ตรงตัวทุก attribute |
| `clinicalCriteria` | [[../db-spec#2.5 ClinicalCriteria (เกณฑ์ทางคลินิก)\|ClinicalCriteria]] | field ตรงตัวทุก attribute |
| `ncdGroups` | [[../db-spec#2.4 NCDGroup (กลุ่มโรค NCDs)\|NCDGroup]] | field ตรงตัวทุก attribute |
| `auditLogEntries` | [[../db-spec#2.6 AuditLogEntry (บันทึกการเข้าถึงข้อมูลผู้ป่วย)\|AuditLogEntry]] | field ตรงตัวทุก attribute — "ชนิดการเข้าถึง" = `scope` (รายผู้ป่วย = `patient`, รายชื่อผู้ป่วย = `patient_list`, dashboard = `dashboard`), "HN ผู้ป่วยที่ถูกเข้าถึง" = `patientHN` (nullable), "ผู้ใช้ที่เข้าถึง" = `accessedByUserId`, "เวลาที่เข้าถึง" = `accessedAt`, "ผลลัพธ์" = `result`, "เหตุผล" = `reason` (*แก้ไขเมื่อ 2026-12-13 รอบที่ 2*; รอบที่ 3: `result = denied` เฉพาะ `scope = patient` เหตุผล 2 แบบข้างต้น, `patient_list`/`dashboard` มีเฉพาะ `success`) |

## 2. เหตุผลออกแบบเฉพาะของ Firestore (NoSQL)

- **(ประวัติ — ถอดถาวร 2026-12-10, ไม่มีผลกับ schema ปัจจุบัน) `patientAccessGrants` เป็น top-level ไม่ nest ใต้ `users`**: ต้อง query ได้ 2 ทิศทางเท่ากันตาม
  [[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]] (ตรวจสอบสิทธิ์ซ้ำของ user+HN คู่เดียวกัน —
  `where granteeUserId ==`) และการดูภาพรวมเชิงบริหารว่าใครมีสิทธิ์เข้าถึง HN ใดบ้าง (`where
  patientHN ==`) การ nest ใต้ user จะทำให้ query ทิศทางที่สองทำไม่ได้โดยตรงใน Firestore — *แก้ไขเมื่อ
  2026-09-13*: เดิมเหตุผลนี้อ้างอิง [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย|OP-04]]
  ด้วย แต่ OP-04 เลิกอ่าน collection นี้แล้วตั้งแต่ 2026-09-13 (ดูหมายเหตุหัวเอกสาร) โครงสร้าง
  top-level ยังคงจำเป็นเช่นเดิมด้วยเหตุผลของ OP-12/OP-14 ที่เหลืออยู่
- **`loginSessions` เป็น subcollection ของ `users`**: ไม่มี operation ใดต้อง query ข้าม user
  (ต่างจาก audit log ที่ [[../api-spec#OP-11 บันทึก audit log การเข้าถึงข้อมูลผู้ป่วย|OP-11]]/การ
  ตรวจสอบย้อนหลังต้อง query ข้าม user ได้) การเก็บใกล้ user เจ้าของช่วยลดจำนวน field ที่ต้อง
  denormalize และลบ session ทั้งหมดของ user ได้ง่ายเมื่อบัญชีถูกระงับ
- **ไม่ denormalize ข้อมูลผู้ป่วย (ชื่อ/อายุ) เข้าไปใน `patientAccessGrants`/`auditLogEntries`**:
  แม้ pattern NoSQL ทั่วไปมักแนะนำ denormalize เพื่อลดจำนวน read แต่ Patient เป็นข้อมูลภายนอกจาก
  HOSXP ที่ระบบไม่มีสิทธิ์เขียน/sync กลับ ([[../../../01-requirements/backlog|NFR-01]]) การ
  denormalize จะทำให้ชื่อ/ข้อมูลเก่าค้าง (stale) เมื่อ HOSXP มีการแก้ไข — สอดคล้องกับที่
  [[../technology-stack#2.9 Caching: ไม่มี caching layer แยก|technology-stack.md § 2.9]] เลือกดึง
  ข้อมูลสดทุกครั้งอยู่แล้ว จึงเก็บเฉพาะ `patientHN` แล้วค่อยไปดึงรายละเอียดจาก HOSXP ตอน query
- **`RiskAssessmentResult` ไม่มี collection**: [[../db-spec#4.1 RiskAssessmentResult (ผลการวิเคราะห์ความเสี่ยงระดับผู้ป่วย)|db-spec.md § 4.1]]
  ยืนยันชัดว่าเป็นผลระดับผู้ป่วย (แก้ไข 2026-12-13) คำนวณสด ชั่วคราว ไม่ persist — ถ้าในอนาคตมีการเพิ่ม FR ให้เก็บประวัติผลวิเคราะห์
  ย้อนหลัง (ดู [[../db-spec#7. ประเด็นรอตัดสินใจ|db-spec.md § 7]]) ต้องเพิ่ม collection `riskAssessmentResults`
  ที่นี่ในภายหลัง
- **`ncdGroups`/`clinicalCriteria` แยก collection กัน แม้เป็น lookup ขนาดเล็ก**: เพราะ
  ClinicalCriteria ถูกแก้ไข/รับรองผ่าน [[../api-spec#OP-09 กำหนด/ปรับปรุงเกณฑ์ทางคลินิก|OP-09]]/
  [[../api-spec#OP-10 รับรองเกณฑ์ทางคลินิก|OP-10]] บ่อยกว่า NCDGroup มาก (ข้อมูลอ้างอิง ICD-10 คงที่)
  แยก collection ช่วยไม่ต้องอ่าน/เขียนข้อมูลที่ไม่เกี่ยวข้องกัน

## 3. Composite Index ที่ต้องสร้างเพิ่ม

Firestore ไม่ auto-create composite index ให้ ต้องประกาศล่วงหน้าก่อน deploy จริงสำหรับ query ที่ใช้
มากกว่า 1 field ร่วมกับการเรียงลำดับ/ความไม่เท่ากัน:

| Collection | Field ที่ต้องทำ composite index | Query ที่ต้องใช้ |
|---|---|---|
| ~~`patientAccessGrants`~~ (**ถอดถาวร 2026-12-10 — ไม่ต้องประกาศ index นี้อีก**) | `granteeUserId` (ASC) + `status` (ASC) | (ประวัติ) ดูสิทธิ์ที่ "มีผลใช้งาน" ของผู้ใช้ปัจจุบัน (หน้าจัดการสิทธิ์เข้าถึงผู้ป่วยของตนเอง — self-service) *(แก้ไขเมื่อ 2026-09-13: เดิม index นี้ระบุว่าใช้โดย [[../api-spec#OP-04 ตรวจสอบสิทธิ์การเข้าถึงข้อมูลผู้ป่วย\|OP-04]] แต่ OP-04 เลิกอ่าน `patientAccessGrants` แล้วตั้งแต่ 2026-09-13 — index นี้ยังคงจำเป็นสำหรับหน้าจัดการสิทธิ์ที่ผู้ใช้ดูรายการสิทธิ์ของตนเอง)* |
| ~~`patientAccessGrants`~~ (**ถอดถาวร 2026-12-10 — ไม่ต้องประกาศ index นี้อีก**) | `patientHN` (ASC) + `status` (ASC) | (ประวัติ) ตรวจสอบสิทธิ์ซ้ำก่อนสร้างใน [[../api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย\|OP-12]] |
| `auditLogEntries` | `patientHN` (ASC) + `accessedAt` (DESC) | ตรวจสอบย้อนหลังว่าใครเข้าถึงผู้ป่วยรายนี้บ้าง ([[../../../01-requirements/backlog|NFR-05]]) — *หมายเหตุ 2026-12-13 รอบที่ 2*: รายการ `patient_list`/`dashboard` มี `patientHN = null` จึงไม่ปรากฏในการค้นตาม HN (ตั้งใจ — ไม่ผูกผู้ป่วยรายเดียว) แต่ค้นได้ผ่าน index `accessedByUserId` ด้านล่าง; ไม่ต้องเพิ่ม index ใหม่ (รอบที่ 3: รายการ `denied` ทั้งหมดเป็น `patient` จึงค้นตาม HN ได้เสมอ) |
| `auditLogEntries` | `accessedByUserId` (ASC) + `accessedAt` (DESC) | ตรวจสอบย้อนหลังว่าผู้ใช้รายนี้เข้าถึงผู้ป่วยรายใดบ้าง |

> **หมายเหตุ (เพิ่มเมื่อ 2026-09-11, ฟีเจอร์ 8)**: query ใหม่ของ
> [[../api-spec#OP-17 ดึงรายการบัญชีที่รอการอนุมัติ|OP-17]] (`where userRole == "clinical_staff" and
> approvalStatus == "pending_approval"`) และ [[../api-spec#OP-16 เข้าสู่ระบบด้วย Email/Password|OP-16]]
> (`where email == <ค่าที่กรอก>`) เป็น query แบบ single-field equality/ไม่มีการเรียงลำดับร่วม —
> Firestore สร้าง single-field index ให้อัตโนมัติอยู่แล้ว **ไม่ต้องประกาศ composite index เพิ่ม**
> สำหรับ 2 query นี้ (ต่างจาก query อื่นในตารางข้างต้นที่ต้องประกาศเอง)
>
> **หมายเหตุ (เพิ่มเมื่อ 2026-09-12, ปิดช่องว่าง NFR-09)**: การอ่าน/แก้ไข `failedLoginAttempts` และ
> `lockedUntil` ของ [[../api-spec#OP-16 เข้าสู่ระบบด้วย Email/Password|OP-16]] เกิดขึ้นบน document
> เดียวกับที่ query ด้วย `email` ไว้แล้วข้างต้นเสมอ (ไม่มี query แยกต่างหากด้วย field เหล่านี้)
> **จึงไม่ต้องประกาศ composite index เพิ่มสำหรับกลไก lockout นี้**

## 4. รูปแบบ Document ID

| Collection | รูปแบบ ID | เหตุผล |
|---|---|---|
| `users` | Firebase Authentication UID | ใช้ UID เดียวกับที่ [[../technology-stack#2.7 Session/Authentication: Firebase Authentication|technology-stack.md § 2.7]] ออกให้ตอน login เพื่อผูก document กับบัญชีโดยตรง ไม่ต้องเก็บ mapping แยก — ครอบคลุมทั้ง 3 เส้นทาง login (custom provider ของ Provider ID/HOSXP และ built-in provider ของ email/password ที่เพิ่มเมื่อ 2026-09-11 ล้วนออก UID ผ่าน Firebase Authentication เหมือนกัน) |
| `users/{userId}/loginSessions`, ~~`patientAccessGrants`~~ (ถอดถาวร 2026-12-10), `auditLogEntries` | Firestore auto-ID | ไม่มี natural key — รหัสเซสชัน/รหัสสิทธิ์ (ประวัติ)/รหัสรายการ log ใน db-spec.md เป็นเพียง identifier เชิง logical ที่ auto-ID ทำหน้าที่แทนได้ |
| `ncdGroups` | slug คงที่ (เช่น `diabetes`, `hypertension`, `ckd`, `heart-disease`, `stroke`, `copd`) | เป็น lookup ที่อ้างอิงตรงบ่อยจาก `clinicalCriteria.ncdGroupId` — slug อ่านง่ายกว่า auto-ID เวลา debug |
| `clinicalCriteria` | Firestore auto-ID | เกณฑ์เพิ่ม/แก้ไขได้เรื่อยๆ ตาม [[../api-spec#OP-09 กำหนด/ปรับปรุงเกณฑ์ทางคลินิก|OP-09]] ไม่มี natural key คงที่ |

## เอกสารอ้างอิง

- [[../db-spec]] — logical model หลักที่เอกสารนี้แปลงมาเป็นโครงสร้าง Firestore จริง
- [[../technology-stack#2.4 Database engine: Cloud Firestore|technology-stack.md § 2.4]] — ที่มาของ
  การเลือก Cloud Firestore
- [[../api-spec]] — operation ที่กำหนด query pattern ซึ่งเป็นที่มาของ composite index ใน § 3
- [[access-control-audit-log]] — sequence diagram ของ OP-04 (อ่าน `users`, แก้ไขเมื่อ 2026-09-13)/
  OP-11 (query collection `auditLogEntries`) ตามที่ออกแบบไว้ที่นี่ (OP-12/OP-13/OP-14 และ `patientAccessGrants`
  ถอดถาวร 2026-12-10 — ส่วนนั้นของ access-control-audit-log เป็นประวัติ)
- [[login-provider-id-hosxp]] — sequence diagram ที่เขียน `users/{userId}/loginSessions`
- [[login-email-password-self-registration]] — sequence diagram ของ OP-15/OP-16/OP-17/OP-18
  (ฟีเจอร์ 8, เพิ่มเมื่อ 2026-09-11) ที่ใช้/แก้ไข field ใหม่ของ `users` ตามที่ระบุใน § 1 ข้างต้น
  (รวม `failedLoginAttempts`/`lockedUntil` ที่เพิ่มเมื่อ 2026-09-12)
- [[../nfr-review#ช่องว่างใหม่: NFR-09 — db-spec.md ไม่มี attribute เก็บจำนวนครั้ง login ผิด/เวลาที่ถูกล็อกของ User (พบ 2026-09-12)|nfr-review.md]]
  — รายงานที่ตรวจพบช่องว่าง NFR-09 ซึ่งเป็นที่มาของ field `failedLoginAttempts`/`lockedUntil`
- [[../../../05-log/20260912-log|05-log/20260912-log.md]] — บันทึกคำถาม/คำตอบที่ผู้ใช้ยืนยันผ่าน
  `AskUserQuestion` เรื่องเงื่อนไข reset ของ field ทั้งสองนี้
