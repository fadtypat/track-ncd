import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // โดเมนที่เข้าถึง dev server ได้ นอกเหนือจาก localhost (Vite บล็อก Host อื่นโดยค่าเริ่มต้น)
    allowedHosts: ['trackncd.doisakethospital.go.th'],
    // ส่งคำขอ /api/* ต่อไปยัง backend ฝั่งเซิร์ฟเวอร์ (ตัด /api ออก) เพื่อให้เปิดผ่านโดเมนได้โดยเบราว์เซอร์ไม่ต้องเรียก
    // localhost:8080 ของเครื่องตัวเอง — ใช้คู่กับ VITE_API_BASE_URL=/api
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
