# CLAUDE.md

ไฟล์นี้ให้คำแนะนำแก่ Claude Code (claude.ai/code) เมื่อทำงานกับโค้ดในโปรเจกต์นี้

## สถานะของโปรเจกต์

โปรเจกต์นี้เริ่มมีซอร์สโค้ดจริงแล้ว (ตั้งแต่ 2026-09-08) — งานด้าน requirements/design ยังคงอยู่ภายใต้
โฟลเดอร์ `docs/` ตามเดิมทั้งหมด ส่วนซอร์สโค้ดจริงอยู่ที่ `backend/` (Node.js + TypeScript + Express +
MySQL `trackncd` บน localhost เก็บทุกอย่างรวมบัญชีผู้ใช้ — ระบบออก JWT/refresh token และ hash รหัสผ่าน (scrypt) เอง ไม่ใช้ Firebase/Firestore แล้ว
— ปรับ 2026-12-14 ดู `docs/02-design/02-technical/technology-stack.md` § 2.4/§ 2.7; โฟลเดอร์ `firebase/` เหลือเป็นประวัติ ไม่ได้ใช้งานแล้ว)
— `frontend/` (React 19 + Vite + TypeScript + react-router, ไม่มี test framework) มีแล้ว: login (email/Provider ID/HOSXP), สมัคร/อนุมัติบัญชี, dashboard, หน้ารายละเอียดผู้ป่วย (ผลประเมิน ncd_*, care gap, ข้อความสรุป), หน้าเกณฑ์ทางคลินิก/ตั้งค่า — รัน `npm run dev` (พอร์ต 5173) / `npm run build` / `npm run lint` ใน `frontend/` (lint มี warning เดิมค้างอยู่)

ความคืบหน้าของแต่ละขั้นตอนเอกสาร (requirements/design/testing) ไม่เท่ากัน — บางไฟล์มีเนื้อหาแล้ว
บางไฟล์/โฟลเดอร์ยังว่างรอเนื้อหาอยู่ ให้ตรวจสถานะจริงของแต่ละไฟล์ก่อนอ้างอิงหรือแก้ไข อย่าเชื่อคำอธิบาย
สถานะที่เขียนไว้ในเอกสารฉบับเก่า **อย่าสมมติ** ว่ามี framework หรือขั้นตอนอื่นนอกเหนือจากที่ระบุไว้ที่นี่
จนกว่าจะปรากฏจริงในโปรเจกต์ (`docs/02-design/02-technical/technology-stack.md` คือจุดตัดสินใจ tech
stack เต็มรูปแบบ)

### คำสั่ง Build/Lint/Test/Dev ของ `backend/`

รันจากภายในโฟลเดอร์ `backend/` (ต้องมี `.env` ที่ตั้งค่าตาม `.env.example` ก่อน — ดู service account
key ที่ `.env.example` อธิบายไว้):

```bash
npm install          # ติดตั้ง dependencies
npm run dev           # รัน dev server (ts-node-dev) ที่ http://localhost:8080 — ลอง GET /health
npm run build         # compile TypeScript -> dist/
npm start             # รันจาก dist/ ที่ build แล้ว
npm run setup:app-data   # สร้างตารางข้อมูลของระบบใน MySQL trackncd (users, audit log, session, token, กลุ่มโรค ฯลฯ) — รันก่อน seed
npm run migrate:app-data-from-firestore -- --apply  # (ครั้งเดียว) คัดลอก users/audit log/session/กลุ่มโรค/ตั้งค่าจาก Firestore ไป MySQL (ไม่ย้ายรหัสผ่าน) — ไม่ใส่ --apply = dry run
npm run set-user-password -- <email> <รหัสผ่านใหม่>  # ตั้ง/รีเซ็ตรหัสผ่านบัญชี email/password (ไม่มีหน้ารีเซ็ตด้วยตนเอง)
npm run seed:ncd-groups  # seed ข้อมูล NCDGroup 6 กลุ่มเข้า MySQL trackncd
```

