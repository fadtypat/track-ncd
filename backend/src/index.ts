import "dotenv/config";
import express from "express";
import { countNcdGroups } from "./repositories/ncdGroups.repository";
import { listPatientsBasic, getPatientDetail } from "./repositories/hosxpPatients.repository";

const app = express();
const port = process.env.PORT ?? 8080;

// อนุญาตให้ prototype (static server คนละ origin) เรียก endpoint read-only เหล่านี้ได้ระหว่างพัฒนา
// (ยังไม่มี OP-04 ตรวจสอบสิทธิ์จริงในเฟสนี้ — ข้อมูลเป็น mock ที่ anonymize แล้วเท่านั้น)
app.use((_req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET");
  next();
});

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

/**
 * รายชื่อผู้ป่วยพื้นฐานจาก hosxpPatients (mock data ที่ import จาก trackncd.sql) — ยังไม่มี
 * risk score/badge เพราะ OP-06 (complication-risk-analysis) ยังไม่ implement ในเฟสนี้
 */
app.get("/patients", async (_req, res) => {
  try {
    const patients = await listPatientsBasic();
    res.json({ patients });
  } catch (error) {
    res.status(500).json({
      status: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * รายละเอียดผู้ป่วย 1 คน (visit ล่าสุด 3 รายการ + ผลแล็บ) — ยังไม่มี risk score/badge
 * เพราะ OP-06 (complication-risk-analysis) ยังไม่ implement ในเฟสนี้
 */
app.get("/patients/:hn", async (req, res) => {
  try {
    const patient = await getPatientDetail(req.params.hn);
    if (!patient) {
      res.status(404).json({ status: "error", message: `ไม่พบผู้ป่วย HN ${req.params.hn}` });
      return;
    }
    res.json(patient);
  } catch (error) {
    res.status(500).json({
      status: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

app.listen(port, () => {
  console.log(`track-ncd backend listening on port ${port}`);
});
