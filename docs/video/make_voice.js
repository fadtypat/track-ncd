/**
 * make_voice.js — ทำเสียงบรรยายจาก docs/video/voice.txt ด้วย Botnoi Voice API ทีละช่วง
 * แล้วปรับความยาวให้พอดีกับช่วงเวลาใน storyboard (62 วินาที)
 *
 * ต้องมี: Node 18+, ffmpeg/ffprobe ใน PATH, และตัวแปร BOTNOI_TOKEN (ไม่เขียนคีย์ลงไฟล์ ไม่พิมพ์ลงจอ)
 *   $env:BOTNOI_TOKEN = "<คีย์จาก https://voice.botnoi.ai/developer/api>"
 *
 * ใช้:
 *   node docs/video/make_voice.js --estimate   # ดูราคาเป็น points เท่านั้น ไม่ใช้ points และไม่ต้องมีคีย์
 *   node docs/video/make_voice.js              # สร้างเสียงจริง (ใช้ points ตามที่ estimate บอก)
 *   node docs/video/make_voice.js --mux        # สร้างเสียงแล้วใส่ลง docs/video/out/demo-final.mp4 ถ้ามี docs/video/out/final-silent.mp4
 *
 * ตัวแปรเสริม: BOTNOI_VERSION = v2 (ค่าเริ่มต้น) | v4 | v1,  BOTNOI_SPEAKER (v2 ค่าเริ่มต้น "41" = Siren V2, v4 "2" = Ava V4, v1 "1"),
 *              BOTNOI_SPEED (ค่าเริ่มต้น 1)
 *
 * ผลลัพธ์: docs/video/out/voice/seg-XX.mp3 (ดิบ), seg-XX-fit.wav (ยาวเท่าช่วง) และ narration.wav (62 วินาที)
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const BASE = "https://api-voice.botnoi.ai";
const TOKEN = process.env.BOTNOI_TOKEN;
const VERSION = (process.env.BOTNOI_VERSION || "v2").toLowerCase();
const SPEAKER = process.env.BOTNOI_SPEAKER || { v1: "1", v2: "41", v4: "2" }[VERSION]; // v2 "41" = Siren V2 (Thai)
const BASE_SPEED = Number(process.env.BOTNOI_SPEED || 1);
const MAX_SPEED = 1.3; // เร็วกว่านี้ฟังไม่ออก ถ้ายังยาวเกินให้ตัดข้อความในช่วงนั้นแทน
const TAIL = 0.25; // เว้นท้ายช่วงอย่างน้อย (วินาที) กันเสียงชนช่วงถัดไป
const TOTAL = 62;

const args = new Set(process.argv.slice(2));
const ROOT = __dirname;
const OUT = path.join(ROOT, "out", "voice");
const ENDPOINT = { v1: "generate_audio", v2: "generate_audio_v2", v4: "generate_audio_v4" }[VERSION];
if (!ENDPOINT) throw new Error("BOTNOI_VERSION ต้องเป็น v1, v2 หรือ v4");

/** อ่านเฉพาะส่วนบทบรรยายของ voice.txt (ก่อนหัวข้อ "# ข้อความบนจอ") */
function readSegments() {
  const raw = fs.readFileSync(path.join(ROOT, "voice.txt"), "utf8").split("# ข้อความบนจอ")[0];
  const toSec = (s) => { const [m, x] = s.split(":").map(Number); return m * 60 + x; };
  return raw.trim().split(/\r?\n\s*\r?\n/).map((blk, i) => {
    const [head, ...rest] = blk.trim().split(/\r?\n/);
    const [a, b] = head.split("-").map(toSec);
    return { n: i + 1, start: a, end: b, slot: b - a, text: rest.join(" ").trim() };
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, a) => {
  const r = spawnSync(cmd, a, { encoding: "utf8" });
  if (r.error) throw new Error(`ไม่พบ ${cmd} ใน PATH`);
  if (r.status !== 0) throw new Error(`${cmd} ล้มเหลว: ${r.stderr.split("\n").slice(-4).join(" ")}`);
  return r.stdout;
};
const duration = (f) => Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).trim());

