/**
 * record_demo.js — อัดวิดีโอเดโม Track NCD ตาม docs/video/steps.md (ช่วงจอจริง 10–48 วินาทีของ storyboard)
 *
 * วิธีใช้ (PowerShell ที่โฟลเดอร์รากโปรเจกต์):
 *   npm i -D playwright            # ครั้งแรกเท่านั้น (หรือใช้ playwright ที่มีอยู่แล้ว)
 *   npx playwright install chromium
 *   $env:DEMO_USER = "<username HOSXP ทดสอบ>"
 *   $env:DEMO_PASS = "<รหัสผ่านบัญชีทดสอบ>"      # รหัสผ่านอ่านจาก env เท่านั้น ไม่เขียนในไฟล์นี้
 *   node docs/video/record_demo.js
 *
 * ตัวแปรเสริม: LIVE_URL (ค่าเริ่มต้น https://trackncd.doisakethospital.go.th/), DEMO_HN (ค่าเริ่มต้น 5610252),
 *              LOGIN_TAB = hosxp | email (ค่าเริ่มต้น hosxp), HEADLESS=1 ถ้าไม่ต้องเห็นหน้าต่าง
 *
 * ผลลัพธ์: docs/video/out/demo.webm, demo.mp4 (ถ้ามี ffmpeg), timing.json และภาพทุกขั้นใน screenshots/demo-NN-*.png
 * ใช้ข้อมูลทดลองเท่านั้น (HN 5610252 "ทดสอบP20") ห้ามเปลี่ยนเป็นผู้ป่วยจริง
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { chromium } = require("playwright");

const LIVE_URL = (process.env.LIVE_URL || "https://trackncd.doisakethospital.go.th/").replace(/\/?$/, "/");
const HN = process.env.DEMO_HN || "5610252";
const USER = process.env.DEMO_USER;
const PASS = process.env.DEMO_PASS;
const TAB = (process.env.LOGIN_TAB || "hosxp").toLowerCase();
const PAUSE = 700; // หน่วงระหว่างแต่ละการกระทำ (ms)
const TYPE_DELAY = 60; // พิมพ์ทีละตัว (ms)

const ROOT = path.resolve(__dirname, "..", "..");
const OUT = path.join(__dirname, "out");
const SHOTS = path.join(ROOT, "screenshots");

if (!USER || !PASS) {
  console.error("ต้องตั้ง DEMO_USER และ DEMO_PASS ใน environment ก่อน (ไม่เก็บรหัสผ่านในไฟล์)");
  process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ headless: process.env.HEADLESS === "1" });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } },
    locale: "th-TH",
  });
  const page = await context.newPage();
  const t0 = Date.now(); // วิดีโอเริ่มอัดตั้งแต่สร้างหน้า
  const clock = () => +((Date.now() - t0) / 1000).toFixed(2);
  const marks = {};
  const mark = (name) => { marks[name] = clock(); console.log(`[${marks[name]}s] ${name}`); };

  let n = 0;
  const shot = async (name) => {
    n += 1;
    const file = path.join(SHOTS, `demo-${String(n).padStart(2, "0")}-${name}.png`);
    await page.screenshot({ path: file });
    console.log("  ภาพ:", path.relative(ROOT, file));
  };
  const step = async () => sleep(PAUSE);

  /** เลื่อนลงช้าๆ ให้ element อยู่ใกล้ด้านบนของจอ (เหมือนคนเลื่อนเมาส์) */
  const scrollTo = async (locator, offset = 120) => {
    const target = await locator.evaluate((el, off) => el.getBoundingClientRect().top + window.scrollY - off, offset);
    const start = await page.evaluate(() => window.scrollY);
    const steps = 24;
    for (let i = 1; i <= steps; i++) {
      await page.evaluate((y) => window.scrollTo(0, y), start + ((target - start) * i) / steps);
      await sleep(35);
    }
  };

  try {
    // --- 10–12 หน้า Login ค้าง 2 วินาที ---
    await page.goto(LIVE_URL + "login", { waitUntil: "networkidle" });
    mark("login_page");
    await page.getByRole("heading", { name: "เข้าสู่ระบบ" }).waitFor();
    await shot("login");
    mark("s_login"); // ต้นช่วงเสียง 12–16 วินาที (เข้าระบบ)
    await sleep(500);

    // --- 12–13 กรอกบัญชีทดสอบ (รหัสผ่านแสดงเป็นจุด) แล้วเข้าสู่ระบบ ---
    if (TAB === "email") {
      await page.getByRole("button", { name: "Email/Password" }).click();
      await step();
      await page.locator('input[type="email"], input[autocomplete="username"]').first().click();
      await page.keyboard.type(USER, { delay: TYPE_DELAY });
    } else {
      await page.getByRole("button", { name: "HosXP" }).click();
      await step();
      await page.locator("#hosxp-user").click();
      await page.keyboard.type(USER, { delay: TYPE_DELAY });
      await step();
      await page.locator("#hosxp-pass").click();
      await page.keyboard.type(PASS, { delay: TYPE_DELAY });
    }
    if (TAB === "email") {
      await step();
      await page.locator('input[type="password"]').first().click();
      await page.keyboard.type(PASS, { delay: TYPE_DELAY });
    }
    await step();
    await shot("login-filled");
    await page.locator('form button[type="submit"]').click();
    mark("login_submitted");

    // --- 13–16 ช่องค้นหา HN ---
    const search = page.getByPlaceholder(/ค้นหาด้วย HN|กรอก\/ค้นหา HN/).first(); // ช่องค้นหาด่วนในแถบบน
    await search.waitFor({ timeout: 30000 });
    mark("s_hn"); // ต้นช่วงเสียง 16–20 วินาที (กรอก HN)
    await shot("home-after-login");
    await search.click();
    await step();
    await page.keyboard.type(HN, { delay: TYPE_DELAY });
    await step();
    await shot("hn-typed");
    await page.keyboard.press("Enter");
    mark("hn_submitted");

    // --- 16–28 หน้าผู้ป่วย ---
    await page.waitForURL(new RegExp(`/patients/${HN}`), { timeout: 30000 });
    await page.getByText(/ประวัติการรักษา \(5 ครั้งล่าสุด/).waitFor({ timeout: 60000 }); // รอ HOSXP ตอบ ไม่ใช่รอเวลาตายตัว
    mark("s_patient"); // ต้นช่วงเสียง 20–28 วินาที (หน้าผู้ป่วย)
    await sleep(PAUSE);
    await shot("patient-header");
    await sleep(1200);

    await scrollTo(page.getByText(/ประวัติการรักษา \(5 ครั้งล่าสุด/).first());
    await step();
    await shot("visit-history");
    await sleep(1200);

    await scrollTo(page.getByText(/ผลการตรวจทางห้องปฏิบัติการ/).first());
    await step();
    await shot("lab-results");
    await sleep(1200);

    // --- 28–40 วิเคราะห์ความเสี่ยง (ช่วง "AI ทำงาน" = การประเมินตามเกณฑ์ ncd_* แบบ rule-based) ---
    const riskHeading = page.getByText("การวิเคราะห์ความเสี่ยงตามเกณฑ์ทางคลินิก").first();
    await riskHeading.waitFor({ timeout: 60000 });
    mark("s_risk"); // ต้นช่วงเสียง 28–32 วินาที = AI เริ่ม
    await scrollTo(riskHeading);
    mark("risk_analysis_start");
    await page.getByText("ระดับความเสี่ยงรวม").first().waitFor({ timeout: 60000 }); // รอผลประเมินขึ้นจริง
    await step();
    await shot("risk-overall");
    await sleep(2500);

    await page.getByText("ปิงปองจราจร").first().waitFor({ timeout: 30000 });
    mark("s_traffic"); // ต้นช่วงเสียง 32–36 วินาที
    await scrollTo(page.getByText("ปิงปองจราจร").first(), 200);
    await step();
    await shot("traffic-light");
    await sleep(2500);

    const careGap = page.getByText(/ช่องว่างการดูแล/).first();
    await careGap.waitFor({ timeout: 60000 }); // Care gap โหลดหลังแผงความเสี่ยง
    mark("s_care"); // ต้นช่วงเสียง 36–40 วินาที
    await scrollTo(careGap, 200);
    await step();
    await shot("care-gap");
    await sleep(600);

    const summary = page.getByText("ข้อความสรุป").first();
    await summary.waitFor({ timeout: 60000 });
    await scrollTo(summary, 200);
    mark("risk_analysis_end");
    await step();
    await shot("summary-text");
    await sleep(600);

    // --- 40–44 กลับบนสุด ชี้ "คุณภาพการควบคุมโรค" ---
    mark("s_control"); // ต้นช่วงเสียง 40–44 วินาที
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await sleep(1200);
    const control = page.getByText(/คุณภาพการควบคุมโรค/).first();
    await control.waitFor({ timeout: 30000 });
    await control.hover();
    mark("control_status");
    await step();
    await shot("control-status");
    await sleep(1200);

    // --- 44–48 ส่วนหัวค้างไว้ แล้วเลื่อนลงถึงข้อความสรุป ("ระบบเป็นตัวช่วย ไม่ตัดสินใจแทน") ---
    mark("s_helper");
    await sleep(1000);
    await scrollTo(page.getByText("ข้อความสรุป").first(), 200);
    await step();
    await shot("summary-again");
    await sleep(600);

    // --- 44–48 Dashboard ---
    mark("s_dash"); // ต้นช่วงเสียง 48–52 วินาที
    await page.getByRole("link", { name: "Dashboard" }).first().click();
    await page.waitForURL(/\/dashboard/, { timeout: 30000 });
    await page.getByText(/Dashboard Track NCD/).first().waitFor({ timeout: 60000 });
    mark("dashboard");
    await step();
    await shot("dashboard-top");
    const status = page.getByText(/สถานะการรักษา|สถานะควบคุมโรค/).first();
    if (await status.count()) await scrollTo(status, 160);
    await step();
    await shot("dashboard-status");
    await sleep(500);
    mark("end");
  } catch (err) {
    console.error("ล้มเหลว:", err.message);
    await page.screenshot({ path: path.join(SHOTS, "demo-error.png") }).catch(() => {});
    process.exitCode = 1;
  }

  const video = page.video();
  await context.close(); // ต้องปิด context ก่อน วิดีโอถึงจะเขียนเสร็จ
  await browser.close();

  const webm = path.join(OUT, "demo.webm");
  if (video) fs.copyFileSync(await video.path(), webm); // วิดีโอเขียนเสร็จหลังปิด context

  const timing = {
    note: "เวลาเป็นวินาทีนับจากต้นไฟล์ demo.webm ไม่ใช่เวลาในคลิปสุดท้ายที่ตัดต่อแล้ว",
    marks,
    ai_start_s: marks.risk_analysis_start ?? null,
    ai_end_s: marks.risk_analysis_end ?? null,
    ai_duration_s: marks.risk_analysis_start != null && marks.risk_analysis_end != null
      ? +(marks.risk_analysis_end - marks.risk_analysis_start).toFixed(2) : null,
  };
  fs.writeFileSync(path.join(OUT, "timing.json"), JSON.stringify(timing, null, 2));
  console.log("เวลา:", JSON.stringify(timing));

  // แปลงเป็น mp4 (30 fps, H.264)
  const ff = spawnSync("ffmpeg", ["-y", "-i", webm, "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", path.join(OUT, "demo.mp4")], { stdio: "inherit" });
  if (ff.error) {
    console.error("ไม่พบ ffmpeg — ติดตั้งแล้วรันคำสั่งนี้เอง:\n  ffmpeg -y -i docs/video/out/demo.webm -r 30 -c:v libx264 -pix_fmt yuv420p -crf 18 docs/video/out/demo.mp4");
  } else if (ff.status === 0) {
    console.log("สร้าง docs/video/out/demo.mp4 แล้ว");
  }
})();
