import { useEffect, useRef, useState } from "react";
import { formatThaiDate, THAI_MONTHS_FULL } from "../lib/formatThaiDate";
import { Icon } from "./Icon";

interface ThaiDatePickerProps {
  label: string;
  /** วันที่รูปแบบ YYYY-MM-DD (ค.ศ.) */
  value: string;
  onChange: (value: string) => void;
}

const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** ปฏิทินเลือกวันที่แบบไทย: เดือนภาษาไทย ปี พ.ศ. (input type=date ของเบราว์เซอร์แสดงเป็น ค.ศ. ตามภาษาเครื่อง) */
export function ThaiDatePicker({ label, value, onChange }: ThaiDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [viewY, setViewY] = useState(() => Number(value.slice(0, 4)));
  const [viewM, setViewM] = useState(() => Number(value.slice(5, 7)));
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    if (!open) {
      setViewY(Number(value.slice(0, 4)));
      setViewM(Number(value.slice(5, 7)));
    }
    setOpen(!open);
  }

  function shift(months: number) {
    const idx = viewY * 12 + (viewM - 1) + months;
    setViewY(Math.floor(idx / 12));
    setViewM((idx % 12) + 1);
  }

  const firstWeekday = new Date(Date.UTC(viewY, viewM - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(viewY, viewM, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const today = new Date();
  const todayIso = iso(today.getFullYear(), today.getMonth() + 1, today.getDate());

  return (
    <div className="thai-cal" ref={rootRef}>
      <span className="field-label">{label}</span>
      <button type="button" className="input thai-cal-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <span>{formatThaiDate(value)}</span>
        <Icon name="calendar" size={16} />
      </button>
      {open && (
        <div className="thai-cal-pop" role="dialog" aria-label={`เลือก${label}`}>
          <div className="thai-cal-head">
            <button type="button" className="btn btn-secondary btn-sm" aria-label="ปีก่อนหน้า" onClick={() => shift(-12)}>
              «
            </button>
            <button type="button" className="btn btn-secondary btn-sm" aria-label="เดือนก่อนหน้า" onClick={() => shift(-1)}>
              ‹
            </button>
            <strong className="thai-cal-title">
              {THAI_MONTHS_FULL[viewM - 1]} {viewY + 543}
            </strong>
            <button type="button" className="btn btn-secondary btn-sm" aria-label="เดือนถัดไป" onClick={() => shift(1)}>
              ›
            </button>
            <button type="button" className="btn btn-secondary btn-sm" aria-label="ปีถัดไป" onClick={() => shift(12)}>
              »
            </button>
          </div>
          <div className="thai-cal-grid">
            {WEEKDAYS.map((w) => (
              <span key={w} className="thai-cal-dow">
                {w}
              </span>
            ))}
            {cells.map((d, i) => {
              if (d === null) return <span key={`e${i}`} />;
              const dayIso = iso(viewY, viewM, d);
              const cls = ["thai-cal-day", dayIso === value ? "selected" : "", dayIso === todayIso ? "today" : ""].join(" ").trim();
              return (
                <button
                  key={dayIso}
                  type="button"
                  className={cls}
                  aria-label={formatThaiDate(dayIso)}
                  aria-pressed={dayIso === value}
                  onClick={() => {
                    onChange(dayIso);
                    setOpen(false);
                  }}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ marginTop: "var(--sp-2)" }}
            onClick={() => {
              onChange(todayIso);
              setOpen(false);
            }}
          >
            วันนี้
          </button>
        </div>
      )}
    </div>
  );
}
