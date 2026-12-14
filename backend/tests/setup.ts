import { vi } from "vitest";

/**
 * mock ชั้นเชื่อมต่อภายนอกทั้งหมด (MySQL) และการตรวจ token ให้ทุกไฟล์ test —
 * test จึงไม่แตะฐานข้อมูลจริงและไม่ต้องมี .env
 */
// requireAuth ตรวจ access token ผ่าน verifyAccessToken — test ที่เรียก endpoint จำลองผลตรวจ token ที่นี่
// (ตัวจริงของ tokens.service ถูกทดสอบใน tests/auth-local.test.ts ด้วย vi.unmock)
vi.mock("../src/services/tokens.service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/tokens.service")>()),
  verifyAccessToken: vi.fn(),
}));

vi.mock("../src/config/mysql", () => {
  class HosxpUnavailableError extends Error {}
  const pool = () => ({ query: vi.fn(), getConnection: vi.fn() });
  return {
    mysqlPool: pool(),
    hosxpPool: pool(),
    hosxpIsSeparate: false,
    HosxpUnavailableError,
  };
});
