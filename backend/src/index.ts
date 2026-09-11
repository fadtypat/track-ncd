import "dotenv/config";
import express from "express";
import { countNcdGroups } from "./repositories/ncdGroups.repository";
import { listPatientsBasic, getPatientDetail } from "./repositories/hosxpPatients.repository";
import { analyzeVisitComplicationRisk } from "./services/complicationRiskAnalysis.service";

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
 * รายชื่อผู้ป่วยพื้นฐานจาก hosxpPatients (mock data ที่ import จาก trackncd.sql) — ไม่มี risk
 * score/badge ในรายการนี้ (ต้องเรียก OP-07 ต่อ visit ที่สนใจแยกทีละรายการ ดู
 * GET /patients/:hn/visits/:vn/risk-assessment ด้านล่าง)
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
 * OP-06 ดึงประวัติ visit และผล lab 3 รายการล่าสุด (visit-history-lab-trend.md)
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

/**
 * OP-07 วิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit
 * (docs/02-design/02-technical/detailed-design/complication-risk-analysis.md) — ใช้เฉพาะ
 * ClinicalCriteria สถานะ "certified" เท่านั้น (NFR-04); ไม่มีเกณฑ์ที่เกี่ยวข้อง = รายการผลว่างเปล่า
 * ไม่ใช่ error state ตามที่ api-spec.md ระบุไว้
 */
app.get("/patients/:hn/visits/:vn/risk-assessment", async (req, res) => {
  try {
    const results = await analyzeVisitComplicationRisk(req.params.hn, req.params.vn);
    if (results === null) {
      res.status(404).json({
        status: "error",
        message: `ไม่พบ visit ${req.params.vn} ของผู้ป่วย HN ${req.params.hn}`,
      });
      return;
    }
    res.json({ results });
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
