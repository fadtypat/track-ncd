# Prototype 20260823-01-v1

Clickable HTML Prototype เวอร์ชันแรกของ [[../../../01-requirements/01-spec/20260822-01-ncd-visit-history-complication-risk-hosxp|ระบบแสดงประวัติการรักษาและวิเคราะห์ความเสี่ยงโรคแทรกซ้อนผู้ป่วย NCDs (เชื่อมต่อ HOSXP)]]
สร้างจาก [[../../feature-list|feature-list]], [[../../user-journey|user-journey]],
[[../../../01-requirements/backlog|backlog]] และ [[../../DESIGN|DESIGN.md]] ปัจจุบัน

เปิดดูที่ [index.html](index.html)

## Journey / ฟีเจอร์ ↔ ไฟล์

| ไฟล์                         | Journey                                     | ฟีเจอร์ ([[../../feature-list\|feature-list]]) | รหัส FR/NFR |
| ---------------------------- | ------------------------------------------- | ----------------------------------------------- | ----------- |
| `login.html`                 | Journey 3 — เข้าสู่ระบบ + Journey 4 (บางส่วน — เลือกช่องทาง/สถานะ login ของ email) | ฟีเจอร์ 7, ฟีเจอร์ 8 (บางส่วน) | FR-11, FR-12, FR-13, FR-16, FR-18, FR-19, NFR-06, NFR-07, NFR-08, NFR-09 |
| `register.html`              | Journey 4 — สมัครสมาชิก                     | ฟีเจอร์ 8                                       | FR-17, FR-18, NFR-09 |
| `admin-account-approval.html` | Journey 5 — ผู้ดูแลระบบอนุมัติ/ปฏิเสธบัญชี  | ฟีเจอร์ 8                                       | FR-19 |
| `patient-list.html`          | Journey 1 (จุดเริ่มต้น)                     | ฟีเจอร์ 1 (บางส่วน)                             | FR-01, FR-10, FR-14, NFR-08 |
| `patient-detail-risk.html`   | Journey 1 — branch พบความเสี่ยง (node L)    | ฟีเจอร์ 2, 3, 4, 5                              | FR-02–FR-09, FR-10, FR-15, FR-20 (ก), FR-21–FR-23, NFR-01, NFR-03, NFR-05, NFR-08 (สาธิต FR-20: TC-09-01) |
| `patient-detail-normal.html` | Journey 1 — branch ไม่พบความเสี่ยง (node M) | ฟีเจอร์ 2, 3, 4, 5                              | FR-02–FR-09, FR-10, FR-20 (ก), FR-21–FR-23, NFR-01, NFR-03, NFR-05, NFR-08 (สาธิต FR-20: TC-09-01) |
| `access-denied.html`         | ปฏิเสธระดับบทบาท/สถานะบัญชี (ไม่ผูก node ของ Journey 1 แล้ว) | ฟีเจอร์ 6                       | NFR-02 |
| `criteria-review.html`       | Journey 2                                   | ฟีเจอร์ 4                                       | FR-07, FR-20 (ข), NFR-04 (สาธิต FR-20: TC-09-02) |
| `index.html`                 | —                                           | —                                                | รวมลิงก์ทุกหน้า |

## สถานะฟีเจอร์ที่ยังไม่มีหน้าจอเฉพาะ

- **ฟีเจอร์ 6 (ควบคุมสิทธิ์เข้าถึง + audit log, NFR-05)**: NFR-05 (บันทึก log) แสดงเป็น inline
  notice ท้ายหน้า `patient-detail-risk.html`/`patient-detail-normal.html` เท่านั้น ไม่มีหน้าจอ
  แยกสำหรับดู log ย้อนหลัง เพราะไม่มี FR ใดใน feature-list ระบุให้ต้องมี UI สำหรับดู log
  ย้อนหลังโดยเฉพาะ — ถ้ามีความต้องการ UI ดู audit log ในอนาคต ให้เพิ่มเป็น FR ใหม่ผ่าน
  `/capture-requirement` ก่อน แล้วจึงกลับมาสร้างหน้าจอใน `build-prototype` รอบถัดไป

## กติกาการออกแบบที่ยึดตาม DESIGN.md

