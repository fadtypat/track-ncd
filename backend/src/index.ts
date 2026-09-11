import "dotenv/config";
import express from "express";
import { countNcdGroups, listNcdGroups } from "./repositories/ncdGroups.repository";
import { listPatientsBasic, getPatientDetail } from "./repositories/hosxpPatients.repository";
import { analyzeVisitComplicationRisk } from "./services/complicationRiskAnalysis.service";
import { listCriteria } from "./repositories/clinicalCriteria.repository";
import {
  upsertCriteria,
  reviewCriteria,
  ValidationError,
} from "./services/clinicalCriteriaManagement.service";

const app = express();
const port = process.env.PORT ?? 8080;
app.use(express.json());

// อนุญาตให้ prototype (static server คนละ origin) เรียก endpoint read-only เหล่านี้ได้ระหว่างพัฒนา
// (ยังไม่มี OP-04 ตรวจสอบสิทธิ์จริงในเฟสนี้ — ข้อมูลเป็น mock ที่ anonymize แล้วเท่านั้น)
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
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

/**
 * รายการกลุ่มโรค NCDs ทั้ง 6 กลุ่ม (lookup คงที่) — ไม่มีรหัส operation แยกใน api-spec.md
 * (ClinicalCriteria อ้างอิงแค่ ncdGroupId ไม่ denormalize ชื่อ/ICD-10 range เข้าไป) client
 * ที่ต้องแสดงชื่อกลุ่มโรค/ช่วง ICD-10 คู่กับเกณฑ์ (เช่น criteria-review.html) จึงต้องดึงแยก
 */
app.get("/ncd-groups", async (_req, res) => {
  try {
    const groups = await listNcdGroups();
    res.json({ groups });
  } catch (error) {
    res.status(500).json({
      status: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * OP-08 ดึงรายการเกณฑ์ทางคลินิกเพื่อทบทวน (clinical-risk-criteria.md) — ทุกสถานะ, กรองได้ผ่าน
 * query string เป็นแค่ตัวกรองผลลัพธ์เท่านั้น ไม่มีเงื่อนไขพิเศษอื่น
 */
app.get("/clinical-criteria", async (req, res) => {
  try {
    let criteria = await listCriteria();
    const { ncdGroupId, status } = req.query;
    if (typeof ncdGroupId === "string") {
      criteria = criteria.filter((c) => c.ncdGroupId === ncdGroupId);
    }
    if (typeof status === "string") {
      criteria = criteria.filter((c) => c.certificationStatus === status);
    }
    res.json({ criteria });
  } catch (error) {
    res.status(500).json({
      status: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * OP-09 กำหนดเกณฑ์ทางคลินิกใหม่ — สถานะการรับรองตั้งเป็น "pending" เสมอ
 */
app.post("/clinical-criteria", async (req, res) => {
  try {
    const criteria = await upsertCriteria(null, req.body);
    res.status(201).json(criteria);
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(400).json({ status: "error", message: error.message });
      return;
    }
    res.status(500).json({
      status: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * OP-09 ปรับปรุงเกณฑ์ทางคลินิกเดิม — รีเซ็ตสถานะการรับรองเป็น "pending" เสมอ ไม่ว่าก่อนหน้าจะเป็น
 * สถานะใด (ไม่มีทางลัดคงสถานะ "certified" ไว้จาก operation นี้)
 */
app.put("/clinical-criteria/:id", async (req, res) => {
  try {
    const criteria = await upsertCriteria(req.params.id, req.body);
    res.json(criteria);
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(error.message.startsWith("ไม่พบ") ? 404 : 400).json({
        status: "error",
        message: error.message,
      });
      return;
    }
    res.status(500).json({
      status: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * OP-10 รับรองเกณฑ์ทางคลินิก — ผ่าน: certified + ผู้รับรอง + เวลาที่รับรอง;
 * ไม่ผ่าน: สถานะยังคง pending ต้องมี "feedback" เสมอ (ไม่ persist — ส่งกลับให้ client แสดงเท่านั้น)
 */
app.post("/clinical-criteria/:id/review", async (req, res) => {
  try {
    const { reviewResult, feedback, certifiedByUserId } = req.body;
    if (reviewResult !== "pass" && reviewResult !== "fail") {
      res.status(400).json({ status: "error", message: '"reviewResult" ต้องเป็น "pass" หรือ "fail"' });
      return;
    }
    const result = await reviewCriteria(req.params.id, reviewResult, feedback ?? null, certifiedByUserId ?? null);
    res.json(result);
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(error.message.startsWith("ไม่พบ") ? 404 : 400).json({
        status: "error",
        message: error.message,
      });
      return;
    }
    res.status(500).json({
      status: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

app.listen(port, () => {
  console.log(`track-ncd backend listening on port ${port}`);
});