automated test (Vitest + supertest, mock MySQL ทั้งหมด จึงรันได้โดยไม่ต้องมี `.env`) อยู่ที่
`backend/tests/` — รันด้วย `npm test` (ปัจจุบันครอบคลุม audit log NFR-05, การรับรองชุดเกณฑ์ ncd_* NFR-04 และ repository ข้อมูลของระบบใน MySQL)
ยังไม่มีคำสั่ง lint (ยังไม่ได้ตั้งค่า ESLint)

## ภาพรวมระบบที่กำลังวางแผน

เอกสารข้อกำหนด (ไฟล์ Markdown ใน `docs/01-requirements/01-spec/` — อาจมีมากกว่า 1 ไฟล์ตามความต้องการที่ทยอยเพิ่มเข้ามา ให้ดูรายการไฟล์จริงในโฟลเดอร์นี้แทนการอ้างชื่อไฟล์เจาะจง) คือแหล่งอ้างอิงเดียวที่บอกว่าระบบที่กำลังวางแผนคือระบบอะไร มีขอบเขตแค่ไหน และมีบทบาทผู้ใช้แบบใด **ห้ามสมมติโดเมนหรือฟีเจอร์ของระบบจากความจำหรือจากตัวอย่างโปรเจกต์อื่น** ให้เปิดอ่านไฟล์ spec จริงก่อนตอบคำถามเกี่ยวกับภาพรวมระบบเสมอ (โดเมนของระบบกำหนดโดยผู้ใช้และเปลี่ยนได้ในแต่ละช่วงของโปรเจกต์ ส่วนนี้ของ CLAUDE.md จึงตั้งใจไม่ระบุเจาะจงไว้ เพื่อไม่ให้ล้าสมัยเมื่อโดเมนเปลี่ยน)

กติกาที่คงที่ไม่ว่าโดเมนของระบบจะเป็นอะไร (มาจากรูปแบบของเอกสารทั้งวอลต์ ไม่ใช่จากตัวระบบที่วางแผนอยู่):
- ทุกความต้องการเชิงฟังก์ชัน/ไม่ใช่เชิงฟังก์ชันมีรหัสกำกับ (`FR-xx` / `NFR-xx`) และระดับความสำคัญ (สูง/กลาง/ต่ำ โดย "สูง" คือสิ่งที่ต้องมีใน MVP) — ดูสรุปล่าสุดที่ `docs/01-requirements/backlog.md`
- เอกสารทุกชั้นอ้างอิงกันด้วย `[[wikilink]]` แบบ Obsidian และควรอ้างอิงกลับไปยัง spec ต้นทางเสมอ
- ให้ตรวจสถานะจริงของ spec ก่อนอ้างอิงหรือแก้ไข อย่าเชื่อคำอธิบายภาพรวมระบบที่เคยเขียนไว้ในเอกสารฉบับเก่า (รวมถึงหัวข้อนี้เอง หากมีใครเติมรายละเอียดเจาะจงไว้ในอนาคตแล้วโดเมนถูกเปลี่ยนภายหลัง)

## โครงสร้างพื้นที่เอกสาร (`docs/`)

โปรเจกต์นี้ใช้รูปแบบโฟลเดอร์แบ่งตามขั้นตอน SDLC โดยมีลำดับเลขนำหน้า เมื่อสร้างเอกสารใหม่ ให้ใส่ในโฟลเดอร์ขั้นตอนที่ตรงกัน อย่าสร้างตำแหน่งใหม่เอง:

