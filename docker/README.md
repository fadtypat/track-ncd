# รัน Track NCD บน Docker / Portainer

โครงสร้าง stack (`docker-compose.yml` ที่ root): `db` (MariaDB) · `backend` (Node/Express) · `frontend` (nginx เสิร์ฟ React + proxy `/api` → backend) · `init` (เตรียมฐานข้อมูลครั้งแรก รันจบแล้วหยุดเอง)

## Deploy ด้วย Portainer
1. Stacks → Add stack → **Repository** (ใส่ URL repo `fadtypat/track-ncd`, branch `main`, Compose path `docker-compose.yml`, ถ้า repo เป็น private ให้เปิด Authentication)
2. ใส่ Environment variables ตาม [`.env.docker.example`](../.env.docker.example) — บังคับ: `DB_ROOT_PASSWORD`, `DB_PASSWORD`, `JWT_SECRET`, `APP_KEY`; ตั้ง `FRONTEND_URL` เป็น URL ที่ผู้ใช้เปิดจริง และ `WEB_PORT` (ค่าเริ่มต้น 8090)
3. Deploy stack → เปิด `http://192.168.10.241:8090` (Portainer อยู่ที่พอร์ต 9000 จึงไม่ชนกับ WEB_PORT)
4. `init` จะสร้างตารางระบบ กลุ่มโรค และชุดเกณฑ์ ncd_* แบบ draft ให้เอง (ดูผลที่ Logs ของ container `init`)

## ข้อมูลผู้ป่วย (HOSXP)
- ใช้ HOSXP จริง/ฐานสำรองที่อ่านอย่างเดียว: ตั้ง `HOSXP_MYSQL_HOST/USER/PASSWORD/DATABASE` (user ต้องมีสิทธิ์ SELECT เท่านั้น)
- หรือ import ข้อมูลทดสอบเข้า `db`: `docker exec -i <db-container> mariadb -uroot -p trackncd < trackncd.sql` (ไฟล์นี้มี PHI ห้าม commit)

## หมายเหตุ
- ชุดเกณฑ์ ncd_* ที่เป็น draft ใช้วิเคราะห์ผู้ป่วยไม่ได้จนกว่าแพทย์/admin จะรับรอง (NFR-04) — ตั้ง `NCD_ALLOW_DRAFT_CRITERIA=true` ได้เฉพาะช่วงทดสอบ
- ข้อมูลฐานข้อมูลอยู่ใน volume `db_data` — สำรองก่อนลบ stack
- ตั้ง HTTPS ผ่าน reverse proxy หน้า stack (เช่น nginx proxy manager/Traefik) เพราะระบบมีข้อมูลผู้ป่วย
- บัญชี admin คนแรก: ตั้ง `ADMIN_EMAIL` และ `ADMIN_PASSWORD` (≥ 8 ตัว มีตัวอักษรและตัวเลข) ใน Environment variables แล้ว Deploy/Update stack — `init` จะสร้าง admin ให้เฉพาะเมื่อยังไม่มี admin เลย (มีแล้วข้าม) สร้างเสร็จลบสองตัวแปรนี้ออกได้ ส่วนรีเซ็ตรหัสผ่านบัญชีที่มีอยู่ใช้ `docker exec <backend> node dist/scripts/set-user-password.js <email> <รหัสผ่านใหม่>`