- สี/ตัวอักษร/ระยะห่าง/component ทั้งหมดอ้างอิง CSS custom properties ใน `style.css` ที่ map
  ตรงกับ token ใน [[../../DESIGN#2. Design Tokens|DESIGN.md §2]] ไม่มีการกำหนดสี/สไตล์ใหม่นอกเหนือ
  จากที่ประกาศไว้ใน `:root`
- สีความเสี่ยง (แดง/ส้ม/เหลือง/เขียว) ทุกจุดมีข้อความ/ตัวเลข/ลูกศรกำกับควบคู่เสมอ ไม่ใช้สีสื่อ
  ความหมายเพียงอย่างเดียว ตาม [[../../DESIGN#4.4 Accessibility|DESIGN.md §4.4]]
- UI สะกด "HosXP" (ไม่ใช่ "HOSXP" ตัวใหญ่ทั้งหมด) ตามกติกาใน [[../../DESIGN#4.3 ความสอดคล้อง (Consistency)|DESIGN.md §4.3]]
- ทุกหน้ามี proto-bar (แถบนำทางสีเข้มด้านบน) กำกับรหัส FR/NFR ที่หน้านั้นครอบคลุม — เป็นส่วนของ
  prototype tooling เท่านั้น ไม่ใช่ UI จริง
- ข้อมูลผู้ป่วยตัวอย่างทั้งหมด (สมชาย ใจดี, วิภาวดี รักษ์ดี) เป็นข้อมูลสมมติเพื่อสาธิตเท่านั้น

## การจำลอง conditional branch ด้วย JS (ไม่โหลดหน้าใหม่)

- `login.html`: จำลอง 3 ขั้นตอนในหน้าเดียว (เลือกวิธี → หน้าจำลอง Health ID ภายนอก → กำลังตรวจสอบสิทธิ์)
  พร้อมปุ่มจำลอง "ระบบ Health ID ล่ม", "ยกเลิก/ยืนยันตัวตนไม่สำเร็จ", และ "ไม่พบ Provider ID (error 400)"
  เพื่อครอบคลุมทุก branch ของ flowchart Journey 3 (node D, E, G, H) รวมถึงกรณีเฉพาะจากคู่มือ OAuth
  ของ Health ID/Provider ID ที่ Journey 3 เดิมยังไม่ได้แยกไว้ (ดูหัวข้อ "อัปเดต 2026-08-26" ด้านล่าง)
  โดยไม่ต้องสร้างหน้าจอแยกต่อ branch
- `criteria-review.html`: ปุ่ม "รับรอง" / "ไม่ผ่าน — ส่งกลับแก้ไข" / "ส่งกลับให้ทบทวนอีกครั้ง"
  จำลอง loop C → D → B ของ Journey 2 ในหน้าเดียว
- `patient-detail-risk.html` / `patient-detail-normal.html`: visit tabs สลับเนื้อหา 5 visit
  โดยไม่โหลดหน้าใหม่ (FR-06)

## หมายเหตุกระบวนการสร้างเวอร์ชันนี้

subagent `prototype-writer` เสนอแผน scope 7 หน้าจอ + style.css + prototype.md ตามที่ระบุไว้
ข้างต้นก่อน และผู้ใช้ยืนยันแผนนี้แล้วผ่าน `AskUserQuestion` ในเทรดหลัก อย่างไรก็ตาม subagent
ปฏิเสธที่จะเขียนไฟล์ต่อแม้ได้รับคำยืนยันแบบ relay จาก coordinator (แม้จะเป็น verbatim tool
output ก็ตาม) เนื่องจากไม่มีเครื่องมือ `AskUserQuestion` ในชุดเครื่องมือของตัวเองในการรันครั้งนี้
(ขัดกับ agent registry ที่ระบุว่ามี) จึงไม่มีช่องทางยืนยันกับผู้ใช้โดยตรงที่ตัวเองตรวจสอบได้ —
ผู้ใช้จึงอนุมัติให้ coordinator เขียนไฟล์ตามแผนที่ subagent เสนอไว้เองในเทรดหลักแทน (แผน scope,
รายชื่อไฟล์, และการ mapping FR/NFR ทั้งหมดยังคงเป็นไปตามที่ subagent วิเคราะห์และเสนอไว้ทุก
ประการ ไม่มีการเปลี่ยนแปลง)

## อัปเดต 2026-08-26 — แก้ `login.html` ตามคู่มือ OAuth ของ Health ID/Provider ID จริง

ผู้ใช้แนบไฟล์ "คู่มือการเชื่อมต่อระบบ Provider ID ด้วย OAuth ของ Health ID" (เอกสารทางการจาก
กระทรวงสาธารณสุข, 1 ก.ค. 2567) พบว่าหน้าจอเดิมของ `login.html` เข้าใจกลไกผิด — เคยออกแบบเป็นฟอร์ม
กรอก "Provider ID + รหัสผ่าน" ตรงในแอปนี้เอง แต่กลไกจริงตามคู่มือคือ **OAuth 2.0 authorization code
flow ผ่าน Health ID เป็นตัวกลาง**:

1. ผู้ใช้กดปุ่ม → แอปนี้ redirect ผู้ใช้ออกไปที่หน้าเว็บของ Health ID โดยตรง
   (`{HealthID-URL}/oauth/redirect?client_id=...&redirect_uri=...&response_type=code`) — **แอปนี้
   ไม่เคยเห็น/เก็บรหัสผ่านของผู้ใช้เลย** เพราะกรอกที่หน้าเว็บของกระทรวงฯ ไม่ใช่หน้าเว็บของเรา
2. Health ID redirect กลับมาพร้อม `code`, Backend แลก `code` เป็น `access_token` ผ่าน
   `POST {HealthID-URL}/api/v1/token`
3. นำ `access_token` นั้นไปตรวจสอบสิทธิ์ Provider ID ต่ออีกขั้นผ่าน
   `POST {Provider-URL}/api/v1/services/token` (ระบุ `token_by="Health ID"`) — ขั้นนี้แยกจากขั้นที่ 2
   โดยสิ้นเชิง: **ยืนยันตัวตนที่ Health ID สำเร็จได้ โดยที่การตรวจสอบ Provider ID ยังคืน HTTP 400
   "this user has not provider id" ได้** (กรณีบัญชีนั้นยังไม่ได้ลงทะเบียน Provider ID) — เป็นเงื่อนไข
   ที่ flowchart Journey 3 เดิมใน [[../../user-journey#Journey 3: ผู้ใช้เข้าสู่ระบบก่อนใช้งาน (Provider ID กระทรวงสาธารณสุข หรือ HOSXP)|user-journey.md]]
   ยังไม่ได้แยกไว้ (มีแค่ node G "ยืนยันตัวตนสำเร็จหรือไม่" แบบเดียว) — **ยังไม่ได้แก้ user-journey.md
   ในรอบนี้** เพราะผู้ใช้ขอเฉพาะ "เพิ่มหน้า login" ไม่ได้ขอแก้ spec/journey แจ้งผู้ใช้ให้ทราบแล้วว่า
   ถ้าต้องการให้ journey/spec สะท้อน branch นี้อย่างเป็นทางการ ต้องรัน `/capture-requirement` หรือ
   sync journey เพิ่มเติมภายหลัง
4. เมื่อผ่านทั้งสองขั้น จึงเรียก `GET {Provider-URL}/api/v1/services/profile` เพื่อดึงชื่อ/สังกัด/
   ตำแหน่งของแพทย์มาใช้ในระบบ

### สิ่งที่แก้ใน `login.html`
- เอาช่องกรอก "Provider ID" + "รหัสผ่าน" ออกจาก panel ของแอปนี้ทั้งหมด — เหลือคำอธิบาย + ปุ่มเดียว
  "เข้าสู่ระบบด้วย Provider ID →"
- เพิ่มขั้นตอนที่ 2 (`#step-healthid`): การ์ดจำลองหน้าเว็บภายนอกของ Health ID (สีต่างจากการ์ดปกติของ
  ระบบ NCDs โดยตั้งใจ เพื่อสื่อว่าผู้ใช้ออกจากแอปนี้ไปแล้ว) มีช่อง login ของตัวเอง + ปุ่ม "เข้าสู่ระบบ"/"ยกเลิก"
- เพิ่มขั้นตอนที่ 3 (`#step-checking`): ข้อความ "กำลังแลกรหัส... / กำลังตรวจสอบสิทธิ์ Provider ID..."
  จำลองขั้นตอน token exchange + Provider ID verification เบื้องหลัง ก่อนเข้าสู่ `patient-list.html`
- เพิ่มปุ่มจำลองใหม่ "ไม่พบ Provider ID (error 400)" แยกจาก "ยกเลิก/ยืนยันตัวตนไม่สำเร็จ" เดิม เพื่อ
  สื่อความแตกต่างของ 2 กรณีตามข้อ 3 ข้างต้น
- เพิ่มกล่อง "หมายเหตุทางเทคนิค" ท้ายหน้า (มี dashed border สื่อว่าไม่ใช่ UI จริง) อ้างอิง endpoint/
  parameter จริงจากคู่มือ ไว้ให้ทีมพัฒนาอ่านตอนสร้างระบบจริง

ตรวจสอบแล้วว่าทั้ง 3 flow (happy path เข้าสู่ระบบสำเร็จ, ยกเลิกที่ Health ID, ไม่พบ Provider ID)
ทำงานถูกต้องผ่าน local server จริง ก่อนสรุปงาน — ไม่ได้แก้ไฟล์อื่นในโฟลเดอร์นี้

## อัปเดต 2026-08-27 — แก้ bug และเติมช่องว่างที่ `/audit-pipeline` พบ

รัน `/audit-pipeline` เช็คทั้งสายงานอีกรอบ สาขา (ข) prototype (`prototype-auditor`) พบปัญหา
2 กลุ่ม จึงส่งต่อให้ `build-prototype` แก้ไขในโฟลเดอร์เวอร์ชันเดิม (`20260823-01-v1`) ตามที่
ผู้ใช้ยืนยัน:

### 1. แก้ bug ใน `login.html` — ปุ่มจำลอง "ระบบ Health ID ล่ม" (`no-provider`) พาไปผิด branch

โค้ดเดิมของ `simulate('no-provider')` เรียก `selectMethod('provider')` ซึ่งขัดกับคอมเมนต์ในโค้ด
เองและขัดกับเกณฑ์ยอมรับ FR-11 AC-3 / test case TC-07-03 (ต้องจำลองกรณี "ไม่พบ Provider ID"
ผ่านเส้นทางที่เลือกวิธี HosXP ไม่ใช่ Provider ID) แก้เป็น `selectMethod('hosxp')` ให้ตรงกับที่
เอกสารทดสอบระบุไว้

### 2. เติม FR-14 (HN ไม่พบผู้ป่วย) และ NFR-08 (เชื่อมต่อ HosXP ไม่ได้) ที่ยังไม่มีหน้าจอสาธิต

`feature-list.md`/`user-journey.md`/`acceptance-criteria.md`/`test-cases/` มีรหัส FR-14 และ
NFR-08 อยู่แล้ว แต่ยังไม่ถูกสะท้อนใน prototype เวอร์ชันนี้เลย:

- **`patient-list.html`** — เพิ่มการตรวจสอบ HN ที่กรอกกับผู้ป่วยที่มีอยู่จริงก่อนเปิดประวัติ
  (เดิม hardcode ไปหน้าเดียวเสมอ) พร้อม banner แจ้งเตือนเมื่อไม่พบ (FR-14) และปุ่มจำลอง
  "เชื่อมต่อ HosXP ไม่ได้" (NFR-08)
- **`login.html`** — เพิ่ม banner + ปุ่มจำลอง "เชื่อมต่อ HosXP ไม่ได้" (NFR-08) ในเส้นทางเลือก
  วิธี HosXP
- **`patient-detail-risk.html` / `patient-detail-normal.html`** — เพิ่มปุ่มจำลอง "เชื่อมต่อ
  HosXP ไม่ได้" (NFR-08) ที่การ์ด "จับ HN จาก HosXP" ซึ่งเมื่อกดแล้วจะซ่อนส่วนแนวโน้ม 5 visit
  และรายละเอียดแต่ละ visit ทั้งหมด แล้วแสดง banner error แทน (สื่อว่าไม่โหลด/แสดงข้อมูลเก่าค้าง
  ไว้เงียบๆ)
- **`patient-detail-risk.html`** — เพิ่ม FR-15 (กรณีข้อมูลไม่พอสำหรับประเมินความเสี่ยง):
  เปลี่ยนเกณฑ์ "แผลเบาหวานที่เท้า (Foot Ulcer)" จากเดิมที่แสดง 23% พร้อม progress bar สีเขียว
  (สื่อว่า "ประเมินแล้วว่าเสี่ยงต่ำ") เป็นสถานะ "ข้อมูลไม่เพียงพอสำหรับประเมิน" แบบไม่มีเปอร์เซ็นต์/
  ไม่มี fill bar (ไม่สื่อว่า "ไม่มีความเสี่ยง" เพราะยังไม่เคยตรวจ Monofilament test — ดู
  คำแนะนำเชิงระบบในหน้าเดียวกัน) ใช้ token สีที่มีอยู่แล้ว (`--text-muted`, `--border`,
  `--surface-alt`) ไม่ได้เพิ่มสีใหม่

อัปเดต `proto-covers` ในทั้ง 4 ไฟล์ที่แก้ และตาราง mapping ด้านบนให้ตรงกับรหัสที่ครอบคลุมจริง
พร้อมอัปเดต `index.html` ให้คำอธิบาย/รหัสตรงกัน ตรวจสอบ div ปิด-เปิดครบในทั้งสองไฟล์
`patient-detail-*.html` แล้ว (นับ `<div>`/`</div>` เท่ากันทั้งคู่)

## อัปเดต 2026-08-27 (รอบสอง) — Visual/token sync กับ `DESIGN.md` v3

ผู้ใช้ขอให้ลบ [[../../DESIGN|DESIGN.md]] ฉบับเดิม (v2) ทิ้งทั้งหมดแล้วเขียนใหม่ทั้งฉบับ (v3) โดยเปิด
ไฟล์อ้างอิง `NCDs Viewer.html` จริงในเบราว์เซอร์แล้วดึงค่าจาก `getComputedStyle()` ของ DOM ที่ render
จริงทีละองค์ประกอบ (สี, radius, padding, font-size/weight, letter-spacing, border, container width,
grid gap) แทนการเดาจากภาพเหมือนก่อนหน้า พบว่าค่าหลายจุดใน `style.css` เดิม (ซึ่งยังเป็นชุด token
v1 เก่ากว่า v2 ด้วยซ้ำ) คลาดเคลื่อนจาก DESIGN.md v3 อย่างมาก จึงรัน `build-prototype` sync กับ
เวอร์ชันเดิม (`20260823-01-v1`) เป็นรอบที่สองของวันนี้ — งานรอบนี้คือ **visual/token sync ล้วนๆ
ไม่แตะ JS logic/พฤติกรรมการจำลอง FR/NFR ใดๆ ที่มีอยู่แล้ว**

### กระบวนการ AskUserQuestion-fallback (ครั้งที่ 3 ของโปรเจกต์)

`prototype-writer` รายงานว่าไม่มีเครื่องมือ `AskUserQuestion` ในการรันนี้อีกครั้ง (เหมือนที่เคยเกิดขึ้น
กับ `login.html`/`patient-list.html` เมื่อ 2026-08-26 และรอบแรกของวันนี้) จึงเขียนแผน scope
โดยละเอียดเป็นรายงานข้อความแทน — coordinator relay แผนให้ผู้ใช้ผ่าน `AskUserQuestion` ของตัวเอง
ผู้ใช้เลือก **"ขอดู diff จริงก่อนเขียน"** (ไม่ใช่ยืนยันแผนตรงๆ ทันที) — เนื่องจาก subagent ไม่มี
เครื่องมือ Bash/git จึงไม่สามารถสร้าง diff จริงได้ coordinator จึงเขียนไฟล์เองตามแผนที่ subagent
เสนอไว้ทุกประการในเทรดหลัก (ตามข้อยกเว้นที่บันทึกไว้ใน `CLAUDE.md`) แล้วให้ผู้ใช้ตรวจสอบผ่าน
`git diff` จริงของ working tree ก่อนตัดสินใจต่อ (commit/ขอแก้เพิ่ม/ปฏิเสธ) แทนการอนุมัติแผนข้อความ
ล่วงหน้า — เป็นรูปแบบใหม่ของ fallback ที่ยังไม่เคยเกิดขึ้นมาก่อนในโปรเจกต์นี้ (ครั้งก่อนๆ ผู้ใช้ยืนยัน
แผนก่อนเขียนเสมอ ครั้งนี้ผู้ใช้ขอเห็นผลจริงในรูป diff ก่อนตัดสินใจแทน)

### สิ่งที่แก้ไข

**`style.css`** — เขียนใหม่ทั้งไฟล์ ประเด็นหลัก:
- Font stack สลับเป็น Inter ก่อน Noto Sans Thai (`--font-thai`)
- พื้นหลังหน้าเปลี่ยนจาก solid เป็น gradient 135° `#F8FAFC → #F0F9FF → #EEF2FF`
- `.container` max-width 1280px (จาก 1080px), padding 32px
- Token สีชุดใหม่ทั้งหมดตาม §2.1 — แยก risk badge (bg-100/text-800-900 + เส้นขอบ 1px + padding
  `4px 12px`) ออกจาก lab chip/mini-stat (bg-50/text-700) อย่างชัดเจน (ก่อนหน้านี้ทั้งสอง component
  ใช้ token ชุดเดียวกัน)
- Typography scale ใหม่ทั้งหมดตาม §2.2 (ตัวเลขใน stat tile/lab chip ไม่ตัวหนาอีกต่อไป — 400 ไม่ใช่
  700, ตรงตามที่ตรวจสอบจากไฟล์อ้างอิงจริง)
- Radius scale แยกตาม component: 6/8/12/16/24px + เพิ่ม `.hero-card` (radius 24px, padding 32px)
  แยกจากการ์ดมาตรฐาน (16px)
- เพิ่ม class ใหม่: `.hero-card`, `.stat-tile-grid`, `.patient-grid` (แยกจากกันเพื่อยุบ breakpoint
  คนละแบบ), `.badge-ckd`, `.badge-disease-secondary`, `.badge-neutral`,
  `.btn-secondary-tint-sky`, `.btn-secondary-tint-indigo`, `.subcard`
- ลบแถบพื้นหลังเข้มออกจาก `.footer-disclaimer` (ไฟล์อ้างอิงจริงมีแค่ข้อความสีเทา ไม่มีแถบพื้นหลัง) —
  คง `--surface-footer`/แถบเข้มไว้เฉพาะ `.proto-bar` (เครื่องมือ prototype เอง ไม่ใช่ UI จริง)
- เพิ่ม media query ครบทั้งหมวด 5 (breakpoint 1024px/640px): patient/stat-tile grid ยุบคอลัมน์,
  risk meter/callout คู่ยุบ 1 คอลัมน์บนมือถือ, visit tabs เลื่อนแนวนอน, visit-detail-grid ยุบ 1
  คอลัมน์, ตารางแนวโน้ม sticky คอลัมน์แรก, ปุ่ม action รองมี class เสริม `.bottom-bar-mobile`
  สำหรับ sticky bottom bar, Risk Assessment card ตกลงใต้ชื่อผู้ป่วยเต็มความกว้างบนมือถือ, hero
  card padding ลดตาม breakpoint, touch target ปุ่ม/input/tab ≥44px บนมือถือ, progress bar สูงขึ้น
  เป็น 12px บนมือถือ

**`patient-list.html`** — เปลี่ยน wrapper การ์ดบนสุดจาก `card` เป็น `hero-card`, แยก stat tile
grid ออกเป็น `stat-tile-grid` (จากเดิมใช้ `grid-3` ร่วมกับการ์ดผู้ป่วย), การ์ดผู้ป่วยใช้
`patient-grid` แทน, เปลี่ยนหัวข้อ "รายชื่อผู้ป่วยในระบบ" จาก `text-h1` (18px/700) เป็น
`section-eyebrow` (12px/600 ตัวพิมพ์ใหญ่) ให้ตรงกับที่ตรวจสอบจริงจากไฟล์อ้างอิง, badge "CKD stage
N" เปลี่ยนจาก `badge-disease` (sky) เป็น `badge-ckd` (purple), ปุ่ม "Sync to HosXP" ทั้ง 3 จุด
เปลี่ยนเป็น `btn-secondary-tint-sky`

**`patient-detail-risk.html`** — badge "+ ไขมันสูง (DLP)" เปลี่ยนเป็น `badge-disease-secondary`
(purple-100/800), "ประวัติครอบครัว: ..." เปลี่ยนจากข้อความเปล่าเป็น `badge-neutral` (slate pill),
ปุ่ม "Sync to HosXP" → `btn-secondary-tint-sky`, "เปิดผ่าน Lookup" → `btn-secondary-tint-indigo`

**`patient-detail-normal.html`** — badge "CKD stage 1" เปลี่ยนจาก `badge-disease` เป็น `badge-ckd`,
"ประวัติครอบครัว: ..." เปลี่ยนเป็น `badge-neutral`, ปุ่ม "Sync to HosXP"/"เปิดผ่าน Lookup" เปลี่ยน
class เช่นเดียวกับหน้า risk

**`login.html`, `access-denied.html`, `criteria-review.html`, `index.html`** — ไม่แก้ HTML ใดๆ
รับผลจาก `style.css` ที่แก้ทั้งระบบโดยอัตโนมัติผ่าน class เดิมที่มีอยู่แล้ว

### จุดที่ตัดสินใจโดยยึด token/หลักการที่มีอยู่แล้ว (ไม่ใช่การเดาสีใหม่)

- ระดับ "caution" ของ lab chip/trend table (เช่น BP/FBS ระดับกลาง) — DESIGN.md v3 §2.1.1 ระบุว่า
  ระดับกลาง (caution/warning) "สำรองไว้สำหรับ progress bar" เป็นหลัก แต่เนื้อหาการจำลอง FR-07 เดิม
  ใน v1 มี 3 ระดับสีอยู่แล้วในตารางแนวโน้ม/lab chip (ห้ามเปลี่ยนเนื้อหา) จึง map สี "caution" เข้ากับ
  `--risk-caution-bg`/`--risk-caution` (amber bg-100/900) ที่มีอยู่แล้วแทนการคิดสีใหม่
- ICD-10 code chip — DESIGN.md v3 ระบุว่า "ซ้อนในพื้นสีของแถว" แต่ `.dx-row` ใน v1 เป็นพื้นขาวเรียบ
  ไม่มีสีแถว จึงคงพื้นหลังขาวโปร่งแสง 70% ตามเดิม (ไม่ใช้สีแถวเพราะไม่มีสีแถวให้ใช้จริง)

### สิ่งที่**ไม่แตะ**

ไม่แก้ JS logic ใดๆ ในทุกไฟล์ (login OAuth flow, HN lookup, visit tab switching, criteria
approve/reject, HosXP-down simulation ทั้งหมดคงเดิมทุกจุด), ไม่แก้เนื้อหาข้อมูลผู้ป่วยจำลอง, ไม่แก้
`DESIGN.md`

## อัปเดต 2026-09-03 — เพิ่มหน้าจอ `access-management.html` ปิดช่องว่าง NFR-02 (provisioning) **[ถอดแล้ว 2026-12-10 — เก็บไว้เป็นประวัติ]**

> **ถอดแล้ว เมื่อ 2026-12-10**: หน้า `access-management.html` และ PatientAccessGrant/OP-12–OP-14 ถูกถอดถาวร
> (ดูหัวข้อ "อัปเดต 2026-12-10" ท้ายไฟล์) เนื้อหาด้านล่างคงไว้เป็นประวัติเท่านั้น ไม่สะท้อนสถานะปัจจุบัน

รัน `/audit-pipeline` ตรวจสอบทั้งสายงานเอกสาร (spec/backlog/feature-list/user-journey/test-plan/
เอกสารเชิงเทคนิค) พบว่าทุกชั้น up to date ต่อกันครบแล้ว **ยกเว้น prototype** — `prototype-auditor`
พบว่าเวอร์ชันนี้ยังไม่มีหน้าจอ/flow รองรับฝั่ง **provisioning** ของ [[../../feature-list#6. ควบคุมสิทธิ์เข้าถึงข้อมูลและบันทึกการตรวจสอบย้อนหลัง|ฟีเจอร์ 6]]
(NFR-02) ได้แก่ [[../../02-technical/api-spec#OP-12 มอบสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-12]]
(มอบสิทธิ์), [[../../02-technical/api-spec#OP-13 ปรับปรุงขอบเขตสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-13]]
(ปรับปรุงขอบเขต), [[../../02-technical/api-spec#OP-14 เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วย|OP-14]]
(เพิกถอน) ซึ่งถูกเพิ่มเข้า `api-spec.md`/`db-spec.md` ตั้งแต่ 2026-08-26 แต่ prototype ยังไม่เคย
ตามทัน (ตาราง mapping เดิมระบุว่า `access-denied.html` ครอบคลุม NFR-02 ทั้งหมด ทั้งที่หน้านั้นมีแค่
ฝั่ง enforcement/deny เท่านั้น)

### กระบวนการ AskUserQuestion-fallback (ซ้ำรูปแบบเดิมที่เคยเกิดขึ้นก่อนหน้านี้)

`prototype-writer` วิเคราะห์เอกสารต้นทางครบถ้วน (ยืนยันว่า gate เอกสารทุกชั้นผ่าน, `DESIGN.md`
มี token ครบ) และเสนอแผน scope ละเอียดเป็นรายงานข้อความ แต่รายงานว่าไม่มีเครื่องมือ
`AskUserQuestion` ในการรันนี้ (เหมือนที่เคยเกิดขึ้นหลายครั้งก่อนหน้านี้ในโปรเจกต์นี้) จึงปฏิเสธเขียนไฟล์
ต่อ — coordinator นำแผนไปถาม “ยืนยันแผน / ปรับขอบเขต / ยกเลิก” ผ่าน `AskUserQuestion` ของตัวเองใน
เทรดหลัก ผู้ใช้ยืนยันแผนตามที่เสนอ (Recommended) coordinator จึงเขียนไฟล์ตามแผนที่ subagent
เสนอไว้ทุกประการในเทรดหลักเอง (ตามข้อยกเว้นที่บันทึกไว้ใน `CLAUDE.md`)

### สิ่งที่แก้ไข

**ไฟล์ใหม่ `access-management.html`** — หน้าจอเดียวจำลอง PatientAccessGrant ในหน่วยความจำฝั่งหน้าจอ
(ไม่มี backend จริง เหมือน `criteria-review.html`) ครอบคลุม OP-12/13/14 แบบ end-to-end อ้างอิงรายละเอียด
ทุกกรณีจาก [[../../../03-testing/01-test-plan/test-cases/access-control-audit-log|test-cases/access-control-audit-log.md]]
แถว TC-06-06 ถึง TC-06-14 (ฝั่ง provisioning):
- ฟอร์มมอบสิทธิ์ (OP-12) ค่าเริ่มต้นตรงกับ TC-06-06 (`nurse.malee` / `HN-6500456` / "คลินิก NCD
  อายุรกรรม") — กดยืนยันครั้งแรกสำเร็จ, กดซ้ำทันทีแสดง error ปฏิเสธสิทธิ์ซ้ำซ้อนตาม TC-06-07,
  ปล่อยช่อง "ผู้ใช้ที่จะรับสิทธิ์" ว่างแล้วกดยืนยันแสดง validation error ตาม TC-06-08
- ตารางสิทธิ์ทั้งหมด seed 2 แถว: `GRANT-00001` (dr.somchai/HN-6500123, มีผลใช้งาน) และ
  `GRANT-00002` (nurse.malee/HN-6500789, **ถูกเพิกถอนไว้ล่วงหน้า**) — แถวหลังใช้สาธิตกรณีแก้ไข/
  เพิกถอนซ้ำบนสิทธิ์ที่ถูกเพิกถอนแล้วตาม TC-06-11/TC-06-14 ได้ทันทีโดยไม่ต้องเพิกถอนเองก่อน
- ปุ่ม "แก้ไขขอบเขต" ต่อแถว (OP-13) เปลี่ยนเป็นช่อง input + ปุ่มบันทึกแบบ inline ตาม TC-06-09
- ปุ่ม "เพิกถอน" ต่อแถว (OP-14) เมื่อเพิกถอนแถวที่มาจากฟอร์มด้านบนสำเร็จ (TC-06-06 → เพิกถอน) จะแสดง
  ลิงก์ไปหน้า `access-denied.html` เพื่อสาธิตว่ามีผลทันที ตาม TC-06-12
- มินิฟอร์มค้นหาด้วยรหัสสิทธิ์ที่ไม่มีอยู่จริง (`GRANT-99999` สำหรับ OP-13, `GRANT-88888` สำหรับ
  OP-14) แสดง error "ไม่พบสิทธิ์" ตาม TC-06-10/TC-06-13

**`style.css`** — เพิ่ม 2 class ผสมจาก token เดิมเท่านั้น (ไม่มีสีใหม่): `.status-pill.revoked`
(ใช้ `--risk-critical*` เหมือน `.badge-risk-critical`) และ `.status-banner.success` (ใช้
`--risk-safe*` เหมือน `.status-pill.approved`)

**`index.html`** — เพิ่มรายการลิงก์ `access-management.html` ในกลุ่ม Journey 1

**`patient-detail-risk.html`, `patient-detail-normal.html`** — เพิ่มลิงก์ไป `access-management.html`
หนึ่งบรรทัดในกล่อง "🔒 บันทึกการเข้าถึง (Audit Log)" เดิม ไม่แก้เนื้อหาอื่นในกล่อง

**`prototype.md`** — เพิ่มแถว `access-management.html` ในตาราง mapping ต้นไฟล์ (หัวข้อ "สถานะฟีเจอร์
ที่ยังไม่มีหน้าจอเฉพาะ" เดิมพูดถึง NFR-05 การดู audit log ย้อนหลังคนละเรื่องกับช่องว่างนี้ จึงไม่ต้อง
แก้ไข)

### สิ่งที่**ไม่แตะ**

ไม่แก้ `login.html`, `patient-list.html`, `criteria-review.html`, JS logic เดิมของทุกหน้า,
`DESIGN.md`, และเอกสารอื่นนอกเหนือจากโฟลเดอร์ prototype เวอร์ชันนี้

## อัปเดต 2026-09-12 — เพิ่มหน้าจอ Journey 4/Journey 5 (ฟีเจอร์ 8: Email/Password self-registration + admin approval)

รัน `/build-prototype` เพิ่มหน้าจอครอบคลุมฟีเจอร์ 8 ([[../../feature-list#8. เข้าสู่ระบบด้วย Email/Password (Self-Registration) และการอนุมัติบัญชีโดยผู้ดูแลระบบ|feature-list.md § 8]])
— FR-16–FR-19/NFR-09 จากเอกสาร spec
[[../../../01-requirements/01-spec/20260911-01-email-password-self-registration-login|20260911-01-email-password-self-registration-login]]
ซึ่งมีอยู่ใน backlog/feature-list/user-journey/api-spec/db-spec/nfr-review/test-cases ครบแล้ว
แต่ยังไม่เคยมีหน้าจอ prototype สาธิตเลย (ตรงกับที่ระบุไว้ใน
[[../../../03-testing/01-test-plan/test-cases/login-email-password-self-registration|test-cases/login-email-password-self-registration.md]]
บรรทัดหมายเหตุตอนต้นไฟล์)

### กระบวนการ AskUserQuestion-fallback (ซ้ำรูปแบบเดิมที่เคยเกิดขึ้นก่อนหน้านี้)

`prototype-writer` วิเคราะห์เอกสารต้นทางครบถ้วน (backlog/feature-list/user-journey/api-spec/db-spec/
test-cases สอดคล้องกันครบ, `DESIGN.md` มี token ครบพอสำหรับหน้าจอฟอร์ม/ตาราง/banner ที่ต้องใช้ — ไม่มี
ความจำเป็นต้องคิดสี/สไตล์ใหม่) และเสนอแผน scope 5 ไฟล์ (แก้ `login.html`/`index.html`/`prototype.md`,
สร้าง `register.html`/`admin-account-approval.html` ใหม่) เป็นรายงานข้อความ แต่รายงานว่าไม่มีเครื่องมือ
`AskUserQuestion` ในการรันนี้ (ข้อจำกัดที่ทราบอยู่แล้วของโปรเจกต์นี้ ดู `CLAUDE.md` หัวข้อ "ข้อจำกัดที่รู้อยู่แล้ว")
จึงไม่เขียนไฟล์ต่อ — coordinator นำแผนไปถาม "ยืนยันแผน / ปรับขอบเขต / ยกเลิก" ผ่าน `AskUserQuestion` ของ
ตัวเองในเทรดหลัก ผู้ใช้ยืนยันแผนตามที่เสนอทั้งหมด (ไม่มีการปรับ scope) coordinator (การรันนี้ ซึ่งเป็นการ
เรียกครั้งที่สองต่อจากรอบวิเคราะห์) จึงเขียนไฟล์ตามแผนที่วิเคราะห์ไว้ทุกประการ ตามข้อยกเว้นที่บันทึกไว้ใน
`CLAUDE.md`

### สิ่งที่แก้ไข

**`login.html`** (แก้ไข) — เพิ่มแท็บที่ 3 "Email/Password" คู่กับ Provider ID/HosXP เดิม (ไม่แก้ไข 2 แท็บเดิม):
- panel ใหม่ `#panel-email`: ช่อง email/password + ปุ่ม "เข้าสู่ระบบด้วย Email/Password" (`submitLogin('email')`
  ใช้ฟังก์ชัน redirect เดิมร่วมกับ HosXP/Provider ID สำหรับ happy path) + ลิงก์ "ยังไม่มีบัญชี? สมัครสมาชิก →"
  ไปยัง `register.html`
- banner ใหม่ 4 แบบ (ใช้ `.status-banner.warn`/`.error` เดิม ไม่มีสีใหม่): pending-approval (FR-18),
  ถูกปฏิเสธ (FR-19), ถูกล็อกจาก brute-force (NFR-09), email/password ไม่ถูกต้อง
- ปุ่มจำลองใหม่ 4 ปุ่มใน sim-controls เรียก `simulate('email-pending'|'email-rejected'|'email-locked'|'email-wrong')`
  แต่ละปุ่ม comment อ้างอิง node ของ Journey 4 flowchart ที่สาธิต (J, K, N, P ตามลำดับ)
- อัปเดต `proto-covers` เป็น `FR-11, FR-12, FR-13, FR-16, FR-18, FR-19, NFR-06, NFR-07, NFR-08, NFR-09`
  และหัวข้อหน้าเป็น "Journey 3 + Journey 4" พร้อมเพิ่มบรรทัดอธิบายว่าแท็บที่ 3 ไม่ได้อยู่ภายใต้ FR-13
  (ตรงตามที่ user-journey.md ระบุไว้ชัดเจนว่า FR-13 ยังคงครอบคลุมเฉพาะ Provider ID/HosXP)
- ไม่แก้ JS logic เดิมของ Provider ID/HosXP flow ใดๆ (`hideAllBanners`/`selectMethod`/`simulate` เพิ่ม
  case ใหม่แบบ append เท่านั้น)

**`register.html`** (สร้างใหม่) — ฟอร์มสมัครสมาชิก (FR-17):
- validation จริงที่ทำงานจากการกรอกฟอร์มโดยตรง (ไม่ต้องพึ่งปุ่มจำลอง): ฟิลด์ว่าง, email ซ้ำกับ seed list
  3 บัญชี (`dr.somchai@ncdclinic.local`, `admin@ncdclinic.local`, `nurse.malee@ncdclinic.local`),
  ยืนยัน password ไม่ตรงกัน, password ไม่ผ่านนโยบายตัวอย่าง (≥8 ตัวอักษร + มีตัวเลข — หมายเหตุกำกับชัดเจนว่า
  ค่าตัวเลขจริงของ NFR-09 ยังไม่กำหนดในระดับ requirement ตาม
  [[../../02-technical/api-spec#4. ประเด็นรอตัดสินใจ|api-spec.md § 4]])
- สมัครสำเร็จ → ซ่อนฟอร์ม แสดงการ์ด "สมัครสมาชิกสำเร็จ" พร้อม `.status-pill.pending` (สถานะ pending-approval,
  FR-18) และลิงก์ไป `admin-account-approval.html`/`login.html`
- ปุ่มจำลอง 4 ปุ่ม (เว้นว่าง, อีเมลซ้ำ, ยืนยันไม่ตรงกัน, password ไม่ผ่านนโยบาย) กรอกค่าตัวอย่างแล้วเรียก
  `submitRegister()` ซ้ำเพื่อความสะดวกในการสาธิต ไม่ได้ bypass validation จริง

**`admin-account-approval.html`** (สร้างใหม่) — หน้าจอผู้ดูแลระบบ (บทบาทใหม่ "admin") ครอบคลุม OP-17/OP-18
แบบ end-to-end อ้างอิงทุกกรณีจาก
[[../../../03-testing/01-test-plan/test-cases/login-email-password-self-registration|test-cases/login-email-password-self-registration.md]]
แถว TC-08-14 ถึง TC-08-21:
- ตารางบัญชี pending-approval seed 2 แถว (`USR-00101`/`USR-00102`) — ปุ่ม "อนุมัติ" กดครั้งเดียวสำเร็จทันที
  (TC-08-16), ปุ่ม "ปฏิเสธ" เปิดช่องกรอกเหตุผล inline แบบเดียวกับ pattern "แก้ไขขอบเขต" ของ
  `access-management.html` (ถอดแล้ว 2026-12-10) — ยืนยันโดยไม่กรอกเหตุผลจะถูกปฏิเสธพร้อม error และสถานะยังคง pending-approval
  (TC-08-18), กรอกเหตุผลแล้วยืนยันสำเร็จเปลี่ยนเป็นถูกปฏิเสธ (TC-08-17)
- ตารางที่สอง seed 2 บัญชีที่ถูกพิจารณาไปแล้วล่วงหน้า (`USR-00103` อนุมัติแล้ว, `USR-00104` ถูกปฏิเสธ)
  พร้อมปุ่ม "ลองอนุมัติซ้ำ"/"ลองปฏิเสธซ้ำ" ต่อแถว สาธิตกรณีพิจารณาซ้ำ (TC-08-19) โดยไม่ต้องพิจารณาบัญชีจริง
  ก่อนเอง
- ช่องค้นหาด้วยรหัสผู้ใช้ที่ไม่มีอยู่จริง (`USR-99999`) แสดง error "ไม่พบบัญชี" (TC-08-21)
- ปุ่มจำลอง "ไม่มีบัญชีใดรอการอนุมัติ" ล้างตารางหลักแล้วแสดงข้อความรายการว่างเปล่า (ไม่ใช่ error state
  ตามที่ api-spec.md § OP-17 ระบุไว้ชัดเจน, TC-08-15)
- เมื่ออนุมัติสำเร็จ มีลิงก์ไป `login.html` เพื่อสาธิตว่า login (OP-16) ได้ทันที; ไม่ได้ผูกกับ state จริง
  ข้ามหน้า (login.html ยังคงจำลองแยกอิสระผ่านปุ่มจำลองของตัวเอง เหมือน `access-management.html` (ถอดแล้ว) ↔
  `access-denied.html` เดิมที่ไม่ผูก state ข้ามหน้าเช่นกัน)

**`style.css`** — ไม่แก้ไข (reuse `.status-banner`, `.login-tab`/`.login-panel`, `.status-pill.pending/
.approved/.revoked`, `.callout`, `.card`, `.criteria-table`, `.lookup-row` ที่มีอยู่แล้วทั้งหมด ไม่มี
class ใหม่หรือสีใหม่ใดๆ)

**`index.html`** — เพิ่มกลุ่ม "Journey 4" (ลิงก์ `register.html`) และ "Journey 5" (ลิงก์
`admin-account-approval.html`) ต่อจากกลุ่ม Journey 3 เดิม, อัปเดตคำอธิบาย/รหัสของ `login.html` ให้ตรงกับ
proto-covers ใหม่

### สิ่งที่**ไม่แตะ**

ไม่แก้ 2 แท็บเดิม (Provider ID/HosXP) และ JS logic ของทั้งคู่ใน `login.html`, ไม่แก้
`patient-list.html`, `patient-detail-risk.html`, `patient-detail-normal.html`, `access-denied.html`,
`access-management.html` (ถอดแล้ว 2026-12-10), `criteria-review.html`, `style.css`, `DESIGN.md`, และเอกสารอื่นนอกเหนือจาก
โฟลเดอร์ prototype เวอร์ชันนี้ — ไม่เชื่อมต่อ backend จริงใดๆ (OP-15–OP-18 ยังไม่มี endpoint จริงใน
`backend/` ปัจจุบัน จึงจำลองด้วย JS state ในหน้าเท่านั้น เหมือน `criteria-review.html`/
`access-management.html` (ถอดแล้ว 2026-12-10) เดิมก่อนที่ OP-07–OP-10 จะถูกเชื่อมต่อจริง)

## อัปเดต 2026-09-13 — `admin-account-approval.html` ส่ง `userRole` ไปกับ OP-18 จริงตาม backend ที่เชื่อมต่อแล้ว

`admin-account-approval.html` เชื่อมกับ backend จริง (`POST /admin/accounts/:id/decision`) มาตั้งแต่
การอัปเดตก่อนหน้านี้ แต่ยังไม่เคยส่ง field บทบาทผู้ใช้ (`userRole`) ที่ repository ฝั่ง backend
(`backend/src/repositories/users.repository.ts`, attribute `userRole: "clinician" | "admin"`) รองรับ
อยู่แล้วเลย ผู้ใช้ยืนยันให้เพิ่มช่องเลือกบทบาทในหน้านี้ โดยใช้ชื่อ field **`userRole`** ตรงกับ
attribute เดิมของ backend ทุกประการ

### กระบวนการ AskUserQuestion-fallback (ซ้ำรูปแบบเดิมที่เคยเกิดขึ้นก่อนหน้านี้)

`prototype-writer` วิเคราะห์แผน scope ครบถ้วนแล้ว (จำกัดเฉพาะ `admin-account-approval.html` +
`prototype.md`, ใช้ token/class เดิมทั้งหมดไม่มีสีใหม่) แต่รายงานว่าไม่มีเครื่องมือ `AskUserQuestion`
ในการรันนี้อีกครั้ง (ข้อจำกัดที่ทราบอยู่แล้วของโปรเจกต์นี้ ดู `CLAUDE.md` หัวข้อ "ข้อจำกัดที่รู้อยู่แล้ว")
จึงไม่เขียนไฟล์ต่อในรอบแรก — coordinator นำแผนไปถามผู้ใช้ผ่าน `AskUserQuestion` ของตัวเองในเทรดหลัก
ผู้ใช้ยืนยันแผนทั้งหมดตามที่เสนอ (รวมถึงชื่อ field `userRole`) ไม่มีการปรับ scope ใดๆ coordinator
(การรันนี้ ซึ่งเป็นการเรียกครั้งที่สองต่อจากรอบวิเคราะห์) จึงเขียนไฟล์ตามแผนที่วิเคราะห์ไว้ทุกประการ
ตามข้อยกเว้นที่บันทึกไว้ใน `CLAUDE.md`

### สิ่งที่แก้ไขใน `admin-account-approval.html`

- ตารางบัญชี pending-approval: เพิ่ม `<select class="input">` "บทบาทผู้ใช้ที่จะอนุมัติเป็น" เหนือปุ่ม
  อนุมัติ/ปฏิเสธในทุกแถว (ตัวเลือก "แพทย์/พยาบาลคลินิก NCD (ค่าเริ่มต้น)" value `clinician` เลือกไว้
  ล่วงหน้า, "ผู้ดูแลระบบ" value `admin`) — ดึง markup นี้ออกมาเป็น helper function ร่วม
  `actionCellContent(id)` ใช้ทั้งตอน render ครั้งแรกและตอน `cancelReject()` คืนค่ากลับจากโหมดกรอก
  เหตุผลปฏิเสธ (ไม่ซ้ำโค้ด)
- ปุ่ม "อนุมัติ" ในแถวเรียกฟังก์ชันใหม่ `approveRow(id)` (อ่านค่า select ก่อนเรียก `decide()`) แทนการ
  เรียก `decide()` ตรงๆ แบบเดิม ปุ่ม "ปฏิเสธ" ไม่แตะ ไม่มี field นี้เลย
- `decide(userId, decision, rejectionReason, userRole)` เพิ่ม parameter ที่ 4 ส่งเป็น field
  `userRole` ใน request body เฉพาะกรณี `decision === 'approved'` เท่านั้น (ปฏิเสธไม่ส่ง field นี้)
  ข้อความ banner สำเร็จตอนอนุมัติแยก 2 แบบตามค่าที่เลือก (`admin` vs ค่าเริ่มต้น `clinician`)
- ช่อง "พิจารณาด้วยรหัสผู้ใช้โดยตรง": เพิ่ม select แบบเดียวกัน (`id="lookup-user-role"`) เหนือช่องกรอก
  รหัสผู้ใช้เดิม, `lookupDecide()` อ่านค่านี้ส่งต่อให้ `decide()`
- proto-bar: คง `ครอบคลุม: FR-19` เดิม เพิ่มประโยคอธิบายว่า OP-18 รับ parameter บทบาทผู้ใช้
  (`userRole`) แล้ว

### สิ่งที่**ไม่แตะ**

ไม่แก้ `style.css` (reuse `.input`, `.field-label`, `.lookup-row`, `.status-banner`,
`.status-pill.pending` เดิมทั้งหมด ไม่มี class/สีใหม่ใดๆ), ไม่แก้ไฟล์ HTML อื่นในโฟลเดอร์นี้,
ไม่แก้ `DESIGN.md`, ไม่แก้ JS logic ของ OP-17 (โหลดรายการ), การกรอกเหตุผลปฏิเสธ (OP-18 ฝั่งปฏิเสธ),
หรือปุ่มจำลองรายการว่างเปล่าใดๆ ที่มีอยู่แล้ว

## อัปเดต 2026-12-10 — ถอดหน้าจัดการสิทธิ์เข้าถึงผู้ป่วย (PatientAccessGrant/OP-12–OP-14) และเพิ่มการสาธิต FR-20

ผู้ใช้สั่งถอดฟีเจอร์จัดการสิทธิ์เข้าถึงผู้ป่วยรายบุคคลออกถาวร — FR-20 เหลือ (ก) admin ดูข้อมูลผู้ป่วยทุกคน
และ (ข) admin เข้าหน้าเกณฑ์ทางคลินิก (ดู [[../../feature-list|feature-list]] ฟีเจอร์ 6/9 และ
[[../../../03-testing/01-test-plan/test-cases/admin-superuser-access|test-cases/admin-superuser-access.md]])
ผู้ใช้ยืนยันให้แก้เวอร์ชันนี้ในที่เดิม (ไม่สร้างเวอร์ชันใหม่) และคงหน้า `access-denied.html` ไว้เป็นหน้าปฏิเสธ
ระดับบทบาท/สถานะบัญชี (NFR-02 AC-2)

### สิ่งที่แก้ไข

- **`access-management.html`** — ถอดแล้ว (ไม่มีลิงก์ใดชี้มาอีก; ดูหมายเหตุไฟล์ค้างด้านล่าง)
- **`index.html`** — ลบรายการลิงก์ access-management; อัปเดตคำอธิบาย `access-denied.html`; เพิ่ม FR-20 ในรหัสของ
  patient-detail-risk/normal (ก) และ criteria-review (ข)
- **`patient-detail-risk.html`, `patient-detail-normal.html`** — ลบลิงก์ "จัดการสิทธิ์เข้าถึงข้อมูลผู้ป่วยรายนี้" และ
  ข้อความมอบ/ปรับปรุง/เพิกถอนสิทธิ์; เพิ่ม callout "บทบาทที่เข้าถึงหน้านี้ได้ (FR-20)" แสดง badge แพทย์/พยาบาล/
  ผู้ดูแลระบบ (admin) ว่าเข้าถึงได้เทียบเท่า (TC-09-01); proto-covers เพิ่ม FR-20 (ก)
- **`criteria-review.html`** — เพิ่ม callout บทบาทเดียวกัน (TC-09-02) และ FR-20 (ข) ใน proto-covers
- **`access-denied.html`** — แก้หัวข้อ/ข้อความ/proto-bar เป็นการปฏิเสธระดับบทบาท/สถานะบัญชี ไม่อ้างสิทธิ์รายผู้ป่วย
  และไม่อ้าง Journey 1 branch C
- **`admin-account-approval.html`** — ตัดข้อความ "ไม่กระทบกลไก self-service ของการมอบสิทธิ์..." เปลี่ยนเป็นอ้าง FR-20
- **`patient-list.html`, `patient-detail.js`, `login.html`** — แก้ comment/proto-covers ที่อ้าง PatientAccessGrant /
  access-management.html; ไม่แก้ JS logic (403 -> access-denied.html คงเป็น fallback ระดับบทบาท/สถานะบัญชี)
- **`style.css`** — ไม่แก้ (ใช้ `.callout-info`, `.badge-neutral`, `.badge-disease` เดิม ไม่มีสี/class ใหม่)

### การสาธิต FR-20

การสาธิตเป็นแบบ static (callout + badge บทบาท) ไม่มีตัวสลับบทบาทจริง เพราะการเข้าถึงจริงตัดสินที่บทบาทและ
สถานะบัญชีใน backend — อ้าง TC-09-01 (ข้อมูลผู้ป่วย/ประวัติ visit/ผลวิเคราะห์ความเสี่ยง), TC-09-02 (หน้าเกณฑ์
ทางคลินิก) และ TC-09-04–06 (OP-17/OP-18 เฉพาะ admin ดูใน `admin-account-approval.html`); TC-09-03 ถอดแล้ว

### หมายเหตุ

ไม่มีเครื่องมือลบไฟล์ในการรันนี้ — ไฟล์ `access-management.html` ต้องถูกลบด้วยตนเอง (ยังคงอยู่ในโฟลเดอร์แต่ไม่มีหน้าใดลิงก์ไป)
ยังไม่ได้ตรวจด้วยเบราว์เซอร์จริง

## อัปเดต 2026-12-14 — แผง care gap รายผู้ป่วย (FR-21–FR-23, ฟีเจอร์ 10, Journey 1 ขั้นตอน 14–15)

แก้ในเวอร์ชันเดิมนี้ตามที่ผู้ใช้เลือก (ไม่สร้างเวอร์ชันใหม่) อ้างอิง [[20261214-01-care-gap-display-patient-detail]],
[[care-gap-patient-detail]] (detailed design), OP-22 ใน [[api-spec]], TC-10-* ใน [[care-gap-patient-detail]] (test cases)

- **`patient-detail-risk.html` / `patient-detail-normal.html`** — เพิ่มการ์ด "ช่องว่างการดูแล (Care gap)" ต่อจากการ์ดความเสี่ยงโรคแทรกซ้อน
  แสดงครบ 10 รายการ 4 สถานะ (ขาด/ปกติ/ไม่ทราบ/ไม่เข้าข่าย) พร้อมเหตุผลทุกรายการ และสรุปจำนวนขาด/ไม่ทราบ (ไม่ทราบไม่นับเป็นขาดหรือปกติ)
  - หน้า risk: ตัวอย่างที่แสดงป้ายเตือน "ใช้ uPCR แทน UACR ซึ่งยังไม่ผ่านการยืนยันจากแพทย์" (ชุดเกณฑ์ยังไม่มีบันทึกยืนยันค่าเทียบ)
  - หน้า normal: ตัวอย่างที่ป้ายเตือนหาย เพราะชุดเกณฑ์มีบันทึกยืนยันครบและตรงค่าเทียบ (แสดงข้อความผู้ยืนยัน/วันที่สมมติ)
  - ปุ่มจำลอง: กำลังโหลดใหม่, สลับตัวอย่างมี/ไม่มีป้ายเตือน, HosXP เชื่อมต่อไม่ได้ (NFR-08), ไม่มีชุดเกณฑ์ที่รับรอง (NFR-04), ไม่พบผู้ป่วย
  - แผงเรียกแยกหลังผลประเมินความเสี่ยงแสดงแล้ว (จำลองด้วยการหน่วงโหลด) สถานะ loading/error แยกจากแผงความเสี่ยง — แผงใดล้มอีกแผงยังแสดงตามปกติ
- **`care-gap-panel.js`** (ใหม่) — ตรรกะจำลองของแผง ข้อมูลทั้งหมดเป็นข้อมูลสมมติ ไม่เรียก backend (OP-22 ยังไม่ถูก implement) ไม่ใช้ข้อมูลผู้ป่วยจริง
- **`style.css`** — เพิ่มสไตล์แผง care gap ท้ายไฟล์ ใช้ token เดิมของ DESIGN.md ทั้งหมด (badge-risk-*, risk-caution/safe, spacing)
- ไม่มี badge/จำนวนรวมในรายชื่อผู้ป่วยหรือ dashboard (ตามขอบเขตของ FR-21) จึงไม่แก้ `patient-list.html`
- ข้อสังเกต: แผงนี้ไม่แสดงเฉพาะผู้ป่วยในประชากรเกณฑ์ — กรณีผู้ป่วยนอกประชากร (ทุกรายการ "ไม่เข้าข่าย") ยังไม่ได้ทำตัวอย่างแยก
- หมายเหตุกระบวนการ: `prototype-writer` ไม่มีเครื่องมือ AskUserQuestion จึงไม่เขียนไฟล์ coordinator ถามผู้ใช้โดยตรงและผู้ใช้ให้ coordinator เขียนเอง (ดู log 2026-12-14)
