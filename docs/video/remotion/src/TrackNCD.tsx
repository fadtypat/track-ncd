import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Easing, Freeze, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { parseSrt } from "@remotion/captions";
import timing from "./timing.json";
import { C, MITR } from "./brand";
import { SceneClose, SceneName, SceneProblem, SceneResult } from "./Scenes";

const FPS = 30;
const T = timing.marks as Record<string, number>;

// จอจริง 12–52 วินาที: [mark ต้น, mark ท้าย, ความยาวช่วงเสียง (วินาที), ข้อความบนจอ] — ตรงกับ voice.txt / storyboard
const SEGS: [string, string, number, string][] = [
  ["s_login", "s_hn", 4, "เข้าสู่ระบบ เฉพาะบัญชีที่อนุมัติ"],
  ["s_hn", "s_patient", 4, "กรอก HN ผู้ป่วย"],
  ["s_patient", "s_risk", 8, "อ่านจาก HOSXP อย่างเดียว ไม่เขียนกลับ"],
  ["s_risk", "s_traffic", 4, "ใช้กฎตามเกณฑ์ ไม่ใช่ AI วินิจฉัย"],
  ["s_traffic", "s_care", 4, "ระดับรวม · ปิงปองจราจร · รายระบบ"],
  ["s_care", "s_control", 4, "ข้อมูลไม่พอ = ไม่เดา"],
  ["s_control", "s_helper", 4, "สถานะควบคุมโรค พยาบาลตัดสินใจเอง"],
  ["s_helper", "s_dash", 4, "ระบบไม่ตัดสินแทน"],
  ["s_dash", "end", 4, "Dashboard: ผู้ป่วยแยกตามสถานะควบคุมโรค"],
];
const MIN_RATE = 0.87;

// กล้องซูม (เวลาเป็นวินาทีของคลิป, z = ระดับซูม, cx/cy = จุดกึ่งกลางภาพ 0–1)
const ZOOM: [number, number, number, number][] = [
  [12, 1, 0.5, 0.5], [12.6, 1.9, 0.5, 0.25], [15.3, 1.9, 0.5, 0.25],
  [16, 1, 0.5, 0.5], [16.5, 2.3, 0.3, 0.1], [19.3, 2.3, 0.3, 0.1],
  [20, 1, 0.5, 0.5], [24, 1.15, 0.5, 0.45], [27.5, 1, 0.5, 0.5],
  [28, 1, 0.5, 0.5], [28.6, 1.5, 0.35, 0.35], [31.4, 1.5, 0.35, 0.35],
  [32, 1.5, 0.68, 0.3], [35.4, 1.5, 0.68, 0.3],
  [36.6, 1.4, 0.5, 0.5], [39.4, 1.4, 0.5, 0.5],
  [40, 1, 0.5, 0.5], [40.6, 2, 0.78, 0.12], [43.4, 2, 0.78, 0.12],
  [44, 1, 0.5, 0.5], [46, 1.3, 0.5, 0.5], [47.6, 1.3, 0.5, 0.5],
  [48.4, 1.3, 0.5, 0.4], [51.6, 1.3, 0.5, 0.4], [52, 1, 0.5, 0.5],
];

const FRAME_W = 1400;
const BAR = 48;
const VID_H = (FRAME_W * 9) / 16;
const FRAME_X = (1920 - FRAME_W) / 2;
const FRAME_Y = 108;

const RealSegments: React.FC = () => (
  <>
    {SEGS.map(([a, b, slot], i) => {
      const len = T[b] - T[a];
      const rate = Math.max(len / slot, MIN_RATE);
      const vidFrames = Math.min(Math.round((len / rate) * FPS), slot * FPS);
      const from = SEGS.slice(0, i).reduce((s, x) => s + x[2], 0) * FPS;
      const startFrom = Math.round(T[a] * FPS);
      return (
        <React.Fragment key={a}>
          <Sequence from={from} durationInFrames={vidFrames}>
            <OffthreadVideo src={staticFile("demo.mp4")} startFrom={startFrom} playbackRate={rate} muted style={{ width: "100%", height: "100%" }} />
          </Sequence>
          {vidFrames < slot * FPS && (
            <Sequence from={from + vidFrames} durationInFrames={slot * FPS - vidFrames}>
              <Freeze frame={Math.max(0, vidFrames - 1)}>
                <OffthreadVideo src={staticFile("demo.mp4")} startFrom={startFrom} playbackRate={rate} muted style={{ width: "100%", height: "100%" }} />
              </Freeze>
            </Sequence>
          )}
        </React.Fragment>
      );
    })}
  </>
);

