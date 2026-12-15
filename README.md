# Track NCD

ระบบแสดงประวัติการรักษาและวิเคราะห์โรคแทรกซ้อนของผู้ป่วยโรคไม่ติดต่อเรื้อรัง (NCDs: เบาหวาน ความดันโลหิตสูง ฯลฯ) จากข้อมูล HOSxP สำหรับเจ้าหน้าที่คลินิก

## ความสามารถหลัก

- **เข้าสู่ระบบ** ด้วย email/รหัสผ่าน, Provider ID หรือบัญชี HOSxP — ผู้สมัครใหม่ต้องให้ admin อนุมัติบัญชีก่อน
- **Dashboard** สรุปการมารับบริการตามช่วงวันที่ จำนวนผู้ป่วยรายกลุ่มโรค การ์ดสถานะการควบคุมโรค (แดง/เหลือง/เขียว คลิกดูรายชื่อ) และรายชื่อผู้ป่วยที่ค้นหา HN/ชื่อได้
- **หน้ารายละเอียดผู้ป่วย** ผลประเมินความเสี่ยงโรคแทรกซ้อนตามชุดเกณฑ์ `ncd_*`, care gap, ผลแล็บ และข้อความสรุปจากแม่แบบ
- **เกณฑ์ทางคลินิก / รับรองชุดเกณฑ์** จัดการและรับรองเกณฑ์ก่อนนำไปวิเคราะห์ผู้ป่วย (NFR-04)
- **ตั้งค่าระบบ / อนุมัติบัญชี** สำหรับ admin
- รองรับหน้าจอเล็ก: เมนูเป็นลิ้นชักด้านซ้ายที่ซ่อนได้

## โครงสร้างโปรเจกต์

| โฟลเดอร์ | เนื้อหา |
|---|---|
| `backend/` | Node.js + TypeScript + Express + MySQL/MariaDB (ฐาน `trackncd`) ระบบออก JWT/refresh token และ hash รหัสผ่านเอง |
| `frontend/` | React 19 + Vite + TypeScript + react-router |
| `docker/`, `docker-compose.yml` | Docker/Portainer stack (db, backend, frontend nginx, init) — ดู [docker/README.md](docker/README.md) |
| `docs/` | เอกสาร requirements, design, testing (Obsidian vault) |
| `firebase/` | เหลือเป็นประวัติ ไม่ได้ใช้งานแล้ว |

## เริ่มใช้งาน (พัฒนาในเครื่อง)

ต้องมี Node.js และ MySQL/MariaDB ที่สร้างฐานข้อมูล `trackncd` ไว้แล้ว

### 1. Backend

```bash
cd backend
cp .env.example .env      # แล้วแก้ค่า MYSQL_* ตามเครื่อง
npm install
npm run setup:app-data    # สร้างตารางของระบบ (ทำครั้งแรก)
npm run seed:ncd-groups   # seed กลุ่มโรค 6 กลุ่ม
npm run dev               # http://localhost:8080 — ลอง GET /health
```

สร้างผู้ดูแลระบบคนแรกและตั้งรหัสผ่าน:

```bash
npm run create-initial-admin
npm run set-user-password -- <email> <รหัสผ่านใหม่>
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env      # ค่าเริ่มต้น /api ผ่าน proxy ของ Vite ไป backend
npm install
npm run dev               # http://localhost:5173
```

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ที่ | หน้าที่ |
|---|---|---|
| `npm run build` | backend / frontend | build |
| `npm test` | backend | automated test (Vitest + supertest, mock MySQL ไม่ต้องมี `.env`) |
| `npm run lint` | frontend | lint |
| `npm run seed:ncd-risk-criteria` | backend | โหลดชุดเกณฑ์ความเสี่ยง `ncd_*` |

คำสั่งอื่นดูได้ที่ `scripts` ใน [backend/package.json](backend/package.json)

## รันด้วย Docker

```bash
cp .env.docker.example .env   # ใส่ DB_ROOT_PASSWORD, DB_PASSWORD, JWT_SECRET, APP_KEY
docker compose up -d --build
```

เว็บเปิดที่พอร์ต `WEB_PORT` (ค่าเริ่มต้น 8090) รายละเอียดการ deploy ด้วย Portainer ข้อมูล HOSxP และการสร้าง admin คนแรกอยู่ที่ [docker/README.md](docker/README.md)

## ข้อควรระวัง

- ระบบนี้อ่านข้อมูลจาก HOSxP **อย่างเดียว** ควรใช้ user ฐานข้อมูลที่มีสิทธิ์ `SELECT` เท่านั้น
- ข้อมูลผู้ป่วยเป็นข้อมูลส่วนบุคคล: ห้าม commit `.env`, `storage/` (กุญแจ JWT/APP_KEY) หรือไฟล์ dump เช่น `trackncd.sql` และควรเปิดผ่าน HTTPS
- ชุดเกณฑ์ `ncd_*` สถานะ draft ใช้วิเคราะห์ผู้ป่วยไม่ได้จนกว่าจะได้รับรอง (ตั้ง `NCD_ALLOW_DRAFT_CRITERIA=true` ได้เฉพาะช่วงพัฒนา)
- ผลแสดงสถานะควบคุมโรคบน Dashboard เป็นการสรุปเร็วจากค่า FBS/HbA1c/BP ล่าสุด ไม่ใช่ผลประเมินความเสี่ยงโรคแทรกซ้อน

## เอกสาร

ความต้องการ (FR/NFR) อยู่ใน `docs/01-requirements/` (ดู [backlog](docs/01-requirements/backlog.md)) การออกแบบและ tech stack อยู่ใน `docs/02-design/` ส่วน `CLAUDE.md` เป็นคำแนะนำสำหรับ Claude Code
