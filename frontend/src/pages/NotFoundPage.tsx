import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="denied-wrap">
      <h1 className="text-h1">ไม่พบหน้านี้</h1>
      <Link to="/" className="btn btn-primary">
        กลับหน้า Dashboard
      </Link>
    </div>
  );
}
