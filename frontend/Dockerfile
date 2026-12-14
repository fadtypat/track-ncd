# ---- build: Vite -> dist/ (เรียก backend ผ่าน /api ซึ่ง nginx proxy ให้ จึงเป็น same-origin ไม่ต้องใช้ CORS) ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build

# ---- runtime: nginx เสิร์ฟไฟล์ static + proxy /api -> backend ----
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
