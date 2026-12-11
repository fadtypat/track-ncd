import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { PendingAccount, UserRole } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "../components/Icon";

export function AdminAccountApprovalPage() {
  const { auth, logout } = useAuth();
  const [accounts, setAccounts] = useState<PendingAccount[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [roleChoice, setRoleChoice] = useState<Record<string, UserRole>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    if (!auth) return;
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const { accounts: list } = await api.listPendingAccounts(auth.idToken);
      setAccounts(list);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        return;
      }
      if (err instanceof ApiError && err.status === 403) {
        setForbidden(true);
        return;
      }
      setError(err instanceof ApiError ? err.message : "โหลดรายการบัญชีที่รอการอนุมัติไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function approve(account: PendingAccount) {
    if (!auth) return;
    setBusyId(account.id);
    setRowError((prev) => ({ ...prev, [account.id]: "" }));
    try {
      await api.decideAccount(auth.idToken, account.id, {
        decision: "approved",
        userRole: roleChoice[account.id] ?? "clinician",
        reviewedByUserId: auth.userId,
      });
      await load();
    } catch (err) {
      setRowError((prev) => ({
        ...prev,
        [account.id]: err instanceof ApiError ? err.message : "อนุมัติบัญชีไม่สำเร็จ",
      }));
    } finally {
      setBusyId(null);
    }
  }

  async function submitReject(account: PendingAccount) {
    if (!rejectReason.trim()) {
      setRowError((prev) => ({ ...prev, [account.id]: 'ต้องระบุ "เหตุผลการปฏิเสธ"' }));
      return;
    }
    if (!auth) return;
    setBusyId(account.id);
    setRowError((prev) => ({ ...prev, [account.id]: "" }));
    try {
      await api.decideAccount(auth.idToken, account.id, {
        decision: "rejected",
        rejectionReason: rejectReason.trim(),
        reviewedByUserId: auth.userId,
      });
      setRejectingId(null);
      setRejectReason("");
      await load();
    } catch (err) {
      setRowError((prev) => ({
        ...prev,
        [account.id]: err instanceof ApiError ? err.message : "ปฏิเสธบัญชีไม่สำเร็จ",
      }));
    } finally {
      setBusyId(null);
    }
  }

  if (forbidden) {
    return (
      <div className="denied-wrap">
        <div className="denied-icon"><Icon name="ban" size={48} /></div>
        <h1 className="text-h1">เฉพาะผู้ดูแลระบบ (admin) เท่านั้น</h1>
        <p className="section-desc">บัญชีของคุณไม่มีบทบาทผู้ดูแลระบบ จึงไม่สามารถอนุมัติ/ปฏิเสธบัญชีผู้สมัครได้</p>
      </div>
    );
  }

  return (
    <div>
      <div className="card">
        <div className="card-title-row">
          <div>
            <h1 className="text-h1">อนุมัติบัญชีผู้สมัครใหม่</h1>
            <p className="section-desc" style={{ margin: 0 }}>
              บัญชีที่สมัครด้วย Email/Password ต้องรอผู้ดูแลระบบอนุมัติก่อนจึงจะเข้าสู่ระบบได้ (FR-19)
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={load} disabled={loading}>
            รีเฟรช
          </button>
        </div>

        {error && (
          <div className="status-banner error" style={{ marginTop: "var(--sp-4)" }}>
            {error}{" "}
            <button type="button" className="btn btn-sm btn-secondary" onClick={load} style={{ marginLeft: "8px" }}>
              ลองใหม่
            </button>
          </div>
        )}

        {loading && !error && <p className="text-muted">กำลังโหลด...</p>}

        {!loading && !error && accounts && accounts.length === 0 && (
          <p className="empty-state">ไม่มีบัญชีที่รอการอนุมัติในขณะนี้</p>
        )}

        {!loading && !error && accounts && accounts.length > 0 && (
          <div style={{ marginTop: "var(--sp-4)" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>บทบาทผู้ใช้ที่จะอนุมัติเป็น</th>
                  <th>การจัดการ</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <tr key={account.id}>
                    <td>
                      {account.email ?? account.fullName ?? account.id}
                      {account.providerId && <div className="section-desc">Provider ID: {account.providerId}</div>}
                    </td>
                    <td>
                      <select
                        className="input"
                        value={roleChoice[account.id] ?? "clinician"}
                        onChange={(e) => setRoleChoice((prev) => ({ ...prev, [account.id]: e.target.value as UserRole }))}
                        disabled={rejectingId === account.id}
                      >
                        <option value="clinician">แพทย์/พยาบาลคลินิก NCD (ค่าเริ่มต้น)</option>
                        <option value="admin">ผู้ดูแลระบบ</option>
                      </select>
                    </td>
                    <td>
                      {rowError[account.id] && <div className="status-banner error">{rowError[account.id]}</div>}
                      {rejectingId === account.id ? (
                        <div className="inline-form">
                          <input
                            className="input"
                            placeholder="เหตุผลการปฏิเสธ (จำเป็น)"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => submitReject(account)}
                            disabled={busyId === account.id}
                          >
                            ยืนยันปฏิเสธ
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setRejectingId(null);
                              setRejectReason("");
                            }}
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary-tint-sky btn-sm"
                            onClick={() => approve(account)}
                            disabled={busyId === account.id}
                          >
                            อนุมัติ
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setRejectingId(account.id);
                              setRejectReason("");
                            }}
                          >
                            ปฏิเสธ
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
