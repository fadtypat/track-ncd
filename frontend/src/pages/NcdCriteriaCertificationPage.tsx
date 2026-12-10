import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { NcdCriteriaSetSummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";

const COUNT_LABEL: Record<keyof NcdCriteriaSetSummary["counts"], string> = {
  trafficLightBands: "แถบสีปิงปองจราจร",
  complications: "ภาวะแทรกซ้อน",
  organRiskRules: "กฎความเสี่ยงรายระบบ",
  overallRiskLevels: "ระดับความเสี่ยงรวม",
  controlTargets: "เป้าหมายการควบคุม",
  careGaps: "ช่องว่างการดูแล",
};

/** หน้ารับรองชุดเกณฑ์ ncd_* (draft -> certified) — เฉพาะผู้ดูแลระบบ (admin) ที่กดรับรองได้ */
export function NcdCriteriaCertificationPage() {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();
  const [sets, setSets] = useState<NcdCriteriaSetSummary[] | null>(null);
  const [canCertify, setCanCertify] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<Record<number, boolean>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rowError, setRowError] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    if (!auth) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.listNcdCriteriaSets(auth.idToken);
      setSets(res.sets);
      setCanCertify(res.canCertify);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        navigate("/login", { replace: true });
        return;
      }
      setError(err instanceof ApiError ? err.message : "โหลดชุดเกณฑ์ไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function certify(set: NcdCriteriaSetSummary) {
    if (!auth) return;
    setBusyId(set.id);
    setRowError((p) => ({ ...p, [set.id]: "" }));
    setNotice(null);
    try {
      await api.certifyNcdCriteriaSet(auth.idToken, set.id);
      setNotice(`รับรองชุดเกณฑ์ ${set.code} เรียบร้อยแล้ว`);
      await load();
    } catch (err) {
      setRowError((p) => ({ ...p, [set.id]: err instanceof ApiError ? err.message : "รับรองชุดเกณฑ์ไม่สำเร็จ" }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="card-title-row" style={{ marginBottom: "var(--sp-5)" }}>
        <div>
          <h1 className="text-h1">รับรองชุดเกณฑ์ความเสี่ยง NCDs</h1>
          <p className="section-desc" style={{ margin: 0 }}>
            ชุดเกณฑ์ที่ยังเป็นฉบับร่างใช้ได้เพื่อทดลองเท่านั้น เมื่อทีมแพทย์รับรองแล้วให้ผู้ดูแลระบบบันทึกการรับรองที่นี่
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={load} disabled={loading}>
          รีเฟรช
        </button>
      </div>

      {notice && <div className="status-banner success">{notice}</div>}
      {error && <div className="status-banner error">{error}</div>}
      {loading && !error && <p className="text-muted">กำลังโหลด...</p>}
      {!loading && sets?.length === 0 && <p className="empty-state">ยังไม่มีชุดเกณฑ์ในระบบ</p>}

      {sets?.map((set) => (
        <div className="card" key={set.id} style={{ marginBottom: "var(--sp-5)" }}>
          <div className="card-title-row">
            <div>
              <h2 className="text-h2" style={{ margin: 0 }}>
                {set.name}
              </h2>
              <div className="text-muted">รหัสชุด {set.code}</div>
            </div>
            <span className={set.status === "certified" ? "status-pill approved" : "status-pill pending"}>
              {set.status === "certified" ? "รับรองแล้ว" : "ฉบับร่าง"}
            </span>
          </div>

          {set.status === "certified" && (
            <p className="text-muted" style={{ marginTop: "var(--sp-2)" }}>
              รับรองโดย {set.certifiedByName ?? set.certifiedByUserId ?? "-"} เมื่อ {set.certifiedAt ?? "-"}
            </p>
          )}

          <div className="kv-row">
            <span>เนื้อหาในชุดเกณฑ์</span>
            <span>
              {(Object.keys(COUNT_LABEL) as (keyof typeof COUNT_LABEL)[])
                .map((k) => `${COUNT_LABEL[k]} ${set.counts[k]}`)
                .join(" · ")}
            </span>
          </div>
          {set.sourceNote && (
            <div className="kv-row">
              <span>ที่มา</span>
              <span>{set.sourceNote}</span>
            </div>
          )}
          {set.sourceUrl && (
            <div className="kv-row">
              <span>ลิงก์ต้นฉบับ</span>
              <span>
                <a href={set.sourceUrl} target="_blank" rel="noreferrer">
                  {set.sourceUrl}
                </a>
              </span>
            </div>
          )}
          {set.notes.length > 0 && (
            <details style={{ marginTop: "var(--sp-3)" }}>
              <summary>หมายเหตุของชุดเกณฑ์ ({set.notes.length})</summary>
              <ul>
                {set.notes.map((n, i) => (
                  <li key={i}>{n.noteTh}</li>
                ))}
              </ul>
            </details>
          )}

          {set.status === "draft" && (
            <div style={{ marginTop: "var(--sp-4)" }}>
              {canCertify ? (
                <>
                  <label style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}>
                    <input
                      type="checkbox"
                      checked={!!confirmed[set.id]}
                      onChange={(e) => setConfirmed((p) => ({ ...p, [set.id]: e.target.checked }))}
                    />
                    <span>
                      ข้าพเจ้ายืนยันว่าทีมแพทย์ได้ตรวจสอบและรับรองชุดเกณฑ์นี้แล้ว
                      หลังรับรอง ระบบจะไม่แสดงป้าย “ฉบับร่าง” บนผลประเมินความเสี่ยงของผู้ป่วย
                    </span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ marginTop: "var(--sp-3)" }}
                    disabled={!confirmed[set.id] || busyId === set.id}
                    onClick={() => certify(set)}
                  >
                    {busyId === set.id ? "กำลังบันทึก..." : "รับรองชุดเกณฑ์นี้"}
                  </button>
                </>
              ) : (
                <p className="text-muted">เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่รับรองชุดเกณฑ์ได้</p>
              )}
              {rowError[set.id] && <div className="status-banner error" style={{ marginTop: "var(--sp-3)" }}>{rowError[set.id]}</div>}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
