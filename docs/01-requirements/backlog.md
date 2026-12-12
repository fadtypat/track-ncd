# Backlog

Backlog รวมรายการความต้องการเชิงฟังก์ชัน (FR) และไม่ใช่เชิงฟังก์ชัน (NFR) จากเอกสารทั้งหมดใน [[../01-requirements/01-spec/|01-spec/]] (ปัจจุบันมี [[20260822-01-ncd-visit-history-complication-risk-hosxp]] และ [[20260911-01-email-password-self-registration-login]]) จัดกลุ่มตามระดับความสำคัญ (สูง = ต้องมีใน MVP)

หมายเหตุ: นี่คือ backlog ฉบับแรกของโปรเจกต์ ยังไม่เคยมีการตั้งโครงสร้างมาก่อนตอนสร้างครั้งแรกเมื่อ 2026-08-22 จึงนำเข้ารายการ FR/NFR ทั้งหมดจากเอกสาร spec ที่มีอยู่จริงในตอนนั้น (ฉบับเดียว) มาไว้ครบตั้งแต่เริ่มต้น — *อัปเดตเมื่อ 2026-09-11*: เพิ่มรายการ FR-16–FR-19/NFR-09 จากเอกสาร spec ใหม่ [[20260911-01-email-password-self-registration-login]] — *อัปเดตเมื่อ 2026-09-12*: แก้ไขคำอธิบายของ FR-19 ให้สะท้อนความสามารถใหม่ที่ผู้ดูแลระบบเลือกบทบาทผู้ใช้ (userRole) ของบัญชีที่อนุมัติได้ (ยังคงเป็นรหัสเดิม ไม่มี FR/NFR ใหม่เพิ่ม) — *อัปเดตเมื่อ 2026-09-13*: เพิ่ม FR-20 (สิทธิ์ superuser ของผู้ดูแลระบบ) จาก [[20260911-01-email-password-self-registration-login]] และแก้ไขคำอธิบายของ NFR-02 ให้สะท้อนการผ่อนคลายจากระดับรายบุคคลผู้ป่วยเป็นระดับรายบทบาทผู้ใช้ (ยังคงเป็นรหัสเดิม) — *อัปเดตเมื่อ 2026-12-10*: ถอดฟีเจอร์จัดการสิทธิ์เข้าถึงผู้ป่วยรายบุคคล (PatientAccessGrant, OP-12/13/14, หน้า access-management) ออกถาวรตามคำสั่งผู้ใช้ — แก้คำอธิบาย FR-20 (ตัดข้อ (ค)) และ NFR-02 ให้สะท้อนการตัด (ยังคงเป็นรหัสเดิม สถานะ Backlog ไม่เปลี่ยน ไม่มี FR/NFR ใหม่) — *อัปเดตเมื่อ 2026-12-12*: แก้ FR-05 จาก 3 เป็น 5 visit ล่าสุดที่มีผล lab (รหัสเดิม สถานะไม่เปลี่ยน)

## ระดับความสำคัญ: สูง (MVP)

