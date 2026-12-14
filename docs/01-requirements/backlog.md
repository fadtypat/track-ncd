# Backlog

Backlog รวมรายการความต้องการเชิงฟังก์ชัน (FR) และไม่ใช่เชิงฟังก์ชัน (NFR) จากเอกสารทั้งหมดใน [[../01-requirements/01-spec/|01-spec/]] (ปัจจุบันมี [[20260822-01-ncd-visit-history-complication-risk-hosxp]], [[20260911-01-email-password-self-registration-login]], [[20261214-01-care-gap-display-patient-detail]] และ [[20261214-02-template-based-patient-summary]]) จัดกลุ่มตามระดับความสำคัญ (สูง = ต้องมีใน MVP)

หมายเหตุ: นี่คือ backlog ฉบับแรกของโปรเจกต์ ยังไม่เคยมีการตั้งโครงสร้างมาก่อนตอนสร้างครั้งแรกเมื่อ 2026-08-22 จึงนำเข้ารายการ FR/NFR ทั้งหมดจากเอกสาร spec ที่มีอยู่จริงในตอนนั้น (ฉบับเดียว) มาไว้ครบตั้งแต่เริ่มต้น — *อัปเดตเมื่อ 2026-09-11*: เพิ่มรายการ FR-16–FR-19/NFR-09 จากเอกสาร spec ใหม่ [[20260911-01-email-password-self-registration-login]] — *อัปเดตเมื่อ 2026-09-12*: แก้ไขคำอธิบายของ FR-19 ให้สะท้อนความสามารถใหม่ที่ผู้ดูแลระบบเลือกบทบาทผู้ใช้ (userRole) ของบัญชีที่อนุมัติได้ (ยังคงเป็นรหัสเดิม ไม่มี FR/NFR ใหม่เพิ่ม) — *อัปเดตเมื่อ 2026-09-13*: เพิ่ม FR-20 (สิทธิ์ superuser ของผู้ดูแลระบบ) จาก [[20260911-01-email-password-self-registration-login]] และแก้ไขคำอธิบายของ NFR-02 ให้สะท้อนการผ่อนคลายจากระดับรายบุคคลผู้ป่วยเป็นระดับรายบทบาทผู้ใช้ (ยังคงเป็นรหัสเดิม) — *อัปเดตเมื่อ 2026-12-10*: ถอดฟีเจอร์จัดการสิทธิ์เข้าถึงผู้ป่วยรายบุคคล (PatientAccessGrant, OP-12/13/14, หน้า access-management) ออกถาวรตามคำสั่งผู้ใช้ — แก้คำอธิบาย FR-20 (ตัดข้อ (ค)) และ NFR-02 ให้สะท้อนการตัด (ยังคงเป็นรหัสเดิม สถานะ Backlog ไม่เปลี่ยน ไม่มี FR/NFR ใหม่) — *อัปเดตเมื่อ 2026-12-12*: แก้ FR-05 จาก 3 เป็น 5 visit ล่าสุดที่มีผล lab (รหัสเดิม สถานะไม่เปลี่ยน) — *อัปเดตเมื่อ 2026-12-13*: ปรับคอลัมน์สถานะจาก "Backlog" ทั้งหมดเป็น Done / In Progress ตามหลักฐานจากการตรวจโค้ดและทดสอบ (ดูหัวข้อ "เกณฑ์สถานะและหลักฐาน" ด้านล่าง) ไม่มีรหัส FR/NFR ใหม่และไม่แก้เนื้อหาความต้องการ — *อัปเดตเมื่อ 2026-12-14*: เพิ่ม FR-21–FR-23 (แสดง care gap รายผู้ป่วยในหน้ารายละเอียดผู้ป่วย) จากเอกสาร spec ใหม่ [[20261214-01-care-gap-display-patient-detail]] สถานะ Backlog ไม่มี NFR ใหม่ ไม่แก้ FR/NFR เดิม — *อัปเดตเมื่อ 2026-12-14 (รอบหลัง)*: เปลี่ยนสถานะ FR-21–FR-23 จาก Backlog เป็น In Progress ตามคำสั่งผู้ใช้ เพราะ implement และ merge แล้ว (PR #37, #38) ไม่มีรหัสใหม่และไม่แก้เนื้อหาความต้องการ — *อัปเดตเมื่อ 2026-12-14 (รอบที่ 3)*: เพิ่ม FR-24–FR-26 และ NFR-10 (ข้อความสรุปผลผู้ป่วยแบบแม่แบบ ไม่ใช้ AI) จากเอกสาร spec ใหม่ [[20261214-02-template-based-patient-summary]] สถานะ Backlog ไม่แก้ FR/NFR เดิม

## เกณฑ์สถานะและหลักฐาน

- **Done**: เคยรันทดสอบกับระบบจริงแล้วผ่าน (หรือผู้ใช้ยืนยันแล้ว) และไม่มีช่องว่างที่ทราบ
- **In Progress**: มีโค้ดรองรับแล้ว แต่ยังมีช่องว่างที่ทราบ หรือยังไม่ได้ทดสอบกับระบบจริง
- **Backlog**: ยังไม่ได้ทำ (ปัจจุบันมี FR-24/FR-25/FR-26/NFR-10 จากเอกสารสรุปผลแบบแม่แบบ เพิ่มเมื่อ 2026-12-14 — FR-21/FR-22/FR-23 เปลี่ยนเป็น In Progress เมื่อ 2026-12-14 หลัง implement แล้ว)

เหตุผลของรายการ In Progress (ตรวจเมื่อ 2026-12-13):

| รหัส | เหตุผลที่ยังไม่เป็น Done |
| --- | --- |
| FR-02 / NFR-01 | ผู้ใช้ตัดสินใจ (2026-12-13) คงใช้ฐาน `trackncd` ในเครื่องไปก่อน ยังไม่เชื่อมต่อ HOSXP จริง จึงยังยืนยันแบบ read-only ระดับฐานข้อมูลไม่ได้ (ระบบอ่านด้วย user `root`; โค้ดฝั่ง HOSXP มีแต่ SELECT) เมื่อจะเชื่อมต่อ HOSXP จริงต้องแก้ชื่อตัวแปร `.env` เป็น `HOSXP_MYSQL_*` และใช้ user ที่มีสิทธิ์ SELECT อย่างเดียว |
| FR-13 | เปลี่ยนแท็บตั้งต้นเป็น Provider ID แล้ว (2026-12-13) ตรวจด้วย typecheck เท่านั้น ยังไม่ได้เปิดหน้า login ดูจริง |
| FR-08 / FR-09 / FR-15 | spec แก้แล้ว (2026-12-13) ให้ใช้ชุดเกณฑ์ ncd_* ชุดเดียว หน้าผู้ป่วยซ่อนแผงรายครั้งแล้ว (merge แล้ว PR #31) เอกสารแผน phase และเอกสารปลายน้ำ sync ตามแล้ว (PR #32, #33 และรอบแก้ตามโค้ด) แต่ยังไม่ได้ทดสอบกับข้อมูลจริงครบทุกกรณี และชุดเกณฑ์ ncd_* ยังไม่มีบันทึกว่าทีมแพทย์รับรองจริง (หมายเหตุแหล่งที่มายังเขียนว่ายังไม่ผ่านการยืนยัน) |
| FR-17 / FR-18 / FR-19 / FR-20 | มีโค้ดและหน้าจอ แต่ยังไม่ได้ทดสอบสมัคร/อนุมัติ/สิทธิ์ admin กับระบบจริงในรอบนี้ |
| NFR-05 | บันทึก audit ครบทุก route แล้ว (route ผูก HN รายตัว + รายชื่อผู้ป่วย/dashboard เป็น 1 รายการต่อการเรียก โดย HN เป็นค่าว่าง ตามที่ผู้ใช้ตัดสินใจ 2026-12-13) เอกสาร (spec/api-spec/db-spec/detailed-design) ปรับตามโค้ดแล้ว แต่ฝั่งถูกปฏิเสธยังไม่ได้ทดสอบกับบัญชีจริง และยังไม่บันทึกกรณีปฏิเสธของรายชื่อผู้ป่วย/dashboard หรือปฏิเสธเพราะบทบาท |
| FR-21 / FR-22 / FR-23 | implement และ merge เข้า main แล้ว (PR #37, #38: endpoint ดู care gap รายผู้ป่วย + แผง care gap ในหน้ารายละเอียดผู้ป่วย + prototype) มีเทสต์อัตโนมัติฝั่ง backend แต่ยังไม่ผ่านการรับรองโดยแพทย์ และยังไม่ได้ตรวจกับ HOSXP จริง (ค่าเทียบ uPCR↔UACR ยังรอแพทย์ยืนยัน) |
| FR-24 / FR-25 / FR-26 / NFR-10 | implement ฝั่ง backend แล้ว (2026-12-14: `patientSummary.service.ts` แนบ `summary` ในผล `GET /patients/:hn/ncd-risk-assessment` — audit 1 รายการต่อการเรียกตามเดิม) มีเทสต์อัตโนมัติ แต่ถ้อยคำแม่แบบยังเป็นร่างที่ทีมแพทย์ยังไม่ตรวจ ยังไม่มีหน้าจอแสดงผล (frontend) และยังไม่ได้ทดสอบกับ HOSXP จริง |
| NFR-06 / NFR-07 / NFR-09 | มีโค้ดรองรับ (การยืนยันตัวตนกับระบบภายนอก, login HOSXP เมื่อ Provider ID ล่ม, นโยบายรหัสผ่านและล็อกบัญชี) แต่ยังไม่ได้ทดสอบสถานการณ์ล้มเหลวกับระบบจริง |

## ระดับความสำคัญ: สูง (MVP)

| รหัส   | หัวข้อ                                                                       | เอกสารอ้างอิง                                                                                                                    | สถานะ   |
| ------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------- |
| FR-01  | กรอก/ค้นหา HN ของผู้ป่วยเอง ผ่านช่องบนหน้าจอหลัก (วิธีเดียว ไม่มีรับค่าอัตโนมัติจาก HOSXP)  | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-01]]               | Done |
| FR-02  | เชื่อมต่อฐานข้อมูล HOSXP แบบ read-only                                       | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-02]]               | In Progress |
| FR-03  | ดึงประวัติ visit ของผู้ป่วยตาม HN                                            | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-03]]               | Done |
| FR-04  | กรอง visit ที่มีผล lab แนบอยู่                                               | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-04]]               | Done |
| FR-05  | แสดง 5 visit ล่าสุดที่มีผล lab                                               | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-05]]               | Done |
| FR-06  | แสดงรายละเอียดผล lab ของแต่ละ visit                                          | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-06]]               | Done |
| FR-07  | กำหนดกลุ่มโรค NCDs (6 กลุ่ม พร้อมรหัส ICD-10) และเกณฑ์ค่า lab สำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-07]] / [[20260822-01-ncd-visit-history-complication-risk-hosxp#กลุ่มโรค NCDs และรหัส ICD-10 (รายละเอียดประกอบ FR-07)\|ตาราง ICD-10]] | Done |
| FR-08  | วิเคราะห์ความเสี่ยงโรคแทรกซ้อนแบบ rule-based                                 | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-08]]               | In Progress |
| FR-09  | แสดงผลการแจ้งเตือน/flag ความเสี่ยงโรคแทรกซ้อน                                | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-09]]               | In Progress |
| NFR-01 | Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น                             | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-01]] | In Progress |
| NFR-02 | Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วยเฉพาะบัญชีที่อนุมัติแล้วและมีบทบาทแพทย์/พยาบาลหรือผู้ดูแลระบบ (ผ่อนคลายจากระดับรายบุคคลผู้ป่วยเป็นระดับรายบทบาทผู้ใช้เมื่อ 2026-09-13; ฟีเจอร์มอบ/เพิกถอนสิทธิ์รายผู้ป่วย PatientAccessGrant/OP-12–14 ถูกถอดออกถาวรเมื่อ 2026-12-10) | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-02]] | Done |
| NFR-03 | Performance: แสดงผลรวดเร็วเพียงพอต่อ workflow ตรวจผู้ป่วย                    | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-03]] | Done |
| NFR-04 | Reliability/Data Accuracy: เกณฑ์คลินิกต้องผ่านการรับรองจากบุคลากรทางการแพทย์ | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-04]] | Done |
| NFR-05 | Auditability: บันทึก log การเข้าถึงข้อมูลผู้ป่วย                             | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-05]] | In Progress |
| FR-11  | เข้าสู่ระบบด้วย Provider ID ของกระทรวงสาธารณสุข                              | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-11]]               | Done |
| FR-12  | เข้าสู่ระบบด้วย username/password ของ HOSXP (read-only)                      | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-12]]               | Done |
| FR-13  | เลือกวิธีเข้าสู่ระบบได้อย่างเท่าเทียมทุกครั้ง (Provider ID หรือ HOSXP)        | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-13]]               | In Progress |
| NFR-06 | Security: ช่องทางยืนยันตัวตนกับระบบภายนอกของกระทรวงสาธารณสุขต้องปลอดภัย       | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-06]] | In Progress |
| NFR-07 | Availability: login ด้วย HOSXP ยังใช้งานได้แม้ระบบ Provider ID ล่ม            | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-07]] | In Progress |
| FR-14  | แจ้งเตือนเมื่อไม่พบข้อมูลผู้ป่วยจาก HN พร้อมให้กรอก/ค้นหาใหม่ได้ทันที (ไม่ reload ทั้งหน้า) | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-14]]               | Done |
| FR-15  | แจ้งสถานะ "ข้อมูลไม่เพียงพอ" เมื่อผล lab ขาดค่าที่จำเป็นต่อบางเกณฑ์วิเคราะห์  | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-15]]               | In Progress |
| NFR-08 | Availability/Reliability: แจ้งเตือนเมื่อฐานข้อมูล HOSXP เชื่อมต่อไม่ได้/down  | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-08]] | Done |
| FR-21 | แสดงแผง care gap รายผู้ป่วยในหน้ารายละเอียดผู้ป่วย (ทุกรายการ 4 สถานะ พร้อมเหตุผล) | [[20261214-01-care-gap-display-patient-detail#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-21]] | In Progress |
| FR-22 | กฎการประเมิน care gap (ประชากร ช่วงย้อนหลัง ยา นัดหมาย และไม่เดาเมื่อข้อมูลไม่พอ) | [[20261214-01-care-gap-display-patient-detail#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-22]] | In Progress |
| FR-23 | ใช้ uPCR แทน UACR และแสดงป้ายเตือนจนกว่าแพทย์ยืนยันค่าเทียบ | [[20261214-01-care-gap-display-patient-detail#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-23]] | In Progress |
| FR-24 | ประกอบข้อความสรุประดับผู้ป่วยจากแม่แบบข้อความคงที่ (ไม่ใช้ AI/โมเดล) สำหรับเบาหวานและความดัน | [[20261214-02-template-based-patient-summary#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-24]] | In Progress |
| FR-25 | ข้อความสรุปใช้เฉพาะผลจากเกณฑ์ที่รับรอง ไม่เดาเมื่อข้อมูลไม่พอ (ห้ามสรุปว่าไม่เสี่ยง) | [[20261214-02-template-based-patient-summary#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-25]] | In Progress |
| FR-26 | แสดงคำเตือนว่าเป็นตัวช่วย พยาบาล/แพทย์เป็นผู้ตัดสินใจ และไม่ระบุการคัดแยก | [[20261214-02-template-based-patient-summary#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-26]] | In Progress |
| NFR-10 | Security/Privacy/Auditability: สรุปผลทำงานในระบบเดียวกัน ไม่ส่งข้อมูลออกนอกเครือข่าย และบันทึก audit log 1 รายการต่อการเรียก | [[20261214-02-template-based-patient-summary#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-10]] | In Progress |

## ระดับความสำคัญ: กลาง

| รหัส | หัวข้อ | เอกสารอ้างอิง | สถานะ |
|---|---|---|---|
| FR-10 | แสดงข้อมูลพื้นฐานของผู้ป่วยประกอบการแสดงผล | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-10]] | Done |
| FR-16 | เข้าสู่ระบบด้วย email/password (Firebase Authentication) — ช่องทางเสริมที่ 3 คู่กับ Provider ID/HOSXP | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-16]] | Done |
| FR-17 | หน้าสมัครสมาชิก (self-registration) สำหรับบัญชี email/password | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-17]] | In Progress |
| FR-18 | สถานะ pending-approval ของบัญชีที่สมัครใหม่ (ใช้งาน login ไม่ได้จนกว่าจะได้รับการอนุมัติ) | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-18]] | In Progress |
| FR-19 | ผู้ดูแลระบบ (admin) อนุมัติ/ปฏิเสธบัญชีที่สมัครผ่านช่องทาง email/password พร้อมกำหนดบทบาทผู้ใช้ (userRole) ของบัญชีที่อนุมัติ (แก้ไขเมื่อ 2026-09-12) | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-19]] | In Progress |
| NFR-09 | Security: นโยบายรหัสผ่านขั้นต่ำและป้องกัน brute-force สำหรับบัญชี email/password | [[20260911-01-email-password-self-registration-login#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-09]] | In Progress |
| FR-20 | สิทธิ์การเข้าถึงระบบแบบ superuser ของผู้ดูแลระบบ (admin) — ดูข้อมูลผู้ป่วย/หน้าจัดการเกณฑ์ทางคลินิกเช่นเดียวกับแพทย์/พยาบาล (*ตัดข้อ "หน้าจัดการสิทธิ์เข้าถึงผู้ป่วย" ออกเมื่อ 2026-12-10*) (ยังคงเป็นบทบาทเดียวที่มีสิทธิ์อนุมัติ/ปฏิเสธบัญชีตาม FR-19) | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-20]] | In Progress |

## ระดับความสำคัญ: ต่ำ

_ยังไม่มีรายการ_
