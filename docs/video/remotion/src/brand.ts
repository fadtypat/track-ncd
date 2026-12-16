import { loadFont } from "@remotion/google-fonts/Mitr";

// สีแบรนด์เดียวกับ Design System / สไลด์ (docs/02-design/DESIGN.md)
export const C = {
  primary: "#0F766E",
  primaryActive: "#0D9488",
  tint: "#F0FDFA",
  navy: "#1B1E3C",
  accent: "#F59E0B",
  accentText: "#78350F",
  ink: "#0F172A",
  muted: "#475569",
};
export const { fontFamily: MITR } = loadFont("normal", { weights: ["400", "500", "600"], subsets: ["thai", "latin"] });