const Camera: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const t = f / FPS + 12; // Sequence เริ่มที่วินาที 12
  const times = ZOOM.map((k) => k[0]);
  const ease = { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
  const z = interpolate(t, times, ZOOM.map((k) => k[1]), ease);
  const cx = interpolate(t, times, ZOOM.map((k) => k[2]), ease);
  const cy = interpolate(t, times, ZOOM.map((k) => k[3]), ease);
  const W = FRAME_W, H = VID_H;
  const tx = Math.min(0, Math.max(-(z - 1) * W, W / 2 - cx * W * z));
  const ty = Math.min(0, Math.max(-(z - 1) * H, H / 2 - cy * H * z));
  return <div style={{ width: W, height: H, transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${z})` }}>{children}</div>;
};

const BrowserFrame: React.FC = () => {
  const f = useCurrentFrame(); // นับจาก 12 วินาที
  const o = interpolate(f, [0, 10, 40 * FPS - 10, 40 * FPS], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity: o, background: `linear-gradient(135deg, ${C.tint} 0%, #FFFFFF 70%)` }}>
      <div style={{ position: "absolute", left: FRAME_X, top: FRAME_Y, width: FRAME_W, borderRadius: 22, overflow: "hidden", boxShadow: "0 30px 70px rgba(15,23,42,.28)", background: "#fff" }}>
        <div style={{ height: BAR, background: "#E2E8F0", display: "flex", alignItems: "center", gap: 10, padding: "0 20px" }}>
          {["#EF4444", "#F59E0B", "#22C55E"].map((c) => <span key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c }} />)}
          <div style={{ marginLeft: 20, flex: 1, height: 28, borderRadius: 14, background: "#fff", fontFamily: MITR, fontSize: 18, color: C.muted, display: "flex", alignItems: "center", padding: "0 18px" }}>trackncd.doisakethospital.go.th</div>
        </div>
        <div style={{ width: FRAME_W, height: VID_H, overflow: "hidden", position: "relative" }}>
          <Camera><RealSegments /></Camera>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** ข้อความบนจอ ≤8 คำ ตามช่วงเสียง (บนกรอบเบราว์เซอร์) */
const OnScreenText: React.FC = () => {
  const f = useCurrentFrame();
  let acc = 0;
  return (
    <>
      {SEGS.map(([a, , slot, text]) => {
        const start = acc;
        acc += slot * FPS;
        const rel = f - start;
        const op = interpolate(rel, [0, 8, slot * FPS - 6, slot * FPS], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        if (rel < 0 || rel > slot * FPS) return null;
        return (
          <div key={a} style={{ position: "absolute", left: 0, right: 0, top: 24, display: "flex", justifyContent: "center", opacity: op }}>
            <div style={{ fontFamily: MITR, fontSize: 44, fontWeight: 500, color: "#fff", background: C.navy, padding: "6px 38px", borderRadius: 999 }}>{text}</div>
          </div>
        );
      })}
    </>
  );
};

/** ป้าย "ระบบกำลังประเมินตามเกณฑ์" ช่วง 28–40 วินาที (แผงความเสี่ยง → care gap → ข้อความสรุป) */
const AiBadge: React.FC = () => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 10, 12 * FPS - 10, 12 * FPS], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const dots = [0, 1, 2].map((i) => 0.35 + 0.65 * Math.max(0, Math.sin(f / 5 - i * 1.2)));
  return (
    <div style={{ position: "absolute", right: FRAME_X + 24, top: FRAME_Y + BAR + 20, opacity: o, fontFamily: MITR, background: C.accent, color: C.accentText, borderRadius: 20, padding: "12px 28px", boxShadow: "0 10px 30px rgba(0,0,0,.25)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 42, fontWeight: 600 }}>
        <span style={{ display: "flex", gap: 6 }}>{dots.map((d, i) => <span key={i} style={{ width: 14, height: 14, borderRadius: 7, background: C.accentText, opacity: d }} />)}</span>
        ระบบกำลังประเมินตามเกณฑ์
      </div>
      <div style={{ fontSize: 22, fontWeight: 400 }}>ตามกฎของเกณฑ์ · ไม่ใช่ AI วินิจฉัย</div>
    </div>
  );
};

type Cap = { text: string; startMs: number; endMs: number };
const Subtitles: React.FC = () => {
  const [caps, setCaps] = useState<Cap[]>([]);
  const [h] = useState(() => delayRender("subtitles"));
  useEffect(() => {
    fetch(staticFile("subtitles.srt")).then((r) => r.text()).then((s) => { setCaps(parseSrt({ input: s }).captions); continueRender(h); }).catch(() => continueRender(h));
  }, [h]);
  const ms = (useCurrentFrame() / FPS) * 1000;
  const c = caps.find((x) => ms >= x.startMs && ms < x.endMs);
  if (!c) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 34, display: "flex", justifyContent: "center" }}>
      <div style={{ fontFamily: MITR, fontSize: 40, lineHeight: 1.3, textAlign: "center", color: "#fff", background: "rgba(15,23,42,.82)", padding: "8px 30px", borderRadius: 14, maxWidth: 1700 }}>{c.text.replace(/\n/g, " ")}</div>
    </div>
  );
};

export const TrackNCD: React.FC = () => (
  <AbsoluteFill style={{ background: C.tint }}>
    <Sequence from={0} durationInFrames={6 * FPS}><SceneProblem /></Sequence>
    <Sequence from={6 * FPS} durationInFrames={6 * FPS}><SceneName /></Sequence>
    <Sequence from={12 * FPS} durationInFrames={40 * FPS}><BrowserFrame /></Sequence>
    <Sequence from={52 * FPS} durationInFrames={4 * FPS}><SceneResult /></Sequence>
    <Sequence from={56 * FPS} durationInFrames={6 * FPS}><SceneClose /></Sequence>
    <Sequence from={12 * FPS} durationInFrames={40 * FPS}><OnScreenText /></Sequence>
    <Sequence from={28 * FPS} durationInFrames={12 * FPS}><AiBadge /></Sequence>
    <Subtitles />
    <Audio src={staticFile("voice.mp3")} />
    <Audio src={staticFile("music.mp3")} volume={0.14} />
  </AbsoluteFill>
);
