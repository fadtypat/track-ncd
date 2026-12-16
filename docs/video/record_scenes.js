/**
 * record_scenes.js — อัดฉาก motion จาก docs/20261216-02-pitch-clip-scenes.html เป็นวิดีโอ 1920×1080
 * ฉากเปิด 12 วินาที (0–12), ก่อน-หลัง 4 วินาที (52–56), ปิง 6 วินาที (56–62) → docs/video/out/scenes/{open,result,close}.mp4
 * ต้องการ: playwright, ffmpeg ใน PATH, อินเทอร์เน็ต (ฟอนต์ Google Fonts) และเซิร์ฟเวอร์ http ที่เสิร์ฟโฟลเดอร์ docs/
 *   (เช่น python -m http.server 8765 --directory docs) เพราะ Playwright เปิด file: ไม่ได้ในเครื่องนี้
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { chromium } = require("playwright");

const BASE = process.env.SCENES_URL || "http://localhost:8765/20261216-02-pitch-clip-scenes.html";
const OUT = path.join(__dirname, "out", "scenes");
const SCENES = [["open", 12], ["result", 4], ["close", 6]];
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ headless: true });
  for (const [name, dur] of SCENES) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } } });
    const page = await context.newPage();
    await page.goto(`${BASE}?scene=${name}&t=0&freeze`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await sleep(600);
    await page.evaluate((n) => window.__play(n), name); // เริ่มเล่นฉากสดจากวินาที 0
    await sleep((dur + 0.4) * 1000);
    const video = page.video();
    await context.close();
    const raw = await video.path();
    const out = path.join(OUT, `${name}.mp4`);
    // เริ่มเล่นก่อนปิดวิดีโอ (dur+0.4) วินาที → นับถอยจากท้ายไฟล์ ไม่พึ่งเวลาโหลดหน้า
    const rawLen = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", raw], { encoding: "utf8" }).stdout.trim());
    const t1 = Math.max(0, rawLen - (dur + 0.4) - 0.05);
    const r = spawnSync("ffmpeg", ["-y", "-ss", t1.toFixed(3), "-i", raw, "-t", String(dur), "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-an", out], { encoding: "utf8" });
    if (r.status !== 0) throw new Error("ffmpeg ล้มเหลว: " + r.stderr.slice(-300));
    fs.unlinkSync(raw);
    console.log(`${name}: ตัดจากวินาที ${t1.toFixed(2)} → ${path.relative(process.cwd(), out)} (${dur}s)`);
  }
  await browser.close();
})().catch((e) => { console.error("ล้มเหลว:", e.message); process.exit(1); });