async function post(pathname, body, auth) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(BASE + pathname, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(auth ? { "Botnoi-Token": TOKEN } : {}) },
      body: JSON.stringify(body),
    });
    if (res.status === 429 || res.status === 503 || res.status === 502 || res.status === 504) {
      const wait = Number(res.headers.get("retry-after")) || 5 * attempt; // 1 คำขอต่อครั้ง ไม่เกิน 30 ครั้ง/นาที
      console.warn(`  ${res.status} รอ ${wait}s แล้วลองใหม่ (${attempt}/5)`);
      await sleep(wait * 1000);
      continue;
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${pathname} → ${res.status} ${JSON.stringify(json).slice(0, 200)}`); // ไม่พิมพ์ header/คีย์
    return json;
  }
  throw new Error(`${pathname} ล้มเหลวซ้ำ`);
}

async function estimate(segs) {
  let total = 0;
  for (const s of segs) {
    const body = VERSION === "v4" ? { text: s.text } : { text: s.text, speaker: SPEAKER, version: VERSION };
    const r = await post(VERSION === "v4" ? "/openapi/v1/estimate_v4" : "/openapi/v1/estimate", body, false);
    const pts = r.points ?? r.point ?? r.price;
    total += Number(pts) || 0;
    console.log(`  ช่วง ${s.n} (${s.text.length} ตัวอักษร): ${pts} points`);
  }
  console.log(`รวมประมาณ ${total} points (ผู้สมัครแพ็กเกจจ่ายครึ่งเดียว)`);
}

async function synth(text, speed) {
  const body = { text, speaker: SPEAKER, volume: VERSION === "v4" ? 100 : 1, speed, type_media: "mp3", save_file: "True", language: "th" };
  const r = await post(`/openapi/v1/${ENDPOINT}`, body, true);
  if (!r.audio_url) throw new Error("ไม่มี audio_url ในผลตอบกลับ");
  const audio = await fetch(r.audio_url);
  if (!audio.ok) throw new Error(`ดาวน์โหลดเสียงไม่สำเร็จ ${audio.status}`);
  return { buf: Buffer.from(await audio.arrayBuffer()), pointsLeft: r.point };
}

(async () => {
  const segs = readSegments();
  console.log(`พบ ${segs.length} ช่วง, version=${VERSION}, speaker=${SPEAKER}`);

  if (args.has("--estimate")) return estimate(segs);
  if (!TOKEN) {
    console.error("ต้องตั้ง BOTNOI_TOKEN ก่อน (ขอคีย์ที่ https://voice.botnoi.ai/developer/api ใส่เองใน environment ไม่ส่งในแชท)");
    process.exit(1);
  }
  run("ffmpeg", ["-version"]);
  fs.mkdirSync(OUT, { recursive: true });

  const report = [];
  for (const s of segs) {
    const tag = String(s.n).padStart(2, "0");
    const raw = path.join(OUT, `seg-${tag}.mp3`);
    const limit = s.slot - TAIL;
    let speed = BASE_SPEED;
    let { buf, pointsLeft } = await synth(s.text, speed);
    fs.writeFileSync(raw, buf);
    let d = duration(raw);
    if (d > limit && speed < MAX_SPEED) {
      // ยาวเกินช่วง: สร้างใหม่ด้วยความเร็วที่คำนวณจากสัดส่วน (เพิ่ม 5% เผื่อ)
      speed = Math.min(MAX_SPEED, +(speed * (d / limit) * 1.05).toFixed(2));
      console.log(`  ช่วง ${tag}: ยาว ${d.toFixed(2)}s > ${limit.toFixed(2)}s → ลองใหม่ speed ${speed}`);
      ({ buf, pointsLeft } = await synth(s.text, speed));
      fs.writeFileSync(raw, buf);
      d = duration(raw);
    }
    const fit = path.join(OUT, `seg-${tag}-fit.wav`);
    // เติมเงียบท้ายให้ยาวเท่าช่วงพอดี และตัดส่วนเกิน (ถ้ามี) เพื่อไม่ให้เลื่อนทั้งคลิป
    run("ffmpeg", ["-y", "-i", raw, "-af", `apad=whole_dur=${s.slot}`, "-t", String(s.slot), "-ar", "44100", "-ac", "1", fit]);
    const over = d > s.slot;
    report.push({ ช่วง: tag, เวลา: `${s.start}-${s.end}s`, ความยาวเสียง: +d.toFixed(2), speed, เกินช่วง: over });
    console.log(`  ช่วง ${tag}: เสียง ${d.toFixed(2)}s / ช่วง ${s.slot}s, speed ${speed}${over ? "  ⚠ ยาวเกิน ถูกตัดท้าย" : ""}  (points คงเหลือ ${pointsLeft})`);
    await sleep(2200); // กัน 30 ครั้ง/นาที
  }

  const list = path.join(OUT, "concat.txt");
  fs.writeFileSync(list, segs.map((s) => `file 'seg-${String(s.n).padStart(2, "0")}-fit.wav'`).join("\n"));
  const narr = path.join(OUT, "narration.wav");
  run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-t", String(TOTAL), "-ar", "44100", narr]);
  console.log(`สร้าง ${path.relative(process.cwd(), narr)} ยาว ${duration(narr).toFixed(2)}s`);
  fs.writeFileSync(path.join(OUT, "voice-report.json"), JSON.stringify(report, null, 2));
  if (report.some((r) => r.เกินช่วง)) console.warn("มีช่วงที่เสียงยาวเกินแม้เร่งถึง 1.3 เท่า → ตัดข้อความในช่วงนั้นใน voice.txt แล้วรันใหม่");

  if (args.has("--mux")) {
    const video = path.join(ROOT, "out", "final-silent.mp4");
    if (!fs.existsSync(video)) return console.error("ไม่พบ docs/video/out/final-silent.mp4 (วิดีโอ 62 วินาทีที่ตัดต่อแล้วแบบไม่มีเสียง)");
    const outv = path.join(ROOT, "out", "demo-final.mp4");
    run("ffmpeg", ["-y", "-i", video, "-i", narr, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", outv]);
    console.log("สร้าง", path.relative(process.cwd(), outv));
  }
})().catch((e) => { console.error("ล้มเหลว:", e.message); process.exit(1); });
