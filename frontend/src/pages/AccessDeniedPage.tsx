import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";

export function AccessDeniedPage() {
  return (
    <div className="denied-wrap">
      <div className="denied-icon"><Icon name="ban" size={48} /></div>
      <h1 className="text-h1">ไม่มีสิทธิ์เข้าถึง</h1>
      <p className="section-desc">
        บัญชีของคุณไม่มีสิทธิ์ใช้งานหน้านี้ อาจเป็นเพราะยังไม่ได้เข้าสู่ระบบ บัญชียังไม่ได้รับการอนุมัติ
        หรือไม่มีบทบาทที่จำเป็น
      </p>
      <Link to="/login" className="btn btn-primary">
        กลับไปหน้าเข้าสู่ระบบ
      </Link>
    </div>
  );
}
