import "dotenv/config";
import express from "express";
import { countNcdGroups } from "./repositories/ncdGroups.repository";

const app = express();
const port = process.env.PORT ?? 8080;

/**
 * พิสูจน์ connectivity ของ backend <-> Cloud Firestore แบบ end-to-end
 * (เฟสนี้ยังไม่มี route ของ operation OP-01–OP-14 ใดๆ — ดู
 * C:\Users\patch\.claude\plans\mighty-honking-quiche.md ขอบเขตของเฟสนี้)
 */
app.get("/health", async (_req, res) => {
  try {
    const ncdGroupCount = await countNcdGroups();
    res.json({ status: "ok", firestore: "connected", ncdGroupCount });
  } catch (error) {
    res.status(500).json({
      status: "error",
      firestore: "disconnected",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

app.listen(port, () => {
  console.log(`track-ncd backend listening on port ${port}`);
});
