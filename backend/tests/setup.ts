import { vi } from "vitest";

/**
 * mock ชั้นเชื่อมต่อภายนอกทั้งหมด (Firebase Admin / Firestore / MySQL) ให้ทุกไฟล์ test —
 * test จึงไม่แตะ Firestore หรือฐานข้อมูลจริงและไม่ต้องมี .env/service account key
 */
vi.mock("firebase-admin", () => {
  const authApi = { verifyIdToken: vi.fn(), createCustomToken: vi.fn() };
  const firestoreFn = Object.assign(() => ({}), {
    Timestamp: { now: () => ({ toMillis: () => Date.now() }) },
    FieldValue: { serverTimestamp: () => "SERVER_TIMESTAMP" },
  });
  return {
    apps: [{}],
    app: () => ({}),
    initializeApp: () => ({}),
    credential: { cert: () => ({}) },
    auth: () => authApi,
    firestore: firestoreFn,
  };
});

vi.mock("../src/config/firebase", () => ({
  firebaseApp: {},
  db: { collection: vi.fn(), runTransaction: vi.fn() },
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
