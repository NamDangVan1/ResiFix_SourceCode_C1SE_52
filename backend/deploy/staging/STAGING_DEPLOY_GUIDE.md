# Hướng dẫn triển khai & nghiệm thu Staging ResiFix

## 1. Tạo PostgreSQL Staging độc lập trên Neon
1. Đăng nhập [Neon Console](https://console.neon.tech) (hoặc chạy `neon auth` để làm mới phiên CLI).
2. Tạo một project/database **trống** dành riêng cho staging (tuyệt đối **không** dùng host Production `ep-calm-block-ao4yq1h0...`).
3. Sao chép connection string có `?sslmode=require` và đặt tạm vào shell (không ghi đè `backend/.env` của Production):
   ```powershell
   $env:DATABASE_URL="postgresql://<user>:<password>@<staging-host>/<staging-db>?sslmode=require"
   ```
4. Chạy toàn bộ migration từ thư mục `backend/`:
   ```powershell
   cd backend
   npx prisma migrate deploy
   npx prisma migrate status
   ```
5. Nạp dữ liệu nền staging (75 căn hộ, 18 khu vực QR, 4 `SystemSetting` và 3 tài khoản thử riêng):
   ```powershell
   $env:STAGING_TEST_PASSWORD="<mat-khau-thu-it-nhat-8-ky-tu>"
   # Tùy chọn nếu muốn nhận OTP thật vào hộp thư test:
   # $env:STAGING_BMB_EMAIL="..."
   # $env:STAGING_TECH_EMAIL="..."
   # $env:STAGING_RESIDENT_EMAIL="..."
   npm run seed:staging
   ```
   Script `seed:staging` chạy idempotent (`upsert`), tự từ chối nếu `DATABASE_URL` trỏ vào Production hoặc trùng `backend/.env`, và không dùng dữ liệu từ `resifix_data.json`.

## 2. Triển khai API & Web trên Render
Có thể dùng Blueprint [render.yaml](../../../render.yaml) hoặc tạo thủ công 2 service:

### A. Render Web Service (`resifix-staging-api`)
- **Root Directory:** `backend`
- **Node Version:** `24.x` (`NODE_VERSION=24`)
- **Build Command:** `npm ci --include=dev && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Biến môi trường:**
  - Bắt buộc: `NODE_ENV=production`, `DATABASE_URL` (staging), `JWT_SECRET`
  - Upload ảnh: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - AI: `GEMINI_API_KEY`, và tùy chọn `GEMINI_CLASSIFICATION_MODEL`, `GEMINI_CHAT_MODEL`, `GEMINI_TRANSCRIPTION_MODEL`, `GEMINI_TECHNICIAN_GUIDANCE_MODEL` (mặc định `gemini-3.1-flash-lite`)
  - OTP Email: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_APP_PASSWORD`, `MAIL_FROM`

> **Lưu ý về Render Free:**
> - Service sẽ sleep sau 15 phút không có request → `slaWorker`, `aiWorker`, `technicianGuidanceWorker` tạm ngưng khi app ngủ.
> - Render Free chặn outbound SMTP cổng 25/465/587 → kiểm thử gửi mail OTP thật qua Gmail SMTP sẽ thất bại (`SMTP_CONNECTION_FAILED`) cho tới khi nâng cấp gói trả phí (Starter) hoặc dùng email provider qua HTTPS API.

### B. Render Static Site (`resifix-staging-web`)
- **Root Directory:** `client`
- **Build Command:** `npm ci --include=dev && npx expo export --platform web`
- **Publish Directory:** `dist`
- **Biến môi trường (bắt buộc có trước khi build):**
  - `EXPO_PUBLIC_API_URL=https://<ten-api-staging>.onrender.com/api`
- Sau khi deploy, mở DevTools → Network trên trình duyệt để xác nhận mọi request đi tới `https://<ten-api-staging>.onrender.com/api` (không rơi về `localhost`, IP LAN hay `:5000`).

## 3. Nghiệm thu nghiệp vụ Staging
Chạy script kiểm thử tự động các luồng chính (không chạm Production):
```powershell
cd backend
$env:STAGING_API_URL="https://<ten-api-staging>.onrender.com/api"
$env:STAGING_TEST_PASSWORD="<mat-khau-thu-da-seed>"
npm run test:staging-e2e
```
Script kiểm tra: `GET /api/health`, đăng nhập 3 vai trò (`BMB`, `TECHNICIAN`, `RESIDENT`), quét QR công cộng (`SANH-E-T1`), upload ảnh ẩn danh (nếu cấu hình Cloudinary), gửi báo cáo sự cố ẩn danh kèm GPS + ảnh, BMB duyệt báo cáo + kiểm tra check-in/phân công KTV, KTV nhận việc (`PATCH /api/tickets/:id/acknowledge`), trạng thái `aiStatus` / `technicianGuidance`, và kiểm tra endpoint OTP (`POST /api/auth/otp/request-reset`).
