import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import type { PatientAccessGrant } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { formatTimestamp } from "../lib/formatTimestamp";

export function AccessManagementPage() {
  const { auth, logout } = useAuth();
  const [grants, setGrants] = useState<PatientAccessGrant[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [granteeEmail, setGranteeEmail] = useState("");
  const [patientHN, setPatientHN] = useState("");
  const [scope, setScope] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editScope, setEditScope] = useState("");
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    if (!auth) return;
    setLoading(true);
    setError(null);
    try {
      const { grants: list } = await api.listAccessGrants(auth.idToken);
      setGrants(list);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      setError(err instanceof ApiError ? err.message : "โหลดรายการสิทธิ์เข้าถึงไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function displayUser(uid: string): string {
    if (auth && uid === auth.userId) return `${auth.email} (คุณ)`;
    return uid;
  }

  async function submitCreate(event: FormEvent) {
    event.preventDefault();
    if (!auth) return;
    setFormError(null);
    setFormSaving(true);
    try {
      await api.createAccessGrant(auth.idToken, { granteeEmail: granteeEmail.trim(), patientHN: patientHN.trim(), scope: scope.trim() });
      setGranteeEmail("");
      setPatientHN("");
      setScope("");
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "มอบสิทธิ์ไม่สำเร็จ");
    } finally {
      setFormSaving(false);
    }
  }

  function startEdit(grant: PatientAccessGrant) {
    setEditingId(grant.id);
    setEditScope(grant.scope);
    setRowError((prev) => ({ ...prev, [grant.id]: "" }));
  }

  async function saveEdit(grant: PatientAccessGrant) {
    if (!auth) return;
    setBusyId(grant.id);
    setRowError((prev) => ({ ...prev, [grant.id]: "" }));
    try {
      await api.updateAccessGrantScope(auth.idToken, grant.id, editScope.trim());
      setEditingId(null);
      await load();
    } catch (err) {
      setRowError((prev) => ({ ...prev, [grant.id]: err instanceof ApiError ? err.message : "ปรับปรุงขอบเขตสิทธิ์ไม่สำเร็จ" }));
    } finally {
      setBusyId(null);
    }
  }

  async function confirmRevoke(grant: PatientAccessGrant) {
    if (!auth) return;
    setBusyId(grant.id);
    setRowError((prev) => ({ ...prev, [grant.id]: "" }));
    try {
      await api.revokeAccessGrant(auth.idToken, grant.id);
      setConfirmRevokeId(null);
      await load();
    } catch (err) {
      setRowError((prev) => ({ ...prev, [grant.id]: err instanceof ApiError ? err.message : "เพิกถอนสิทธิ์ไม่สำเร็จ" }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="card">
        <h1 className="text-h1">จัดการสิทธิ์เข้าถึงข้อมูลผู้ป่วย</h1>
        <p className="section-desc" style={{ margin: 0 }}>
          มอบ/ปรับปรุง/เพิกถอนสิทธิ์เข้าถึงข้อมูลผู้ป่วยรายบุคคลระหว่างเพื่อนร่วมงาน (self-service — ไม่ใช่เงื่อนไขบังคับ
          ในการเปิดดูข้อมูลผู้ป่วยอีกต่อไป ดู feature-list § 6/9)
        </p>

        <form className="card subcard" style={{ marginTop: "var(--sp-4)" }} onSubmit={submitCreate}>
          <h3 className="text-h2">มอบสิทธิ์ใหม่</h3>
          {formError && <div className="status-banner error">{formError}</div>}
          <div className="form-grid">
            <div className="field">
              <label className="field-label">ผู้ใช้ที่จะรับสิทธิ์ (email)</label>
              <input
                className="input"
                type="email"
                required
                value={granteeEmail}
                onChange={(e) => setGranteeEmail(e.target.value)}
                placeholder="nurse.malee@ncdclinic.local"
              />
            </div>
            <div className="field">
              <label className="field-label">HN ผู้ป่วย</label>
              <input className="input" required value={patientHN} onChange={(e) => setPatientHN(e.target.value)} placeholder="5084269" />
            </div>
            <div className="field">
              <label className="field-label">ขอบเขตสิทธิ์</label>
              <input
                className="input"
                required
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                placeholder="เช่น คลินิก NCD อายุรกรรม"
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" disabled={formSaving} style={{ marginTop: "var(--sp-3)" }}>
            {formSaving ? "กำลังมอบสิทธิ์..." : "มอบสิทธิ์"}
          </button>
        </form>

        {error && (
          <div className="status-banner error" style={{ marginTop: "var(--sp-4)" }}>
            {error}{" "}
            <button type="button" className="btn btn-sm btn-secondary" onClick={load} style={{ marginLeft: "8px" }}>
              ลองใหม่
            </button>
          </div>
        )}

        {loading && !error && <p className="text-muted">กำลังโหลด...</p>}

        {!loading && !error && grants && grants.length === 0 && <p className="empty-state">ยังไม่มีสิทธิ์เข้าถึงผู้ป่วยที่มอบไว้</p>}

        {!loading && !error && grants && grants.length > 0 && (
          <div style={{ marginTop: "var(--sp-4)" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>HN ผู้ป่วย</th>
                  <th>ผู้รับสิทธิ์</th>
                  <th>ผู้มอบสิทธิ์</th>
                  <th>ขอบเขตสิทธิ์</th>
                  <th>สถานะ</th>
                  <th>มอบเมื่อ</th>
                  <th>การจัดการ</th>
                </tr>
              </thead>
              <tbody>
                {grants.map((grant) => (
                  <tr key={grant.id}>
                    <td>{grant.patientHN}</td>
                    <td>{displayUser(grant.granteeUserId)}</td>
                    <td>{displayUser(grant.grantorUserId)}</td>
                    <td>
                      {editingId === grant.id ? (
                        <input className="input" value={editScope} onChange={(e) => setEditScope(e.target.value)} />
                      ) : (
                        grant.scope
                      )}
                    </td>
                    <td>
                      <span className={`status-pill ${grant.status === "active" ? "approved" : "revoked"}`}>
                        {grant.status === "active" ? "มีผลใช้งาน" : "ถูกเพิกถอน"}
                      </span>
                    </td>
                    <td>
                      <span className="text-muted">{formatTimestamp(grant.grantedAt)}</span>
                    </td>
                    <td>
                      {rowError[grant.id] && <div className="status-banner error">{rowError[grant.id]}</div>}
                      {grant.status === "revoked" ? (
                        <span className="text-muted">-</span>
                      ) : editingId === grant.id ? (
                        <div className="row-actions">
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => saveEdit(grant)} disabled={busyId === grant.id}>
                            บันทึก
                          </button>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>
                            ยกเลิก
                          </button>
                        </div>
                      ) : confirmRevokeId === grant.id ? (
                        <div className="row-actions">
                          <span className="text-muted">เพิกถอนแล้วย้อนกลับไม่ได้ ยืนยัน?</span>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => confirmRevoke(grant)}
                            disabled={busyId === grant.id}
                          >
                            ยืนยันเพิกถอน
                          </button>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmRevokeId(null)}>
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <div className="row-actions">
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => startEdit(grant)}>
                            แก้ไขขอบเขต
                          </button>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmRevokeId(grant.id)}>
                            เพิกถอน
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
