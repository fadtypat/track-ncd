import { useParams } from "react-router-dom";
import { PatientDetailPage } from "./PatientDetailPage";

/**
 * หน้าแรกหลัง login: ยังไม่มีข้อมูลผู้ป่วย แสดงการ์ดรอผล — ข้อมูลแสดงเมื่อค้นหา HN จากช่องค้นหาบน navbar แล้วเท่านั้น
 * (route /patients/:hn)
 */
export function PatientSearchPage() {
  const { hn } = useParams<{ hn: string }>();
  if (hn) return <PatientDetailPage />;
  return (
    <div className="card" style={{ textAlign: "center", padding: "var(--sp-8, 48px) var(--sp-5)" }}>
      <h1 className="text-h2">ข้อมูลผู้ป่วย</h1>
      <p className="text-muted" style={{ margin: 0 }}>
        พิมพ์ HN ในช่อง “ค้นหาด้วย HN” ด้านบน แล้วกด Enter เพื่อแสดงข้อมูลผู้ป่วย
      </p>
    </div>
  );
}

