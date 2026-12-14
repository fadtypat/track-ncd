# ---- build: คอมไพล์ TypeScript -> dist/ ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build

# ---- runtime: เฉพาะ production dependencies + โค้ดที่ build แล้ว ----
FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# สคริปต์เตรียมฐานข้อมูล (dist/scripts/*) อ่านไฟล์ SQL จาก ../sql
COPY sql ./dist/sql
USER node
EXPOSE 8080
CMD ["node", "dist/src/index.js"]
