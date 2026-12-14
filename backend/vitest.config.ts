import { defineConfig } from "vitest/config";

// automated test ของ backend — ไม่แตะ Firestore/MySQL จริง (mock ทั้งหมด) จึงรันได้โดยไม่ต้องมี .env
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    clearMocks: true,
  },
});
