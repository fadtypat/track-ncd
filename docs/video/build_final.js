/**
 * build_final.js — ประกอบคลิปสุดท้าย 62 วินาที ให้ตรงช่วงเวลาใน voice.txt / storyboard
 *   0–12 ฉากเปิด (motion) | 12–52 จอจริง (ตัด/ปรับความเร็วแต่ละช่วงให้พอดีช่วงเสียง) | 52–56 ก่อน-หลัง | 56–62 ปิด
 * ต้องมีก่อน: record_demo.js (out/demo.webm + timing.json), record_scenes.js (out/scenes/*.mp4),
 *             make_voice.js (out/voice/narration.wav), ffmpeg/ffprobe ใน PATH
 * ผลลัพธ์: docs/video/out/demo-final.mp4 (วิดีโอ+เสียง+ซับแบบเปิด/ปิดได้) และ out/demo-final-silent.mp4
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const OUT = path.join(__dirname, "out");
const T = JSON.parse(fs.readFileSync(path.join(OUT, "timing.json"), "utf8")).marks;
const run = (a) => {
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...a], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("ffmpeg ล้มเหลว: " + r.stderr.slice(-400));
};
const probe = (f) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout.trim());

// ช่วงจอจริง: [mark ต้นช่วง, mark ปลายช่วง, ความยาวช่วงเสียง (วินาที), ป้ายกำกับ]
const SEGS = [
  ["s_login", "s_hn", 4, "12–16 เข้าระบบ"],
  ["s_hn", "s_patient", 4, "16–20 กรอก HN"],
  ["s_patient", "s_risk", 8, "20–28 หน้าผู้ป่วย"],
  ["s_risk", "s_traffic", 4, "28–32 ความเสี่ยงรวม"],
  ["s_traffic", "s_care", 4, "32–36 ปิงปองจราจร/รายระบบ"],
  ["s_care", "s_control", 4, "36–40 Care gap + ข้อความสรุป"],
  ["s_control", "s_helper", 4, "40–44 สถานะควบคุมโรค"],
  ["s_helper", "s_dash", 4, "44–48 ตัวช่วย ไม่ตัดสินใจแทน"],
  ["s_dash", "end", 4, "48–52 Dashboard"],
];
const MIN_SPEED = 0.87; // ช้าที่สุดที่ยอมให้ชะลอ (ที่เหลือค้างเฟรมสุดท้าย)
for (const [a, b] of SEGS) if (T[a] == null || T[b] == null) throw new Error(`ไม่มี mark ${a} หรือ ${b} ใน timing.json`);

const parts = path.join(OUT, "parts");
fs.rmSync(parts, { recursive: true, force: true });
fs.mkdirSync(parts, { recursive: true });
const list = [];
const add = (f) => list.push(`file '${path.basename(f)}'`);
const enc = ["-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-an"];

const open = path.join(parts, "00-open.mp4");
fs.copyFileSync(path.join(OUT, "scenes", "open.mp4"), open);
add(open);

SEGS.forEach(([a, b, slot, label], i) => {
  const len = T[b] - T[a];
  let factor = len / slot; // >1 = เร่ง, <1 = ชะลอ
  let note = "";
  if (factor < MIN_SPEED) { factor = MIN_SPEED; note = " (ชะลอสุด 0.87 ที่เหลือค้างเฟรมสุดท้าย)"; }
  const f = path.join(parts, `${String(i + 1).padStart(2, "0")}-screen.mp4`);
  run(["-ss", T[a].toFixed(3), "-t", len.toFixed(3), "-i", path.join(OUT, "demo.webm"),
    "-vf", `setpts=PTS/${factor.toFixed(5)},scale=1920:1080,fps=30,tpad=stop_mode=clone:stop_duration=${slot}`, "-t", String(slot), ...enc, f]);
  console.log(`${label}: ดิบ ${len.toFixed(2)}s → ${slot}s (x${factor.toFixed(2)})${note}${factor > 1.5 ? " ⚠ เร่งเกิน 1.5 เท่า" : ""} ได้ ${probe(f).toFixed(2)}s`);
  add(f);
});

for (const [n, name] of [["10", "result"], ["11", "close"]]) {
  const f = path.join(parts, `${n}-${name}.mp4`);
  fs.copyFileSync(path.join(OUT, "scenes", `${name}.mp4`), f);
  add(f);
}

fs.writeFileSync(path.join(parts, "list.txt"), list.join("\n"));
const silent = path.join(OUT, "demo-final-silent.mp4");
// ต่อทุกชิ้น เติมเฟรมสุดท้ายซ้ำกันเศษเฟรมสั้นกว่า 62 วินาที แล้วตัดที่ 62.000 พอดี
run(["-f", "concat", "-safe", "0", "-i", path.join(parts, "list.txt"), "-vf", "tpad=stop_mode=clone:stop_duration=2,fps=30",
  "-t", "62", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-an", silent]);
console.log(`วิดีโอเงียบ: ${probe(silent).toFixed(2)}s`);

const narr = path.join(OUT, "voice", "narration.wav");
const srt = path.join(__dirname, "subtitles.srt");
const final = path.join(OUT, "demo-final.mp4");
const inputs = ["-i", silent];
if (fs.existsSync(narr)) inputs.push("-i", narr);
if (fs.existsSync(srt)) inputs.push("-i", srt);
const maps = ["-map", "0:v"];
let idx = 1;
const codecs = ["-c:v", "copy"];
if (fs.existsSync(narr)) { maps.push("-map", `${idx++}:a`); codecs.push("-c:a", "aac", "-b:a", "192k"); }
if (fs.existsSync(srt)) { maps.push("-map", `${idx++}:s`); codecs.push("-c:s", "mov_text", "-metadata:s:s:0", "language=tha"); }
run([...inputs, ...maps, ...codecs, "-t", "62", final]);
console.log(`สร้าง ${path.relative(process.cwd(), final)} ยาว ${probe(final).toFixed(2)}s`);