```
docs/
  00-archived/                    เอกสารที่เลิกใช้/ถูกแทนที่แล้ว
  01-requirements/
    01-spec/                      เอกสารความต้องการทุกฉบับ (1 ไฟล์ต่อ 1 requirement/หัวข้อ ตั้งชื่อแบบ `YYYYMMDD-NN-<slug>.md`) — ดูรายการไฟล์จริงในโฟลเดอร์นี้เสมอ อาจมีมากกว่า 1 ไฟล์
    02-plan/
      release-plan.md              แผนแบ่ง phase/release ก่อนเริ่ม dev จริง (จัดกลุ่ม FR/NFR ตามลำดับที่ควรทำก่อน-หลัง พร้อมเหตุผล)
    03-task/
      {phase-slug}-tasks.md         การแตกงานย่อยระดับ implementation ต่อ phase (อ้างอิง release-plan.md) เขียนแบบไม่ผูก tech stack จนกว่าจะมีการตัดสินใจจริง
    backlog.md                    Backlog รวม FR/NFR ทั้งหมดจากทุกไฟล์ใน 01-spec/ (ตรวจสถานะ/เนื้อหาจริงในไฟล์ก่อนอ้างอิง)
  02-design/
    01-prototypes/<date>-<n>-<version>/   โฟลเดอร์ Prototype แบบมีวันที่และเวอร์ชัน (HTML mockup, prototype.md)
    02-technical/
      architecture.md              สถาปัตยกรรมระดับ logical/conceptual (component, data flow) — ไม่ผูก tech stack จนกว่า technology-stack.md จะถูกตัดสินใจ
      api-spec.md                  สัญญา API เชิง logical (resource/operation/request-response) ไม่ผูก framework
      db-spec.md                   โมเดลข้อมูลเชิง logical (entity/attribute/ความสัมพันธ์) ไม่ผูก database engine
      detailed-design/{feature-slug}.md   การออกแบบระดับ component ต่อฟีเจอร์ อ้างอิง api-spec.md/db-spec.md
      nfr-review.md                ตรวจสอบว่าการออกแบบ (architecture/api-spec/db-spec/detailed-design) รองรับทุก NFR ใน backlog หรือไม่
      technology-stack.md          ยังไม่ตัดสินใจ — รอจนกว่าจะเริ่มพัฒนาจริง
    feature-list.md
    user-journey.md
    DESIGN.md                     Design System หลัก (สี, ตัวอักษร, ระยะห่าง, องค์ประกอบ UI) — อ้างอิงก่อนทำ Prototype ใน 01-prototypes/
  03-testing/
    01-test-plan/
      acceptance-criteria.md      เกณฑ์ยอมรับ (Given-When-Then) ต่อ FR/NFR จัดกลุ่มตาม feature-list
      test-plan.md                 ภาพรวมกลยุทธ์ทดสอบ 1 ไฟล์ต่อโปรเจกต์ (scope, ประเภทการทดสอบ, environment, entry/exit criteria)
      test-cases/{feature-slug}.md Test case แบบ step-by-step ต่อฟีเจอร์ อ้างอิง acceptance-criteria.md
    02-test-result/                ผลการรันทดสอบจริง — ยังไม่มีเอกสาร/agent ดูแล เพราะโปรเจกต์ยังไม่มีซอร์สโค้ดให้ทดสอบจริง
  04-retrospectives/
  05-log/
  .obsidian/                      Vault นี้เปิด/แก้ไขด้วย Obsidian — Markdown + wikilink คือรูปแบบหลักของพื้นที่นี้เช่นกัน
```

ไฟล์ในโฟลเดอร์ที่มีวันที่ (เช่น prototypes) ใช้รูปแบบชื่อ `YYYYMMDD-NN-<slug>` ให้คงรูปแบบนี้ต่อไปเมื่อสร้างไฟล์ใหม่ที่มีวันที่กำกับ เพื่อให้เรียงตามลำดับเวลาได้ถูกต้อง

เนื่องจาก `docs/` เป็น Obsidian vault เมื่อเพิ่มเนื้อหาใหม่ ควรใช้การอ้างอิงข้ามเอกสารแบบ `[[wikilink]]` สอดคล้องกับวิธีที่โมดูลเอกสารโครงการ (FR-48–FR-58) ถูกออกแบบไว้ในตัวระบบจริง

## เครื่องมืออัตโนมัติดูแลความสอดคล้องของเอกสาร (agents & skills)

