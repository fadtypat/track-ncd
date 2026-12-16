import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, MITR } from "./brand";

const fps = 30;
const Fade: React.FC<{ dur: number; children: React.ReactNode }> = ({ dur, children }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 8, dur - 8, dur], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};
const Bg: React.FC = () => (
  <AbsoluteFill style={{ background: `linear-gradient(135deg, ${C.tint} 0%, #FFFFFF 70%)` }}>
    <Img src={staticFile("assets/bg-shapes.png")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.55 }} />
  </AbsoluteFill>
);
const useIn = (delay = 0, damping = 18) => {
  const f = useCurrentFrame();
  return spring({ frame: f - delay, fps, config: { damping } });
};
const Rise: React.FC<{ delay?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ delay = 0, children, style }) => {
  const s = useIn(delay);
  return <div style={{ opacity: s, transform: `translateY(${(1 - s) * 40}px)`, ...style }}>{children}</div>;
};
const Float: React.FC<{ src: string; w: number; style?: React.CSSProperties; delay?: number }> = ({ src, w, style, delay = 6 }) => {
  const f = useCurrentFrame();
  const s = useIn(delay, 16);
  return <Img src={staticFile(src)} style={{ position: "absolute", width: w, opacity: s, transform: `translateY(${(1 - s) * 60 + Math.sin(f / 18) * 8}px)`, ...style }} />;
};
const base: React.CSSProperties = { fontFamily: MITR, color: C.ink };