| รหัส   | หัวข้อ                                                                       | เอกสารอ้างอิง                                                                                                                    | สถานะ   |
| ------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------- |
| FR-01  | กรอก/ค้นหา HN ของผู้ป่วยเอง ผ่านช่องบนหน้าจอหลัก (วิธีเดียว ไม่มีรับค่าอัตโนมัติจาก HOSXP)  | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-01]]               | Backlog |
| FR-02  | เชื่อมต่อฐานข้อมูล HOSXP แบบ read-only                                       | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-02]]               | Backlog |
| FR-03  | ดึงประวัติ visit ของผู้ป่วยตาม HN                                            | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-03]]               | Backlog |
| FR-04  | กรอง visit ที่มีผล lab แนบอยู่                                               | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-04]]               | Backlog |
| FR-05  | แสดง 5 visit ล่าสุดที่มีผล lab                                               | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-05]]               | Backlog |
| FR-06  | แสดงรายละเอียดผล lab ของแต่ละ visit                                          | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-06]]               | Backlog |
| FR-07  | กำหนดกลุ่มโรค NCDs (6 กลุ่ม พร้อมรหัส ICD-10) และเกณฑ์ค่า lab สำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-07]] / [[20260822-01-ncd-visit-history-complication-risk-hosxp#กลุ่มโรค NCDs และรหัส ICD-10 (รายละเอียดประกอบ FR-07)\|ตาราง ICD-10]] | Backlog |
| FR-08  | วิเคราะห์ความเสี่ยงโรคแทรกซ้อนแบบ rule-based                                 | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-08]]               | Backlog |
| FR-09  | แสดงผลการแจ้งเตือน/flag ความเสี่ยงโรคแทรกซ้อน                                | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-09]]               | Backlog |
| NFR-01 | Security: เชื่อมต่อ HOSXP แบบ read-only เท่านั้น                             | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-01]] | Backlog |
| NFR-02 | Security/Privacy: จำกัดสิทธิ์การเข้าถึงข้อมูลผู้ป่วยเฉพาะบัญชีที่อนุมัติแล้วและมีบทบาทแพทย์/พยาบาลหรือผู้ดูแลระบบ (ผ่อนคลายจากระดับรายบุคคลผู้ป่วยเป็นระดับรายบทบาทผู้ใช้เมื่อ 2026-09-13; ฟีเจอร์มอบ/เพิกถอนสิทธิ์รายผู้ป่วย PatientAccessGrant/OP-12–14 ถูกถอดออกถาวรเมื่อ 2026-12-10) | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-02]] | Backlog |
| NFR-03 | Performance: แสดงผลรวดเร็วเพียงพอต่อ workflow ตรวจผู้ป่วย                    | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-03]] | Backlog |
| NFR-04 | Reliability/Data Accuracy: เกณฑ์คลินิกต้องผ่านการรับรองจากบุคลากรทางการแพทย์ | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-04]] | Backlog |
| NFR-05 | Auditability: บันทึก log การเข้าถึงข้อมูลผู้ป่วย                             | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-05]] | Backlog |
| FR-11  | เข้าสู่ระบบด้วย Provider ID ของกระทรวงสาธารณสุข                              | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-11]]               | Backlog |
| FR-12  | เข้าสู่ระบบด้วย username/password ของ HOSXP (read-only)                      | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-12]]               | Backlog |
| FR-13  | เลือกวิธีเข้าสู่ระบบได้อย่างเท่าเทียมทุกครั้ง (Provider ID หรือ HOSXP)        | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-13]]               | Backlog |
| NFR-06 | Security: ช่องทางยืนยันตัวตนกับระบบภายนอกของกระทรวงสาธารณสุขต้องปลอดภัย       | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-06]] | Backlog |
| NFR-07 | Availability: login ด้วย HOSXP ยังใช้งานได้แม้ระบบ Provider ID ล่ม            | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-07]] | Backlog |
| FR-14  | แจ้งเตือนเมื่อไม่พบข้อมูลผู้ป่วยจาก HN พร้อมให้กรอก/ค้นหาใหม่ได้ทันที (ไม่ reload ทั้งหน้า) | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-14]]               | Backlog |
| FR-15  | แจ้งสถานะ "ข้อมูลไม่เพียงพอ" เมื่อผล lab ขาดค่าที่จำเป็นต่อบางเกณฑ์วิเคราะห์  | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-15]]               | Backlog |
| NFR-08 | Availability/Reliability: แจ้งเตือนเมื่อฐานข้อมูล HOSXP เชื่อมต่อไม่ได้/down  | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-08]] | Backlog |

## ระดับความสำคัญ: กลาง

| รหัส | หัวข้อ | เอกสารอ้างอิง | สถานะ |
|---|---|---|---|
| FR-10 | แสดงข้อมูลพื้นฐานของผู้ป่วยประกอบการแสดงผล | [[20260822-01-ncd-visit-history-complication-risk-hosxp#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-10]] | Backlog |
| FR-16 | เข้าสู่ระบบด้วย email/password (Firebase Authentication) — ช่องทางเสริมที่ 3 คู่กับ Provider ID/HOSXP | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-16]] | Backlog |
| FR-17 | หน้าสมัครสมาชิก (self-registration) สำหรับบัญชี email/password | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-17]] | Backlog |
| FR-18 | สถานะ pending-approval ของบัญชีที่สมัครใหม่ (ใช้งาน login ไม่ได้จนกว่าจะได้รับการอนุมัติ) | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-18]] | Backlog |
| FR-19 | ผู้ดูแลระบบ (admin) อนุมัติ/ปฏิเสธบัญชีที่สมัครผ่านช่องทาง email/password พร้อมกำหนดบทบาทผู้ใช้ (userRole) ของบัญชีที่อนุมัติ (แก้ไขเมื่อ 2026-09-12) | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-19]] | Backlog |
| NFR-09 | Security: นโยบายรหัสผ่านขั้นต่ำและป้องกัน brute-force สำหรับบัญชี email/password | [[20260911-01-email-password-self-registration-login#ความต้องการที่ไม่ใช่เชิงฟังก์ชัน (Non-Functional Requirements)\|NFR-09]] | Backlog |
| FR-20 | สิทธิ์การเข้าถึงระบบแบบ superuser ของผู้ดูแลระบบ (admin) — ดูข้อมูลผู้ป่วย/หน้าจัดการเกณฑ์ทางคลินิกเช่นเดียวกับแพทย์/พยาบาล (*ตัดข้อ "หน้าจัดการสิทธิ์เข้าถึงผู้ป่วย" ออกเมื่อ 2026-12-10*) (ยังคงเป็นบทบาทเดียวที่มีสิทธิ์อนุมัติ/ปฏิเสธบัญชีตาม FR-19) | [[20260911-01-email-password-self-registration-login#ความต้องการเชิงฟังก์ชัน (Functional Requirements)\|FR-20]] | Backlog |

## ระดับความสำคัญ: ต่ำ

_ยังไม่มีรายการ_