โปรเจกต์นี้มี custom agents ใน `.claude/agents/` และ skills ใน `.claude/skills/` สำหรับสร้าง/ตรวจสอบความสอดคล้องของเอกสารแต่ละชั้นให้ตรงกับชั้นก่อนหน้าเสมอ ตามลำดับ: spec → `backlog.md` → `feature-list.md`/`user-journey.md` → แตกแขนงขนานกัน 3 สาย (technical spec ใน `02-technical/`, test plan ใน `03-testing/`, prototype ใน `01-prototypes/`) → phase plan ใน `01-requirements/02-plan/`+`03-task/` เมื่อผู้ใช้ขอให้ทำงานที่ตรงกับหน้าที่ของ skill ใดอยู่แล้ว **ให้เรียกใช้ skill/agent นั้นแทนการแก้ไฟล์เอกสารตรงๆ เอง** เพื่อให้การตรวจสอบ cross-file consistency และการบันทึกสรุปงานลง `docs/05-log/{YYYYMMDD}-log.md` เป็นไปตามรูปแบบเดิมของโปรเจกต์

จุดเริ่มต้นที่ใช้บ่อย:
- `/capture-requirement` — แปลง requirement ดิบจากผู้ใช้เป็นเอกสาร spec ใหม่/แก้ไขของเดิม พร้อมอัปเดต backlog
- `/audit-backlog`, `/sync-feature-journey`, `/sync-technical-spec` (รวม architecture → api-spec/db-spec → detailed-design → nfr-review), `/sync-test-plan`, `/sync-phase-plan`, `/build-prototype` — ตรวจสอบและ sync เอกสารแต่ละชั้นให้ตรงกับชั้นก่อนหน้า
- `/run-requirements-phase`, `/run-technical-phase`, `/run-prototype-phase` — รวมหลายขั้นตอนที่เกี่ยวข้องกันไว้ในคำสั่งเดียว
- `/audit-pipeline` — ตรวจสอบความสอดคล้องทั้งสายงานตั้งแต่ spec ถึงปลายทางในคำสั่งเดียว
- `/select-tech-stack` — ช่วยเลือก tech stack ที่เหมาะสมผ่านการสัมภาษณ์ผู้ใช้แบบเข้มข้นหลายรอบ (บริบททีม/deployment/แพลตฟอร์ม) แล้วเขียนผลลง `technology-stack.md` — ต้องรัน `/run-technical-phase` (มี `architecture.md` แล้ว) ก่อนเสมอ ไม่ใช่ skill แบบ sync-ตามชั้นก่อนหน้าเหมือนตัวอื่น เพราะต้องอาศัยข้อมูลจากผู้ใช้โดยตรงที่ไม่มีอยู่ในเอกสารใดๆ

### ข้อจำกัดที่รู้อยู่แล้ว: บาง subagent อาจไม่มีเครื่องมือ AskUserQuestion จริงในการรัน

เคยเกิดขึ้นแล้วอย่างน้อย 2 ครั้ง (ดู `docs/05-log/20260823-log.md` หัวข้อ "02:00" และ
`docs/05-log/20260826-log.md` หัวข้อ "12:40") ที่ subagent อย่าง `prototype-writer` หรือ
`requirement-writer` รายงานว่าตัวเองไม่มีเครื่องมือ `AskUserQuestion` ในชุดเครื่องมือของการรันนั้นๆ
ทั้งที่รายละเอียด agent ระบุว่ามี — เมื่อเกิดกรณีนี้ subagent จะ**ปฏิเสธไม่ยอมเขียนไฟล์ต่อแม้จะได้รับ
คำยืนยันที่ relay มาจาก coordinator แบบคำต่อคำ** (ยึดหลักว่าไม่มีทางตรวจสอบได้ทางเทคนิคว่าข้อความ
relay เป็นของผู้ใช้จริง) ซึ่งเป็นพฤติกรรมป้องกัน prompt-injection/consent-spoofing ที่ถูกต้องตาม
หลักการ ไม่ใช่บั๊ก — แต่ทำให้งานติดล็อกถ้าไม่รู้วิธีแก้