/** 0–6 ปัญหา */
export const SceneProblem: React.FC = () => {
  const f = useCurrentFrame();
  const n = Math.round(interpolate(f, [6, 40], [0, 5], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <Fade dur={6 * fps}>
      <Bg />
      <Rise style={{ position: "absolute", left: 130, top: 130, ...base, fontSize: 40, color: C.primary, fontWeight: 500 }}>ปัญหา</Rise>
      <div style={{ position: "absolute", left: 130, top: 200, ...base, display: "flex", alignItems: "baseline", gap: 28 }}>
        <span style={{ fontSize: 340, lineHeight: 1, fontWeight: 600, color: C.navy }}>{n}</span>
        <Rise delay={10}><span style={{ fontSize: 120, fontWeight: 500, color: C.primary }}>นาที</span></Rise>
      </div>
      <Rise delay={14} style={{ position: "absolute", left: 130, top: 590, ...base, fontSize: 72, fontWeight: 500 }}>ต่อคน</Rise>
      <Rise delay={24} style={{ position: "absolute", left: 130, top: 700, ...base, fontSize: 60, fontWeight: 400, color: C.muted }}>
        ราว 3 นาทีดู lab <span style={{ color: C.accent, fontWeight: 600 }}>(ประมาณ)</span>
      </Rise>
      <Rise delay={34} style={{ position: "absolute", left: 130, top: 800, ...base, fontSize: 32, color: C.muted }}>(ประมาณการของพยาบาล ยังไม่ได้จับเวลา)</Rise>
      <Float src="assets/02-problem.png" w={900} style={{ right: 90, top: 220 }} />
    </Fade>
  );
};

/** 6–12 ชื่อแอปและผู้ใช้ */
export const SceneName: React.FC = () => (
  <Fade dur={6 * fps}>
    <Bg />
    <Rise style={{ position: "absolute", left: 130, top: 290, ...base, fontSize: 150, fontWeight: 600, color: C.primary }}>Track NCD</Rise>
    <Rise delay={12} style={{ position: "absolute", left: 130, top: 520, ...base, fontSize: 60, fontWeight: 500, color: C.navy }}>ช่วยพยาบาลและแพทย์งาน NCD</Rise>
    <div style={{ position: "absolute", left: 130, top: 660, display: "flex", gap: 24 }}>
      {["พยาบาล", "แพทย์"].map((t, i) => (
        <Rise key={t} delay={26 + i * 8}>
          <div style={{ ...base, fontSize: 44, padding: "12px 40px", borderRadius: 999, background: C.primary, color: "#fff" }}>{t}</div>
        </Rise>
      ))}
    </div>
    <Float src="assets/01-hero.png" w={700} style={{ right: 90, top: 150 }} />
  </Fade>
);

/** 52–56 ก่อน–หลัง */
export const SceneResult: React.FC = () => {
  const f = useCurrentFrame();
  const n = Math.round(interpolate(f, [6, 30], [0, 5], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const sa = useIn(40, 16);
  return (
    <Fade dur={4 * fps}>
      <Bg />
      <Rise style={{ position: "absolute", left: 130, top: 90, ...base, fontSize: 48, color: C.primary }}>ผลก่อน–หลัง</Rise>
      <Rise delay={4} style={{ position: "absolute", left: 130, top: 220, width: 740, height: 480, ...base, background: "#fff", borderRadius: 32, borderLeft: `14px solid ${C.primary}`, boxShadow: "0 20px 50px rgba(15,23,42,.12)", padding: "36px 50px", boxSizing: "border-box" }}>
        <div style={{ fontSize: 44, color: C.primary }}>ก่อน</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginTop: 20 }}>
          <span style={{ fontSize: 220, lineHeight: 1, fontWeight: 600, color: C.navy }}>{n}</span>
          <span style={{ fontSize: 64 }}>นาที/คน</span>
        </div>
      </Rise>
      <div style={{ position: "absolute", left: 900, top: 420, ...base, fontSize: 110, color: C.muted, opacity: sa }}>→</div>
      <div style={{ position: "absolute", left: 1050, top: 220, width: 740, height: 480, ...base, background: "#fff", borderRadius: 32, borderLeft: `14px solid ${C.accent}`, boxShadow: "0 20px 50px rgba(15,23,42,.12)", padding: "36px 50px", boxSizing: "border-box", opacity: sa, transform: `translateY(${(1 - sa) * 40}px)` }}>
        <div style={{ fontSize: 44, color: C.accentText }}>หลัง</div>
        <div style={{ fontSize: 130, fontWeight: 600, color: C.navy, marginTop: 40 }}>วัดภายหลัง</div>
        <div style={{ fontSize: 44, color: C.muted, marginTop: 10 }}>ยังไม่มีผล</div>
      </div>
      <Rise delay={20} style={{ position: "absolute", left: 130, top: 780, ...base, fontSize: 34, color: C.muted }}>ตัวเลขก่อนใช้ระบบ: เฉลี่ยจากผู้พัฒนา · แผนวัดสัปดาห์ที่ 3 ม.ค. 2570</Rise>
    </Fade>
  );
};

/** 56–62 ปิด */
export const SceneClose: React.FC = () => (
  <Fade dur={6 * fps}>
    <Bg />
    <Rise style={{ position: "absolute", left: 130, top: 120, ...base, fontSize: 130, fontWeight: 600, color: C.primary }}>Track NCD</Rise>
    <Rise delay={8} style={{ position: "absolute", left: 130, top: 300, width: 1150, ...base, fontSize: 50, lineHeight: 1.35, color: C.navy }}>
      ขอเชื่อม HOSXP แบบอ่านอย่างเดียว<br />เพื่อพิสูจน์การลดเวลาคัดกรองและลดแออัดจริง
    </Rise>
    <Rise delay={22} style={{ position: "absolute", left: 130, top: 640 }}>
      <div style={{ ...base, display: "inline-block", fontSize: 40, padding: "16px 36px", borderRadius: 18, background: "#fff", border: `3px solid ${C.primary}`, color: C.primary }}>https://trackncd.doisakethospital.go.th/</div>
    </Rise>
    <Rise delay={30} style={{ position: "absolute", left: 130, top: 760, ...base, fontSize: 30, color: C.muted }}>โดเมนนี้ใช้ทดสอบระบบข้อมูลจำลอง</Rise>
    <Float src="assets/06-next.png" w={640} style={{ right: 100, top: 110 }} />
    <Rise delay={16} style={{ position: "absolute", right: 200, top: 520 }}>
      <Img src={staticFile("assets/qr.svg")} style={{ width: 300, height: 300, borderRadius: 16, background: "#fff", padding: 10, boxShadow: "0 12px 30px rgba(15,23,42,.15)" }} />
    </Rise>
  </Fade>
);
