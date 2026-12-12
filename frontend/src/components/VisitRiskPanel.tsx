import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { NcdGroup, RiskAssessmentResult } from "../api/types";
import { Icon } from "./Icon";

const OPERATOR_SYMBOL: Record<RiskAssessmentResult["comparisonOperator"], string> = {
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
};

// เรียงให้ "เสี่ยง" ขึ้นก่อน แล้วตามด้วย "ข้อมูลไม่เพียงพอ" และ "ไม่เข้าเกณฑ์" (FR-09/FR-15)
const STATUS_ORDER: Record<RiskAssessmentResult["status"], number> = {
  at_risk: 0,
  insufficient_data: 1,
  not_at_risk: 2,
};

const STATUS_CLASS: Record<RiskAssessmentResult["status"], string> = {
  at_risk: "at-risk",
  not_at_risk: "not-at-risk",
  insufficient_data: "insufficient",
};

const STATUS_LABEL: Record<RiskAssessmentResult["status"], string> = {
  at_risk: "เสี่ยง",
  not_at_risk: "ไม่เข้าเกณฑ์",
  insufficient_data: "ข้อมูลไม่เพียงพอ",
};

interface Props {
  hn: string;
  vn: string;
  token: string;
  ncdGroups: NcdGroup[];
}

/**
 * ผลวิเคราะห์ความเสี่ยงโรคแทรกซ้อนของ visit ที่เลือก (FR-08/FR-09/FR-15) จากเกณฑ์ทางคลินิกที่ "รับรองแล้ว"
 * เท่านั้น (NFR-04) — เกณฑ์ที่ผู้ใช้จัดการในหน้า "เกณฑ์ทางคลินิก" มีผลที่นี่
 */
export function VisitRiskPanel({ hn, vn, token, ncdGroups }: Props) {
  const [results, setResults] = useState<RiskAssessmentResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResults(null);
    setError(null);
    api
      .getVisitRiskAssessment(hn, vn, token)
      .then((res) => !cancelled && setResults(res.results))
      .catch((err) => !cancelled && setError(err instanceof ApiError ? err.message : "วิเคราะห์ความเสี่ยงโรคแทรกซ้อนไม่สำเร็จ"));
    return () => {
      cancelled = true;
    };
  }, [hn, vn, token]);

  const groupName = (id: string) => ncdGroups.find((g) => g.id === id)?.name ?? id;
  const sorted = results ? [...results].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]) : [];

  return (
    <div className="card" style={{ marginBottom: "var(--sp-5)" }}>
      <h2 className="text-h1">ความเสี่ยงโรคแทรกซ้อนตามเกณฑ์ทางคลินิก</h2>
      <p className="text-muted" style={{ marginTop: 0 }}>
        วิเคราะห์จาก visit ที่เลือกด้านบน โดยใช้เฉพาะเกณฑ์ที่ได้รับการรับรองแล้ว
      </p>
      {error ? (
        <div className="status-banner error">{error}</div>
      ) : !results ? (
        <p className="text-muted">กำลังวิเคราะห์...</p>
      ) : sorted.length === 0 ? (
        <p className="empty-state">ไม่มีเกณฑ์ที่รับรองแล้วที่ตรงกับกลุ่มโรคของ visit นี้</p>
      ) : (
        sorted.map((r) => (
          <div key={r.criteriaId} className={`risk-result ${STATUS_CLASS[r.status]}`}>
            <div className="rr-head">
              <span className="rr-title">
                {r.status === "at_risk" && <Icon name="alert" size={14} />}{" "}
                {r.status === "at_risk" && r.relatedComplicationName ? r.relatedComplicationName : groupName(r.ncdGroupId)}
              </span>
              <span className="badge badge-neutral">{STATUS_LABEL[r.status]}</span>
            </div>
            <p className="rr-detail">
              {groupName(r.ncdGroupId)} · เกณฑ์ {r.labParameter} {OPERATOR_SYMBOL[r.comparisonOperator]} {r.thresholdValue} {r.unit}
              {r.status === "at_risk" && r.causingLabValue !== null && (
                <> — ค่าที่พบ <strong>{r.causingLabValue} {r.unit}</strong></>
              )}
              {r.status === "insufficient_data" && <> — visit นี้ไม่มีผล lab ที่เกณฑ์นี้ต้องการ จึงสรุปไม่ได้</>}
            </p>
          </div>
        ))
      )}
    </div>
  );
}
