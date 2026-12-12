import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import type { ClinicalCriteria, ClinicalCriteriaInput, ComparisonOperator, NcdGroup } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { formatTimestamp } from "../lib/formatTimestamp";

const OPERATOR_OPTIONS: Array<{ value: ComparisonOperator; label: string }> = [
  { value: "gt", label: "> (มากกว่า)" },
  { value: "gte", label: "≥ (มากกว่าหรือเท่ากับ)" },
  { value: "lt", label: "< (น้อยกว่า)" },
  { value: "lte", label: "≤ (น้อยกว่าหรือเท่ากับ)" },
];

const EMPTY_FORM: ClinicalCriteriaInput = {
  ncdGroupId: "",
  labParameter: "",
  comparisonOperator: "gte",
  thresholdValue: 0,
  unit: "",
  relatedComplicationName: "",
};

export function ClinicalCriteriaPage() {
  const { auth } = useAuth();
  const [criteria, setCriteria] = useState<ClinicalCriteria[] | null>(null);
  const [ncdGroups, setNcdGroups] = useState<NcdGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [groupFilter, setGroupFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ClinicalCriteriaInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rowActionError, setRowActionError] = useState<Record<string, string>>({});
  const [lastFeedback, setLastFeedback] = useState<{ id: string; feedback: string } | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [{ criteria: list }, { groups }] = await Promise.all([
        api.listClinicalCriteria(auth?.idToken ?? ""),
        api.listNcdGroups(),
      ]);
      setCriteria(list);
      setNcdGroups(groups);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "โหลดรายการเกณฑ์ทางคลินิกไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function groupName(id: string): string {
    return ncdGroups.find((g) => g.id === id)?.name ?? id;
  }

  function openCreateForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(item: ClinicalCriteria) {
    setLastFeedback((prev) => (prev?.id === item.id ? null : prev));
    setEditingId(item.id);
    setForm({
      ncdGroupId: item.ncdGroupId,
      labParameter: item.labParameter,
      comparisonOperator: item.comparisonOperator,
      thresholdValue: item.thresholdValue,
      unit: item.unit,
      relatedComplicationName: item.relatedComplicationName,
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function submitForm(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFormSaving(true);
    try {
      if (editingId) {
        await api.updateClinicalCriteria(auth?.idToken ?? "", editingId, form);
      } else {
        await api.createClinicalCriteria(auth?.idToken ?? "", form);
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "บันทึกเกณฑ์ไม่สำเร็จ");
    } finally {
      setFormSaving(false);
    }
  }

  async function certify(item: ClinicalCriteria) {
    if (!auth) return;
    setBusyRowId(item.id);
    setRowActionError((prev) => ({ ...prev, [item.id]: "" }));
    try {
      await api.reviewClinicalCriteria(auth.idToken, item.id, { reviewResult: "pass" });
      setLastFeedback((prev) => (prev?.id === item.id ? null : prev));
      await load();
    } catch (err) {
      setRowActionError((prev) => ({
        ...prev,
        [item.id]: err instanceof ApiError ? err.message : "รับรองเกณฑ์ไม่สำเร็จ",
      }));
    } finally {
      setBusyRowId(null);
    }
  }

  async function submitReject(item: ClinicalCriteria) {
    if (!rejectReason.trim()) {
      setRowActionError((prev) => ({ ...prev, [item.id]: 'ต้องระบุ "ข้อเสนอแนะ" เมื่อผลการทบทวนคือไม่ผ่าน' }));
      return;
    }
    setBusyRowId(item.id);
    setRowActionError((prev) => ({ ...prev, [item.id]: "" }));
    try {
      const result = await api.reviewClinicalCriteria(auth?.idToken ?? "", item.id, { reviewResult: "fail", feedback: rejectReason.trim() });
      setLastFeedback(result.feedback ? { id: item.id, feedback: result.feedback } : null);
      setRejectingId(null);
      setRejectReason("");
      await load();
    } catch (err) {
      setRowActionError((prev) => ({
        ...prev,
        [item.id]: err instanceof ApiError ? err.message : "ส่งผลการทบทวนไม่สำเร็จ",
      }));
    } finally {
      setBusyRowId(null);
    }
  }

  const filtered = (criteria ?? []).filter((item) => {
    if (groupFilter && item.ncdGroupId !== groupFilter) return false;
    if (statusFilter && item.certificationStatus !== statusFilter) return false;
    return true;
  });

  return (
    <div>
      <div className="card">
        <div className="card-title-row">
          <div>
            <h1 className="text-h1">เกณฑ์ทางคลินิกสำหรับตรวจจับความเสี่ยงโรคแทรกซ้อน</h1>
            <p className="section-desc" style={{ margin: 0 }}>
              เกณฑ์ทุกรายการต้องได้รับการรับรองโดยบุคลากรทางการแพทย์ก่อนถูกใช้วิเคราะห์ความเสี่ยงจริง (FR-07/NFR-04)
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreateForm}>
            + เพิ่มเกณฑ์ใหม่
          </button>
        </div>

        <div className="inline-form">
          <select className="input" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} style={{ maxWidth: 220 }}>
            <option value="">ทุกกลุ่มโรค</option>
            {ncdGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ maxWidth: 200 }}>
            <option value="">ทุกสถานะ</option>
            <option value="pending">รอการรับรอง</option>
            <option value="certified">รับรองแล้ว</option>
          </select>
          <button type="button" className="btn btn-secondary btn-sm" onClick={load} disabled={loading}>
            รีเฟรช
          </button>
        </div>

        {formOpen && (
          <form className="card subcard" style={{ marginTop: "var(--sp-4)" }} onSubmit={submitForm}>
            <h3 className="text-h2">{editingId ? "แก้ไขเกณฑ์ทางคลินิก" : "เพิ่มเกณฑ์ทางคลินิกใหม่"}</h3>
            {editingId && (
              <div className="status-banner warn">การแก้ไขจะรีเซ็ตสถานะการรับรองเป็น "รอการรับรอง" เสมอ ไม่ว่าก่อนหน้าจะรับรองแล้วหรือไม่</div>
            )}
            {formError && <div className="status-banner error">{formError}</div>}
            <div className="form-grid">
              <div className="field">
                <label className="field-label">กลุ่มโรค NCDs</label>
                <select
                  className="input"
                  required
                  value={form.ncdGroupId}
                  onChange={(e) => setForm({ ...form, ncdGroupId: e.target.value })}
                >
                  <option value="" disabled>
                    เลือกกลุ่มโรค
                  </option>
                  {ncdGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.icd10Range})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field-label">พารามิเตอร์ผลแล็บ</label>
                <input
                  className="input"
                  required
                  value={form.labParameter}
                  onChange={(e) => setForm({ ...form, labParameter: e.target.value })}
                  placeholder="เช่น HbA1C"
                />
              </div>
              <div className="field">
                <label className="field-label">ตัวดำเนินการเปรียบเทียบ</label>
                <select
                  className="input"
                  value={form.comparisonOperator}
                  onChange={(e) => setForm({ ...form, comparisonOperator: e.target.value as ComparisonOperator })}
                >
                  {OPERATOR_OPTIONS.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field-label">ค่า Threshold</label>
                <input
                  className="input"
                  type="number"
                  step="any"
                  required
                  value={form.thresholdValue}
                  onChange={(e) => setForm({ ...form, thresholdValue: Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label className="field-label">หน่วย</label>
                <input
                  className="input"
                  required
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="เช่น %"
                />
              </div>
              <div className="field">
                <label className="field-label">โรคแทรกซ้อนที่เกี่ยวข้อง</label>
                <input
                  className="input"
                  required
                  value={form.relatedComplicationName}
                  onChange={(e) => setForm({ ...form, relatedComplicationName: e.target.value })}
                  placeholder="เช่น จอประสาทตาเสื่อม (Retinopathy)"
                />
              </div>
            </div>
            <div className="row-actions" style={{ marginTop: "var(--sp-4)" }}>
              <button type="submit" className="btn btn-primary" disabled={formSaving}>
                {formSaving ? "กำลังบันทึก..." : "บันทึก"}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>
                ยกเลิก
              </button>
            </div>
          </form>
        )}

        {error && (
          <div className="status-banner error" style={{ marginTop: "var(--sp-4)" }}>
            {error}{" "}
            <button type="button" className="btn btn-sm btn-secondary" onClick={load} style={{ marginLeft: "8px" }}>
              ลองใหม่
            </button>
          </div>
        )}

        {loading && !error && <p className="text-muted">กำลังโหลด...</p>}

        {!loading && !error && filtered.length === 0 && <p className="empty-state">ไม่มีเกณฑ์ทางคลินิกที่ตรงกับตัวกรอง</p>}

        {!loading && !error && filtered.length > 0 && (
          <div style={{ marginTop: "var(--sp-4)" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>กลุ่มโรค</th>
                  <th>เกณฑ์</th>
                  <th>โรคแทรกซ้อน</th>
                  <th>สถานะ</th>
                  <th>รับรองล่าสุด</th>
                  <th>การจัดการ</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>{groupName(item.ncdGroupId)}</td>
                    <td>
                      {item.labParameter} {OPERATOR_OPTIONS.find((o) => o.value === item.comparisonOperator)?.label.split(" ")[0]}{" "}
                      {item.thresholdValue} {item.unit}
                    </td>
                    <td>{item.relatedComplicationName}</td>
                    <td>
                      <span className={`status-pill ${item.certificationStatus === "certified" ? "approved" : "pending"}`}>
                        {item.certificationStatus === "certified" ? "รับรองแล้ว" : "รอการรับรอง"}
                      </span>
                    </td>
                    <td>
                      {item.certificationStatus === "certified" ? (
                        <span className="text-muted">
                          {formatTimestamp(item.certifiedAt)}
                          {item.certifiedByUserId ? ` · ${item.certifiedByUserId}` : ""}
                        </span>
                      ) : (
                        <span className="text-muted">-</span>
                      )}
                    </td>
                    <td>
                      {rowActionError[item.id] && <div className="status-banner error">{rowActionError[item.id]}</div>}
                      {lastFeedback?.id === item.id && (
                        <div className="status-banner warn">ข้อเสนอแนะที่ส่งกลับ (ไม่บันทึกถาวร): {lastFeedback.feedback}</div>
                      )}
                      {rejectingId === item.id ? (
                        <div className="inline-form">
                          <input
                            className="input"
                            placeholder="ข้อเสนอแนะ (จำเป็น)"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => submitReject(item)}
                            disabled={busyRowId === item.id}
                          >
                            ส่งผลไม่ผ่าน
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
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditForm(item)}>
                            แก้ไข
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary-tint-sky btn-sm"
                            onClick={() => certify(item)}
                            disabled={busyRowId === item.id}
                          >
                            รับรอง
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setRejectingId(item.id);
                              setRejectReason("");
                            }}
                          >
                            ไม่ผ่าน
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
