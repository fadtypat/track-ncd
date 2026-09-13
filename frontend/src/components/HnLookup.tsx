import { useState, type FormEvent } from "react";

interface HnLookupProps {
  onSubmit: (hn: string) => void;
  initialValue?: string;
  autoFocus?: boolean;
}

/**
 * ช่องกรอก/ค้นหา HN (FR-01) — ใช้ร่วมกันทั้งหน้ารายชื่อผู้ป่วยและหน้ารายละเอียด (กรณีไม่พบ HN เดิม
 * ต้องกรอกใหม่ได้ทันทีโดยไม่ reload ทั้งหน้า ตาม FR-14)
 */
export function HnLookup({ onSubmit, initialValue = "", autoFocus }: HnLookupProps) {
  const [hn, setHn] = useState(initialValue);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = hn.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  }

  return (
    <form className="lookup-row" onSubmit={handleSubmit}>
      <input
        className="input"
        placeholder="กรอก/ค้นหา HN ผู้ป่วย เช่น 5084269"
        value={hn}
        onChange={(e) => setHn(e.target.value)}
        autoFocus={autoFocus}
        aria-label="กรอกหรือค้นหา HN ผู้ป่วย"
      />
      <button type="submit" className="btn btn-primary">
        เปิดประวัติ
      </button>
    </form>
  );
}
