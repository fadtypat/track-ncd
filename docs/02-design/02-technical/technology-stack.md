# การตัดสินใจ Technology Stack

เอกสารนี้บันทึกผลการตัดสินใจ technology stack ของระบบแสดงประวัติการรักษาและวิเคราะห์ความเสี่ยง
โรคแทรกซ้อนผู้ป่วย NCDs (เชื่อมต่อ HOSXP) ผ่านการสัมภาษณ์ผู้ใช้แบบเข้มข้นหลายรอบ (บริบททีม →
สภาพแวดล้อม/deployment → แพลตฟอร์ม/scale → สังเคราะห์และยืนยันแกนที่ไม่ชัดเจน) อ้างอิงหัวข้อ
"ประเด็นรอตัดสินใจ" จาก [[architecture]], [[api-spec]], [[db-spec]] เป็นหลัก

> **หมายเหตุกระบวนการ**: การสัมภาษณ์รอบนี้ดำเนินการโดย **coordinator (เทรดหลัก)** โดยตรง แทนที่จะเป็น
> subagent `tech-stack-advisor` ตามปกติ เนื่องจาก subagent รายงานว่าไม่มีเครื่องมือ `AskUserQuestion`
> จริงในการรันครั้งนี้ (ข้อจำกัดที่ทราบอยู่แล้วของโปรเจกต์นี้ — ดู `CLAUDE.md` หัวข้อ "ข้อจำกัดที่รู้อยู่
> แล้ว: บาง subagent อาจไม่มีเครื่องมือ AskUserQuestion จริงในการรัน") coordinator จึงดำเนินการสัมภาษณ์
> เองตามขั้นตอนเดียวกันทุกประการที่ agent `tech-stack-advisor` กำหนดไว้ (อ่านบริบทครบ 8 ไฟล์ก่อนเริ่ม,
> สัมภาษณ์ 3 รอบ, เสนอทางเลือก 3+ ทางสำหรับจุดที่ไม่ชัดเจน) บันทึกเหตุการณ์นี้ไว้ที่
> [[../../05-log/20260907-log|05-log/20260907-log.md]] ด้วย

## 1. ตารางสรุปการตัดสินใจ

| แกน | เทคโนโลยีที่เลือก | เหตุผลสั้น |
|---|---|---|
| ภาษา/framework ฝั่ง Backend | Node.js + TypeScript + Express.js | ทีมถนัด JS/TS อยู่แล้ว, solo dev ต้องการความเร็วพัฒนาสูงสุด, community/tooling ใหญ่ที่สุด |
| Framework ฝั่ง Client | React (เว็บอย่างเดียวแบบ responsive) | ทีมถนัดอยู่แล้ว, รองรับ Firestore SDK/real-time listener ได้ดีที่สุดในบรรดา framework ที่ทีมถนัด |
| Database engine (Application Data Store) | *(ปรับ 2026-12-14 รอบที่ 2)* MySQL `trackncd` บน localhost ทั้งหมดรวมข้อมูลผู้ใช้ — เลิกใช้ Cloud Firestore (เดิม: Cloud Firestore NoSQL managed) | ผู้ใช้ระบุความต้องการ NoSQL ไว้ล่วงหน้า + ยอมรับข้อแลกเปลี่ยนไม่ open-source เพื่อ deploy ง่ายที่สุดและมี HA ในตัว |
| วิธีเชื่อมต่อฐานข้อมูล HOSXP (read-only) | Driver `mysql2` สำหรับ MySQL/MariaDB | ผู้ใช้ทราบว่า HOSXP ใช้ engine นี้ตามมาตรฐานทั่วไปของซอฟต์แวร์ HOSXP (ข้อมูลทั่วไปของตัวซอฟต์แวร์ ไม่กระทบ PDPA) |
| Hosting/Infrastructure | *(ปรับ 2026-12-14)* รัน backend บนเครื่อง/เครือข่ายโรงพยาบาลพร้อม MySQL localhost — ไม่ใช้ Cloud Run (เดิม: Google Cloud Run + Cloud Firestore) | solo dev ไม่มีคนดูแล infra เฉพาะ ต้องการ deploy ง่ายที่สุด, ยืนยันแล้วว่า backend มีสิทธิ์ออกอินเทอร์เน็ตได้ตามปกติ |
| กลไก Session/Authentication | *(ปรับ 2026-12-14 รอบที่ 2)* ระบบออก JWT (HS256) เอง + refresh token ในตาราง MySQL + รหัสผ่านแบบ scrypt — เลิกใช้ Firebase Authentication (เดิม: Firebase Authentication) | เข้ากับ Firestore/Google Cloud ecosystem โดยตรง ไม่ต้องเขียน auth infrastructure เอง |
| รูปแบบการเรียก operation (API style) | REST + JSON | เข้ากันดีกับ Express.js, เรียนรู้ง่ายที่สุดสำหรับ solo dev, เพียงพอต่อความต้องการของระบบ |
| กลไก caching (NFR-03) | ไม่มี caching layer แยกต่างหาก — ดึงข้อมูลสดทุกครั้ง | nfr-review.md ยืนยันแล้วว่า NFR-03 รองรับแล้วโดยไม่ต้องมี caching, scale เป็นคลินิกเดียว/ผู้ใช้น้อย ไม่คุ้มความซับซ้อนที่เพิ่มขึ้น |
| Timeout/retry policy (NFR-08) | Timeout 5 วินาที, retry 2 ครั้ง ต่อการเรียก HOSXP | สมดุลระหว่างความเร็ว feedback ระหว่าง workflow ตรวจผู้ป่วยจริง กับการไม่ false-positive ว่า HOSXP down เร็วเกินไป |
| ช่องทางรับค่า HN (FR-01) | ผู้ใช้กรอก/ค้นหา HN เองในระบบนี้โดยตรง ไม่พึ่งกลไกส่งต่อจาก HOSXP | ไม่ต้องพึ่งพากลไก integration กับ HOSXP UI ที่ไม่แน่นอน/ไม่มีเอกสารรับรอง ลดความเสี่ยงด้าน integration ที่ควบคุมไม่ได้ |
| การแบ่ง component ฝั่ง Backend | Service เดียว (monolith) ไม่แยกหลายบริการ | solo developer + scale เป็นคลินิกเดียว/ผู้ใช้น้อย — การแยก microservices จะเพิ่มภาระ operation โดยไม่มีประโยชน์ที่ scale นี้ |

## 2. รายละเอียดเหตุผลต่อแกน (อ้างอิงบริบทสัมภาษณ์จริง)

### 2.1 บริบททีมที่ตัดสินใจอิงตลอดทั้งเอกสาร
ผู้ใช้ระบุระหว่างสัมภาษณ์รอบที่ 1 ว่า: พัฒนาคนเดียว (solo developer), ทีมถนัด JavaScript/TypeScript
(Node.js + React/Vue เป็นหลัก), เน้น open-source ทั้งหมดไม่มีงบค่า license/service เป็นค่าเริ่มต้น,
และมีเวลาพอสมควรจึงต้องการออกแบบให้ขยายได้ในระยะยาว (ไม่เร่งรีบจนต้องยอมเสียคุณภาพสถาปัตยกรรม)
บริบทนี้เป็นน้ำหนักหลักที่ทำให้ทุกแกนด้านล่างเอนไปทาง "deploy ง่ายที่สุด, เรียนรู้เร็วที่สุด,
ดูแลรักษาได้คนเดียว" มากกว่า "scale ได้สูงสุด" หรือ "ควบคุม infra ได้ละเอียดที่สุด"

### 2.2 Backend: Node.js + TypeScript + Express.js
ทีมถนัด JS/TS อยู่แล้วตามที่ระบุในรอบที่ 1 — เลือก Express.js แทน NestJS เพราะ solo dev ไม่มีเวลา/
ความจำเป็นต้องแบกรับ learning curve ของสถาปัตยกรรมแบบ opinionated ของ NestJS ในสถานการณ์ที่ทีมมีคน
เดียวและ scale เป็นคลินิกเดียว ส่วน Fastify แม้เร็วกว่าเชิง performance แต่ community/ตัวอย่างอ้างอิง
เล็กกว่า Express มาก ซึ่งสำคัญกว่าสำหรับ solo dev ที่ต้อง debug เองทั้งหมด

### 2.3 Client: React (เว็บอย่างเดียวแบบ responsive)
ยืนยันกับผู้ใช้แยกต่างหากในรอบสังเคราะห์ (ทีมระบุ "Node.js + React/Vue" ในรอบแรกซึ่งกำกวม) ว่าเลือก
React เพราะรองรับ Firestore SDK และ real-time listener (`onSnapshot`) ได้เป็นธรรมชาติที่สุดในบรรดา
framework ที่ทีมถนัดทั้งสอง ซึ่งมีผลโดยตรงต่อการแสดงผลข้อมูลผู้ป่วย/ผลวิเคราะห์ความเสี่ยงจาก Firestore
สอดคล้องกับ [[../DESIGN|DESIGN.md]] ที่ยืนยันแล้วว่าเป็น responsive web รองรับทั้งเดสก์ท็อป/แท็บเล็ต/
มือถือในตัวอยู่แล้ว (ไม่ต้องมี native/hybrid app แยกต่างหาก — ผู้ใช้ยืนยันแล้วในรอบสัมภาษณ์ที่ 3)

### 2.4 Database engine: Cloud Firestore

> **ปรับเมื่อ 2026-12-14 (รอบที่ 2 — ผู้ใช้ตัดสินใหม่ "ต้องการ" ให้ระบบทำงานในเครือข่ายโรงพยาบาลล้วน):** **เลิกใช้ Cloud Firestore และ Firebase Authentication ทั้งหมด** — ข้อมูลผู้ใช้ย้ายเข้าตาราง `users` ใน MySQL `trackncd` (พร้อม `refresh_tokens`, `oauth_states`, `app_settings` ที่เดิมเป็น Firestore `settings/app`) ดู `backend/sql/app-data-schema.sql` ข้อความด้านล่างที่ว่า Firestore ยังเก็บข้อมูลผู้ใช้จึงเป็นประวัติของรอบแรก; ข้อยกเว้นเดียวที่ยังออกอินเทอร์เน็ตคือการเข้าสู่ระบบด้วย Provider ID ที่ต้องเรียก Health ID ของกระทรวงสาธารณสุข (ผู้ใช้เลือกคงไว้) และ firebase-admin เหลือเป็น devDependency สำหรับสคริปต์ย้ายข้อมูลครั้งเดียว (`backend/scripts/legacy-firebase.ts`)

> **ปรับเมื่อ 2026-12-14 (ผู้ใช้ตัดสินใหม่):** ที่เก็บข้อมูลของระบบ (Application Data Store) **ย้ายไปที่ฐานข้อมูล MySQL `trackncd` บน localhost** — Cloud Firestore คงไว้เก็บ**เฉพาะข้อมูลผู้ใช้** (collection `users`) คู่กับ Firebase Authentication ส่วน audit log, session การล็อกอิน (`login_sessions`), ตัวนับล็อกอิน HOSXP ผิด (`hosxp_login_attempts`) และกลุ่มโรค NCDGroup (`ncd_groups`) อยู่ในตาราง MySQL (`backend/sql/app-data-schema.sql`; เกณฑ์ทางคลินิก `clinical_criteria` และชุดเกณฑ์ `ncd_*` อยู่ใน MySQL อยู่แล้ว) — เหตุผลของการเลือก Firestore ในหัวข้อนี้และตารางด้านบน (NoSQL, Cloud Run, real-time listener) จึงใช้กับข้อมูลผู้ใช้เท่านั้น ส่วน hosting แบบ Cloud Run + Cloud Firestore ที่ระบุไว้เดิมเป็นประวัติ: ระบบรันในเครื่อง/เครือข่ายโรงพยาบาลพร้อม MySQL localhost ตามที่ผู้ใช้เลือกแนวทางใช้งานในองค์กร — **ผู้ใช้ยืนยันเมื่อ 2026-12-14 ว่าไม่จำเป็นต้อง deploy บน Cloud Run/Firebase** (ใช้ Firebase เฉพาะบริการ Authentication กับ Firestore ของข้อมูลผู้ใช้ ซึ่งเป็นบริการภายนอกที่ backend เรียกผ่านอินเทอร์เน็ต)

ผู้ใช้ระบุความต้องการ NoSQL มาตั้งแต่ก่อนเริ่ม skill นี้ (เป็นที่มาของการเรียก workflow นี้) และยืนยัน
Firestore เจาะจงในรอบ hosting ของการสัมภาษณ์รอบที่ 2 **มีความขัดแย้งเชิงเนื้อหาที่ต้องชี้แจงกับผู้ใช้
ก่อนสรุปแกนนี้**: นโยบาย "เน้น open-source ทั้งหมด ไม่มีงบค่า license/service" จากรอบที่ 1 ขัดกับ
ธรรมชาติของ Firestore ที่เป็นบริการ managed ของ Google ไม่ใช่ open-source และมีค่าใช้จ่ายตามการใช้งาน
จริงหากเกิน free tier — ผู้ใช้ยืนยันแล้วผ่าน `AskUserQuestion` ตรงๆ ว่ายอมรับข้อแลกเปลี่ยนนี้เพื่อแลกกับ
"deploy ง่ายที่สุด" (ตรงกับที่ระบุไว้ในรอบ DevOps ว่าไม่มีคนดูแล infra เฉพาะ) และ High Availability ที่
Firestore มีในตัวโดยไม่ต้อง setup เพิ่ม (สอดคล้องกับที่ผู้ใช้ระบุว่าต้องผ่านมาตรฐานความปลอดภัย/HA
เฉพาะในรอบที่ 2) — ทางเลือก MongoDB (self-host) และ MongoDB Atlas free tier ถูกเสนอเป็นทางเลือก
open-source แต่ผู้ใช้เลือกยึด Firestore ตามเดิม

### 2.5 การเชื่อมต่อ HOSXP แบบ read-only: `mysql2` driver
เนื่องจากผู้ใช้ขอไม่เปิดเผยรายละเอียดเครือข่าย HOSXP จริงเพื่อป้องกันประเด็น PDPA (คำขอที่ coordinator
เคารพและไม่ได้ถามซ้ำ) จึงถามเฉพาะข้อมูลทั่วไปของตัวซอฟต์แวร์ HOSXP เอง (ไม่ใช่ข้อมูลระบุตัวตนหน่วยงาน)
— ผู้ใช้ยืนยันว่า HOSXP ใช้ MySQL/MariaDB ตามมาตรฐานทั่วไปของซอฟต์แวร์นี้ จึงเลือก driver `mysql2`
สำหรับ Node.js ซึ่งรองรับทั้ง MySQL และ MariaDB โดย HOSXP Access Orchestrator
([[architecture#Logical Components และขอบเขตความรับผิดชอบ|architecture.md § Logical Components]])
เป็น component เดียวที่ถือ connection นี้ และต้องเปิดเฉพาะสิทธิ์อ่าน (read-only user/credential ระดับ
database) ตาม NFR-01

### 2.6 Hosting/Infrastructure: Google Cloud Run + Cloud Firestore
ผู้ใช้ระบุชัดเจนในรอบที่ 2 ว่า "ต้องการ setup ที่ deploy ง่ายที่สุด เพราะไม่มีคนดูแล infra เฉพาะ" และ
ยืนยันว่า backend server มีสิทธิ์ออกอินเทอร์เน็ตได้ตามปกติ (จำเป็นสำหรับเรียก Firestore ผ่าน HTTPS)
Cloud Run เป็น serverless container ที่ deploy จาก source/image ได้ตรงโดยไม่ต้องดูแล VM/OS เอง เข้ากัน
ได้ดีกับ Firestore เพราะอยู่ใน ecosystem เดียวกัน (Google Cloud/Firebase) และ scale-to-zero ได้เมื่อไม่มี
การใช้งาน ซึ่งเหมาะกับ scale ระดับคลินิกเดียว/ผู้ใช้น้อยตามที่ระบุในรอบที่ 3 — ทางเลือก VM/VPS ธรรมดา
และ on-premise ถูกเสนอเป็นทางเลือกแต่ถูกปฏิเสธเพราะขัดกับความต้องการ "deploy ง่ายที่สุด" โดยตรง

### 2.7 Session/Authentication: Firebase Authentication

> **ปรับเมื่อ 2026-12-14 (รอบที่ 2):** เลิกใช้ Firebase Authentication — backend ออก access token เป็น JWT (HS256, อายุ 1 ชม., กุญแจจาก `JWT_SECRET` หรือไฟล์ `storage/jwt.key`) ตรวจลายเซ็น+หมดอายุทุก request แล้วอ่านสถานะ/บทบาทบัญชีจากตาราง `users` (ระงับบัญชีมีผลทันที); refresh token เป็นสตริงสุ่มเก็บเฉพาะ SHA-256 ในตาราง `refresh_tokens` ใช้ได้ครั้งเดียวแล้วหมุนใหม่ (อายุ 30 วัน); รหัสผ่านบัญชี email/password hash ด้วย scrypt + salt ต่อผู้ใช้ (ตัวเลขนโยบายรหัสผ่าน/ล็อกเดิม: ≥ 8 ตัวอักษร+ตัวเลข, ผิด 5 ครั้งล็อก 15 นาที); HOSXP login และ Provider ID login ยังตรวจกับ HOSXP/Health ID เหมือนเดิม แต่ออก token ชุดเดียวกันนี้แทน Firebase custom token **ข้อจำกัดที่ต้องรู้:** ไม่มีหน้ารีเซ็ตรหัสผ่านด้วยตนเอง (ผู้ดูแลตั้งให้ด้วย `npm run set-user-password`) และการเพิกถอน access token ก่อนหมดอายุทำได้ทางปิดบัญชีเท่านั้น **[ต้องยืนยัน: รูปแบบ/อายุ token และการเก็บ token ฝั่ง frontend ที่จะสร้างภายหลัง]**
เมื่อเลือก Firestore เป็น Application Data Store แล้ว Firebase Authentication เป็นตัวเลือกที่เข้ากันโดย
ตรงในระบบนิเวศเดียวกัน จัดการกลไก session/token ให้อัตโนมัติโดยไม่ต้องเขียน auth infrastructure เอง —
ยังคงต้องเขียน custom provider เพิ่มสำหรับการยืนยันตัวตนผ่าน Provider ID กระทรวงสาธารณสุขและ HOSXP
(สองเส้นทางตาม FR-11/FR-12/FR-13/NFR-06/NFR-07) เพราะ Firebase Authentication ไม่รองรับผู้ให้บริการ
เหล่านี้โดยตรงเป็น built-in provider

### 2.8 API style: REST + JSON
เลือกเพราะเข้ากันโดยธรรมชาติกับ Express.js ที่เลือกไว้แล้ว และเป็นรูปแบบที่ solo dev เรียนรู้/debug ได้
เร็วที่สุด ระบบนี้ไม่มีความต้องการเฉพาะที่ GraphQL (client กำหนด query เอง) หรือ gRPC (เหมาะ
service-to-service) จะได้เปรียบชัดเจนกว่า REST ในบริบทของระบบนี้

### 2.9 Caching: ไม่มี caching layer แยก
[[nfr-review|nfr-review.md]] ยืนยันแล้วว่า NFR-03 (แสดงผลรวดเร็วเพียงพอ) ได้รับการรองรับแล้วในระดับ
design ผ่านการจำกัดปริมาณข้อมูลที่ดึง (เฉพาะ 5 visit ล่าสุดที่มีผล lab) โดยไม่จำเป็นต้องมี caching layer
เพิ่ม — ผู้ใช้ยืนยันเลือกดึงข้อมูลสดทุกครั้งจาก HOSXP/Firestore แทนการเพิ่มความซับซ้อนของ Redis/
in-memory cache ที่ scale ระดับคลินิกเดียว/ผู้ใช้น้อยไม่คุ้มค่า

### 2.10 Timeout/retry policy (NFR-08): 5 วินาที, retry 2 ครั้ง
ผู้ใช้เลือกค่านี้จากตัวเลือกที่เสนอ (5s/retry 2 เทียบกับ 10s/retry 3) โดยเหตุผลคือสมดุลระหว่างความเร็ว
feedback ต่อผู้ใช้งานจริง (แพทย์/พยาบาลระหว่างตรวจผู้ป่วย ต้องการรู้เร็วว่า HOSXP ใช้งานได้หรือไม่) กับ
การไม่ false-positive ว่า "down" เร็วเกินไปในกรณีเครือข่ายช้าชั่วคราว ใช้กับทุกจุดที่เชื่อมต่อ HOSXP ตามที่
[[architecture#NFR Mapping|architecture.md § NFR Mapping]] ระบุไว้ (ทั้งจุดดึงข้อมูลผู้ป่วย/ประวัติ/ผล lab
และจุดตรวจสอบ credential login ด้วย HOSXP)

### 2.11 ช่องทางรับค่า HN (FR-01): ผู้ใช้กรอก/ค้นหาเอง
ผู้ใช้ยืนยันว่าระบบนี้จะให้ผู้ใช้ (แพทย์/พยาบาล) กรอกหรือค้นหา HN ของผู้ป่วยเองโดยตรงในระบบนี้ ไม่พึ่งพา
กลไกที่ HOSXP ส่งค่า HN มาให้อัตโนมัติ (เช่น เปิดหน้าต่างใหม่พร้อม parameter) — การตัดสินใจนี้ตัดความเสี่ยง
เรื่อง integration กับ HOSXP UI ที่ไม่มีเอกสาร/ไม่แน่นอนออกไปทั้งหมด โดยแลกกับขั้นตอนที่ผู้ใช้ต้องกรอก HN
เอง 1 ขั้นตอนเพิ่ม **หมายเหตุสำคัญ**: การตัดสินใจนี้กระทบ [[architecture#Data Flow Diagrams|architecture.md
§ Data Flow Diagrams (Journey 1)]] โดยตรง (เดิมเขียนไว้เป็น logical ว่า "รับค่า HN จาก HOSXP" แบบไม่ระบุ
กลไก) ต้องปรับปรุงให้สะท้อนว่าเป็นการกรอก/ค้นหาเองแทน — แนะนำให้รัน `/sync-technical-spec` ต่อ (ดู
หัวข้อ 4)

### 2.12 การแบ่ง component ฝั่ง Backend: Service เดียว (monolith)
ไม่ได้ถามแยกเป็นคำถามเดี่ยวเพราะบริบทจากรอบสัมภาษณ์อื่นชัดเจนเพียงพอแล้ว (solo developer จากรอบที่ 1,
scale เป็นคลินิกเดียว/ผู้ใช้น้อยจากรอบที่ 3, ต้องการ deploy ง่ายที่สุดจากรอบที่ 2) — การแยกเป็นหลาย
microservices จะเพิ่มภาระ operational (ต้อง deploy/monitor หลายจุด, จัดการ network ระหว่าง service เอง)
โดยไม่มีประโยชน์ด้าน scale ที่ระบบนี้ต้องการจริง จึงเลือก Express.js service เดียวบน Cloud Run

## 3. ตาราง "ประเด็นรอตัดสินใจ" ที่ตอบครบแล้ว

| รายการเดิม | ที่มา | คำตอบที่ได้ |
|---|---|---|
| ช่องทางที่ Client รับค่า HN จาก HOSXP จริง | [[architecture#ประเด็นรอตัดสินใจ\|architecture.md § ประเด็นรอตัดสินใจ]] | ผู้ใช้กรอก/ค้นหา HN เองในระบบนี้โดยตรง (ดู § 2.11) |
| แพลตฟอร์มของ Client และ framework ที่ใช้พัฒนา | [[architecture#ประเด็นรอตัดสินใจ\|architecture.md § ประเด็นรอตัดสินใจ]] | เว็บอย่างเดียวแบบ responsive, React (ดู § 2.3) |
| Framework/ภาษาโปรแกรมของ Backend Service และวิธีแบ่ง component | [[architecture#ประเด็นรอตัดสินใจ\|architecture.md § ประเด็นรอตัดสินใจ]] | Node.js + TypeScript + Express.js, service เดียว (ดู § 2.2, § 2.12) |
| Database engine ของ Application Data Store และวิธีเชื่อมต่อ HOSXP | [[architecture#ประเด็นรอตัดสินใจ\|architecture.md § ประเด็นรอตัดสินใจ]] | Cloud Firestore + driver `mysql2` (ดู § 2.4, § 2.5) |
| กลไก caching/optimize สำหรับ NFR-03 | [[architecture#ประเด็นรอตัดสินใจ\|architecture.md § ประเด็นรอตัดสินใจ]] | ไม่มี caching layer แยก (ดู § 2.9) |
| ค่า timeout/retry policy สำหรับ NFR-08 | [[architecture#ประเด็นรอตัดสินใจ\|architecture.md § ประเด็นรอตัดสินใจ]] | 5 วินาที timeout, retry 2 ครั้ง (ดู § 2.10) |
| กลไก session/token ของ Authentication & Authorization | [[architecture#ประเด็นรอตัดสินใจ\|architecture.md § ประเด็นรอตัดสินใจ]] | Firebase Authentication (ดู § 2.7) |
| Hosting/infrastructure/deployment | [[architecture#ประเด็นรอตัดสินใจ\|architecture.md § ประเด็นรอตัดสินใจ]] | Google Cloud Run + Cloud Firestore (ดู § 2.6) |
| รูปแบบการเรียก operation จริง (REST/GraphQL/gRPC ฯลฯ) | [[api-spec#4. ประเด็นรอตัดสินใจ\|api-spec.md § 4]] | REST + JSON (ดู § 2.8) |
| กลไก session/token ที่ใช้แทน LoginSession จริง | [[db-spec#7. ประเด็นรอตัดสินใจ\|db-spec.md § 7]] | Firebase Authentication (ดู § 2.7) |
| Database engine / รูปแบบการจัดเก็บของ Application Data Store | [[db-spec#7. ประเด็นรอตัดสินใจ\|db-spec.md § 7]] | Cloud Firestore (ดู § 2.4) |

รายการต่อไปนี้จาก [[db-spec#7. ประเด็นรอตัดสินใจ|db-spec.md § 7]] **ไม่ใช่ประเด็นที่ขึ้นกับ technology
stack** (เป็นการตัดสินใจเชิงข้อมูล/requirement ที่ต้องผ่าน `detailed-design`/`requirement-writer`
แทน) จึงไม่อยู่ในขอบเขตของเอกสารนี้: รูปแบบที่แน่นอนของ "ขอบเขตสิทธิ์" ใน PatientAccessGrant, ว่า
RiskAssessmentResult จำเป็นต้อง persist ถาวรหรือไม่, RBAC ระดับที่ละเอียดกว่า role เดียว (ข้อสุดท้าย
นี้ถูกยืนยันแล้วแยกต่างหากเมื่อ 2026-08-28 ว่าใช้ self-service ตามที่บันทึกไว้ใน db-spec.md)

## 4. งานต่อเนื่องที่แนะนำ

เอกสารนี้เพิ่งถูกสร้างขึ้นครั้งแรกในรอบนี้ (ก่อนหน้านี้ยังไม่มีไฟล์) — แนะนำให้รัน `/sync-technical-spec`
ต่อ เพื่อให้ [[architecture]], [[api-spec]], [[db-spec]], และไฟล์ใน
[[../02-technical/detailed-design/|detailed-design/]] อ้างอิงชื่อ stack จริงแทนคำอธิบายเชิง logical
ล้วนๆ ที่ใช้อยู่ในปัจจุบัน โดยเฉพาะจุดที่กระทบโดยตรงจากการตัดสินใจรอบนี้:

- **[[architecture#Data Flow Diagrams|architecture.md § Data Flow Diagrams (Journey 1)]]**: ต้องปรับ
  ให้สะท้อนว่า HN มาจากผู้ใช้กรอก/ค้นหาเองในระบบ ไม่ใช่รับมาจาก HOSXP โดยอัตโนมัติ (ดู § 2.11 ข้างต้น
  — ผลกระทบสำคัญที่สุดของรอบนี้ต่อเอกสารชั้นบน)
- ทุกจุดที่ระบุ "ประเด็นรอตัดสินใจ" ในตาราง § 3 ข้างต้น ควรถูกแทนที่ด้วยชื่อ technology จริงเมื่อรัน
  sync รอบถัดไป

**หมายเหตุ**: skill นี้ตั้งใจไม่รัน `/sync-technical-spec` อัตโนมัติ เป็นการตัดสินใจของผู้ใช้เองว่าจะให้
รันต่อทันทีหรือไม่

## เอกสารอ้างอิง

- [[architecture]], [[architecture#ประเด็นรอตัดสินใจ|architecture.md § ประเด็นรอตัดสินใจ]] — checklist
  หลักที่เอกสารนี้ต้องตอบให้ครบ
- [[api-spec#4. ประเด็นรอตัดสินใจ|api-spec.md § 4]], [[db-spec#7. ประเด็นรอตัดสินใจ|db-spec.md § 7]] —
  รายการเพิ่มเติมที่ขึ้นกับ tech stack
- [[nfr-review]] — ยืนยันว่า NFR ทั้ง 8 ข้อรองรับแล้วในระดับ design ก่อนตัดสินใจ stack (ไม่มีช่องว่างที่
  ต้องออกแบบเพิ่มก่อน)
- [[../DESIGN|DESIGN.md]] — ยืนยันขอบเขต responsive web (ไม่มี native/hybrid app แยก)
- [[../../01-requirements/backlog|backlog.md]] — ที่มาของระดับความสำคัญ FR/NFR ที่ใช้ประกอบการตัดสินใจ
- [[../../05-log/20260907-log|05-log/20260907-log.md]] — บันทึกรายละเอียดการสัมภาษณ์ฉบับเต็มของวันนี้