**วิธีแก้ที่ใช้ได้จริงและผู้ใช้ยืนยันแล้วทั้งสองครั้ง**: ให้ coordinator (เทรดหลัก) ถามผู้ใช้ตรงๆ ผ่าน
`AskUserQuestion` ว่าต้องการให้ coordinator เขียนไฟล์ตามแผนที่ subagent วิเคราะห์ไว้แล้วเองแทนหรือไม่
— ถ้าผู้ใช้ยืนยัน coordinator เขียนไฟล์เองได้ในกรณีนี้เท่านั้น (ข้อยกเว้นเดียวของกฎ "ห้ามข้ามการเรียก
subagent แล้วแก้ไฟล์เองตรงๆ") โดยต้องบันทึกเหตุการณ์และการตัดสินใจไว้ใน log ของวันนั้นเสมอ

## แนวทางการทำงานในโปรเจกต์นี้ตอนนี้

- ให้ยึดเอกสารทั้งหมดใน `docs/01-requirements/01-spec/` (ไม่ใช่ไฟล์ใดไฟล์หนึ่งโดยเฉพาะ) เป็นแหล่งอ้างอิงหลักของความต้องการเชิงฟังก์ชัน/ไม่ใช่เชิงฟังก์ชัน (รหัส FR-xx / NFR-xx) — ใช้รหัสเหล่านี้อ้างอิงเมื่อพูดคุยหรือวางแผนฟีเจอร์ และให้ตรวจ `docs/01-requirements/backlog.md` เพื่อดูสรุป FR/NFR ล่าสุดทั้งหมดก่อนเสมอ
- เอกสารออกแบบเชิงเทคนิคใน `docs/02-design/02-technical/` (`architecture.md`, `api-spec.md`, `db-spec.md`, ไฟล์ใน `detailed-design/`, และ `nfr-review.md`) มีเนื้อหาแล้วและดูแลให้สอดคล้องกับ `feature-list.md`/`user-journey.md` ผ่าน `/sync-technical-spec` (หรือแยกเป็น `/sync-architecture`, `/sync-api-db`, `/sync-detailed-design` ทีละชั้นก็ได้) — เมื่อ feature/journey เปลี่ยน ให้รัน skill เหล่านี้เพื่อ sync แทนการแก้ไฟล์ตรงๆ เอง ไม่ควรสร้างเอกสารคู่ขนานแยกที่อื่น ส่วน `technology-stack.md` ยังไม่ตัดสินใจ — รอจนกว่าจะเริ่มพัฒนาจริงตามที่ระบุไว้ในโครงสร้างด้านบน (อย่าสมมติว่าไฟล์เหล่านี้ยังว่างเปล่าเสมอไป — ให้ตรวจสถานะจริงก่อนอ้างอิงตามกฎทั่วไปของเอกสารนี้)
- `docs/02-design/DESIGN.md` คือแหล่งอ้างอิงหลัก (single source of truth) ของ Design System เชิงภาพ (สี, ตัวอักษร, ระยะห่าง, องค์ประกอบ UI, accessibility) — เมื่อสร้างหรือแก้ไข Prototype ใดๆ ใน `01-prototypes/` ให้ยึด token และกติกาใน `DESIGN.md` เสมอ ห้ามกำหนดสี/สไตล์ใหม่นอกเอกสารนี้โดยไม่จำเป็น หากพบว่า Design System ต้องเปลี่ยน ให้แก้ที่ `DESIGN.md` ก่อน แล้วค่อยสะท้อนไปยัง Prototype
- ยังไม่มี package manifest, โครงสร้างซอร์สโค้ด หรือ CI config ใดๆ เมื่อเริ่มพัฒนาจริงแล้ว ควรกลับมาอัปเดตไฟล์นี้ให้มีคำสั่ง build/lint/test และสถาปัตยกรรมโค้ดจริง
- โปรเจกต์นี้เชื่อมกับ GitHub (`fadtypat/track-ncd`) แล้ว — งานทั้งหมดที่เกี่ยวเนื่องกัน (ต่อเนื่องจาก PR ที่เปิดค้างอยู่) ให้ commit ต่อใน **branch เดียวเดิม** จนกว่า PR นั้นจะถูก merge เข้า `main` ไม่ต้องสร้าง branch ใหม่ทุกครั้งที่มีการแก้ไขเพิ่มเติมในหัวข้อเดียวกัน
