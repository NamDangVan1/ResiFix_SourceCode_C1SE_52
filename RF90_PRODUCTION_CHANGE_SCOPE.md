# Phạm vi đề xuất triển khai backend và nạp dữ liệu ResiFix 90 ngày

Kiểm kê trực tiếp lúc **07:27:45 ngày 17/12/2026, giờ Việt Nam** bằng giao dịch `REPEATABLE READ, READ ONLY`. Đích là Neon project `floral-boat-21034039`, branch `production` (`br-patient-union-aon2e9xz`), compute `ep-calm-block-ao4yq1h0`, database `resifix_db`, schema `public`. Kiểm kê xác nhận 100 dòng, 35/35 khóa ngoại hợp lệ và 0 tham chiếu mồ côi. Chữ ký kiểm kê là `3bfdc82ab25408008efb6be9b554ec1522ad87f6c29f9ca1bfabf5193db5f194`.

## A. Phạm vi triển khai backend

Service theo bàn giao Phase 2 là `srv-dc97v00m7kps73flrasg`. SHA ghi nhận sau bảo trì là `b05cb8e401460dd5bb3bc58b5149cb8c7f1579e9`. Cần đối chiếu SHA Live lại trước khi triển khai và dùng SHA Live đã xác minh làm mốc quay lui.

| Tệp dự kiến đưa vào bản phát hành | Thay đổi |
|---|---|
| `backend/src/routes/cost.routes.ts` | Căn chỉnh các trường báo cáo chi phí và tiêu đề phiếu |
| `backend/src/routes/sla.routes.ts` | Căn chỉnh thống kê SLA và áp dụng phạm vi xem phiếu |
| `backend/src/routes/ticket.routes.ts` | Áp dụng cùng phạm vi xem cho danh sách và timeline |
| `backend/src/services/incident_ticket_state.ts` | Dùng chung quy tắc đọc phiếu theo vai trò |
| `backend/src/services/sla_worker.ts` | Tính trạng thái SLA theo mốc xử lý đã lưu |

Phiên bản cục bộ gồm Git HEAD `401063b68f08be6926267303a452518adba82cda` và năm tệp sửa chưa commit. SHA-256 của patch Git hiện tại là `f7d820eb37197c9c8152c4e29cff1a7f05979548fd95477a94c6292ba287fb2a`. Chưa có SHA riêng cho bản phát hành này. Phạm vi triển khai gồm năm tệp trên và **0 migration**. Trước khi deploy, tạo commit chỉ chứa phạm vi đã duyệt, thử lại chi phí, SLA và quyền xem phiếu trên bản sao và ghi SHA chính xác của commit.

## B. Phạm vi thay dữ liệu hiện có bằng bộ 90 ngày

Đề xuất xóa toàn bộ **89 dòng nghiệp vụ và cấu hình**, giữ **11 dòng lịch sử Prisma** và nạp đủ **2.779 dòng mẫu**. Tổng **2.790 dòng** là mốc dự kiến ngay sau giao dịch, trước nghiệm thu và trước khi worker chạy lại. Phạm vi này thay phương án nạp bổ sung trước đó.

| Bảng | Hiện có | Giữ | Xóa | Thêm | Sau nạp |
|---|---:|---:|---:|---:|---:|
| `User` | 5 | 0 | 5 | 82 | 82 |
| `BuildingArea` | 26 | 0 | 26 | 26 | 26 |
| `Apartment` | 6 | 0 | 6 | 71 | 71 |
| `ResidencyRecord` | 1 | 0 | 1 | 72 | 72 |
| `IncidentTicket` | 5 | 0 | 5 | 123 | 123 |
| `TicketStatusLog` | 15 | 0 | 15 | 766 | 766 |
| `SlaTracking` | 5 | 0 | 5 | 123 | 123 |
| `Notification` | 11 | 0 | 11 | 838 | 838 |
| `AttendanceLog` | 4 | 0 | 4 | 554 | 554 |
| `OvertimeRequest` | 3 | 0 | 3 | 12 | 12 |
| `ShiftScheduleRequest` | 1 | 0 | 1 | 9 | 9 |
| `RepairMaterialCost` | 0 | 0 | 0 | 50 | 50 |
| `MaterialItem` | 0 | 0 | 0 | 51 | 51 |
| `MonthlyPayrollLock` | 2 | 0 | 2 | 0 | 0 |
| `SystemSetting` | 2 | 0 | 2 | 2 | 2 |
| `TicketMedia` | 2 | 0 | 2 | 0 | 0 |
| `TechnicianAiGuidance` | 1 | 0 | 1 | 0 | 0 |
| `MaintenanceInspection` | 0 | 0 | 0 | 0 | 0 |
| `MaintenancePlan` | 0 | 0 | 0 | 0 | 0 |
| `OtpVerification` | 0 | 0 | 0 | 0 | 0 |
| `RepairAppointment` | 0 | 0 | 0 | 0 | 0 |
| `RepairRework` | 0 | 0 | 0 | 0 | 0 |
| `ResidentFeedback` | 0 | 0 | 0 | 0 | 0 |
| `_prisma_migrations` | 11 | 11 | 0 | 0 | 11 |
| **Tổng** | **100** | **11** | **89** | **2.779** | **2.790** |

### Đối chiếu trước khi ghi

- Phạm vi xóa gồm cả hai tài khoản BMB gốc, ba tài khoản demo cũ, toàn bộ thông báo và hai khóa lương `2026-10` và `2026-11`. Xác minh tài khoản BMB thay thế đăng nhập được trên bản sao và cấp thông tin đăng nhập qua kênh riêng trước khi cắt chuyển. Cấp ID khác cho ba tài khoản mẫu có ID trùng tài khoản cũ, rồi cập nhật các tham chiếu trong bộ nạp để phiên đăng nhập cũ không trỏ tới người mới.
- Hai cấu hình `payroll_config` và `emergency_contact` được thay bằng giá trị đã duyệt cho bản demo. Xác nhận số liên hệ khẩn cấp và quy tắc lương trước khi sử dụng. Kiểm tra định danh và mã QR mới với các QR đang sử dụng. Phạm vi xóa ảnh chỉ gồm hai dòng metadata trong database. Tệp ảnh bên ngoài được giữ.
- Khi nạp mẫu, giữ thông báo và tác vụ nền trong phạm vi tài khoản được phép nhận. Kiểm tra việc tự khóa các kỳ mẫu và hành vi SLA theo ngày chạy thực tế. Bộ dữ liệu thử lấy mốc 07:10 ngày 17/12/2026.
- Script RF90 hiện dành cho PostgreSQL cục bộ. Cần phương án nạp có kiểm tra đích, diễn tập trên bản sao mới của Production và đối chiếu 89 dòng xóa, 11 dòng migration giữ nguyên và 2.779 dòng mẫu. Khi ghi thật, chặn luồng ghi, tạo và kiểm chứng mốc phục hồi mới, rồi xóa và nạp trong một giao dịch. Kiểm tra đăng nhập BMB, KTV, cư dân, khóa ngoại, chi phí, lương và thông báo trước khi mở lại luồng ghi.

### Nếu yêu cầu xóa đúng cả 100 dòng

Mười một dòng còn lại thuộc `_prisma_migrations`. Xóa chúng làm mất lịch sử migration trên schema đang dùng. Phương án đó cần kế hoạch dựng lại schema và thiết lập lịch sử migration tương ứng trên bản sao, sau đó mới chốt số dòng sau nạp và phạm vi phê duyệt riêng. Bảng trên chỉ duyệt việc thay toàn bộ dữ liệu nghiệp vụ, cấu hình và tài khoản. [Tài liệu Prisma về khởi tạo lịch sử migration](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining)

## Xác nhận phạm vi

> Tôi duyệt triển khai năm tệp backend và thay dữ liệu theo mục B của `RF90_PRODUCTION_CHANGE_SCOPE.md`. Đích là `floral-boat-21034039 / br-patient-union-aon2e9xz / ep-calm-block-ao4yq1h0 / resifix_db.public`. Tôi duyệt xóa 89 dòng, gồm năm tài khoản hiện tại, hai khóa lương và hai cấu hình vận hành đã nêu. Giữ 11 dòng lịch sử Prisma và nạp 2.779 dòng mẫu. Chỉ triển khai và ghi sau khi có SHA đối chiếu, có tài khoản BMB thay thế đã kiểm chứng, diễn tập đạt và kiểm chứng mốc phục hồi mới. Trình lại nếu đích hoặc phạm vi thay đổi.

## Kết quả sau khi người dùng duyệt

- **Sao lưu Neon đạt.** Nhánh `backup-rf90-pre-reset-20261217` (`br-orange-sky-aoi6xaby`, compute `ep-gentle-bird-aowl7dg1`) được tạo từ `production`, sao chép dữ liệu và schema, không đặt lịch tự xóa. Đọc lại lúc 07:42:07 ngày 17/12/2026 xác nhận chữ ký khớp mốc duyệt, 100 dòng trên 24 bảng, 11 dòng migration, 35 khóa ngoại hợp lệ và 0 tham chiếu mồ côi. [Nhánh sao lưu](https://console.neon.tech/app/projects/floral-boat-21034039/branches/br-orange-sky-aoi6xaby/)
- **Diễn tập đạt.** Bản phục hồi PostgreSQL cục bộ khớp chữ ký dữ liệu của từng bảng. Thử lỗi có chủ đích sau bước nạp trả lại nguyên trạng. Lượt nạp thử đã commit trên bản cách ly, xóa 89, giữ 11 và nạp 2.779 để đạt 2.790. Ba tài khoản thay thế đăng nhập thành công. Kiểm tra lại 77 lượt API trên một bản thử cách ly riêng và TypeScript backend đều đạt. [Bằng chứng diễn tập](/C:/project/ResiFix_SourceCode_C1SE_52/backend/.cache/rf90/production-reset-rehearsal-report.json)
- **Bản phát hành đã chốt cục bộ.** Commit `d4365582198a307b45f460839e7caa5cd488ee84` chứa đúng năm tệp đã duyệt. Chưa đẩy commit lên GitHub.
- **Cắt chuyển đang chờ đối chiếu backend.** Render Dashboard xác nhận service `srv-dc97v00m7kps73flrasg` đang Live tại `https://resifix-sourcecode-c1se-52.onrender.com` với SHA `b05cb8e`. Bundle đang phục vụ từ Vercel gọi `https://resifix-sourcecode-c1se-52-1-chkp.onrender.com/api`, trùng URL đã hướng dẫn cho APK. Cả hai địa chỉ trả HTTP 200 ở health check. Workspace Render hiện có chỉ hiển thị một backend và một static site với hostname khác. Cần ID hoặc quyền xem service `…-1-chkp`, hoặc xác nhận sẽ chuyển web và APK sang service đã duyệt. Chưa thể xác định cấu hình database hoặc chặn luồng ghi của `…-1-chkp` từ phiên hiện tại.
- **Production giữ nguyên.** Lần đọc lại lúc 07:43:29 ngày 17/12/2026 xác nhận đủ 100 dòng và đúng chữ ký đã duyệt. Chưa dừng Render, chưa triển khai và chưa xóa hay nạp trên Production.

## Cập nhật sau khi duyệt chuyển URL web và APK

- **Backend đã Live.** Đã đưa đúng commit `d4365582198a307b45f460839e7caa5cd488ee84` lên nhánh `codex/rf90-production` và triển khai theo SHA tới đúng service đã duyệt. `/api/health` trả 200 với trạng thái `OK`, `/api/auth/me` khi thiếu token trả 401. Triển khai theo SHA đã chuyển Auto-Deploy của service từ `On Commit` sang `Off`. Nhánh GitHub `main` giữ nguyên. [Bản deploy Render](https://dashboard.render.com/web/srv-dc97v00m7kps73flrasg/deploys/dep-dchj3ae7bikc7392mb50)
- **Đối chiếu trước cắt chuyển đạt.** Lúc 07:51:41 ngày 17/12/2026, script Production chạy ở chế độ `--check`. Production và bản sao Neon cùng chữ ký đã duyệt, đủ 100 dòng và 11 migration. Quy trình ghi đã chuẩn bị để kiểm soát kết nối, khóa bảng, kiểm tra phạm vi, mã hóa mật khẩu demo mới và kiểm tra sau commit. Chưa chạy chế độ ghi.
- **Vercel và Expo cần đăng nhập.** Hai dashboard yêu cầu phiên đăng nhập. Web chưa đổi biến môi trường hoặc redeploy. Expo chưa đổi biến hoặc tạo APK mới. Luồng xóa và nạp chưa chạy. Cần hoàn tất việc chuyển client và xác minh các nguồn ghi trước khi bắt đầu phần xóa. Kiểm thử đăng nhập ba vai trò trên Production và APK mới còn lại sau cắt chuyển.

## Kết quả cắt chuyển dành cho APK ngày 17/12/2026

- **Expo đã đổi URL.** Biến Production `EXPO_PUBLIC_API_URL` của dự án `namdangvans-team/client` trỏ đến `https://resifix-sourcecode-c1se-52.onrender.com/api`. EAS build `a187d14d-7439-463f-8386-df938a8a30d6` dùng đúng commit `d436558`, profile và environment `production`, thư mục `client`, Android và tắt gửi lên cửa hàng. Vercel giữ nguyên theo yêu cầu. [Build Android](https://expo.dev/accounts/namdangvans-team/projects/client/builds/a187d14d-7439-463f-8386-df938a8a30d6)
- **Đã tạm dừng Render và kiểm soát ghi.** Backend trả HTTP 503 khi tạm dừng. Lần thử đầu dừng an toàn trước xóa vì pooler kết nối lại. Sau đó chặn kết nối mới ở đúng database bằng phiên quản trị độc lập, dọn ba phiên pooler nhàn rỗi và khóa các bảng trong giao dịch. Quy trình mở lại cổng kết nối đã được kiểm chứng. Render đã Resume và health trả HTTP 200.
- **Đã nạp dữ liệu Production.** Giao dịch lúc 08:01:13 giờ Việt Nam đã xóa 89 dòng, giữ nguyên chữ ký 11 migration và schema, nạp 2.779 dòng và xác minh 2.790 dòng sau commit, 35 khóa ngoại hợp lệ và 0 tham chiếu mồ côi. Đã cấp ID mới cho ba tài khoản để phiên cũ không trỏ tới người mới. [Bằng chứng giao dịch](/C:/project/ResiFix_SourceCode_C1SE_52/backend/.cache/rf90/production-rf90-committed.json)
- **Nghiệm thu API Production đạt.** 17 kiểm tra thành công trên URL Render mới. Cả ba vai trò đăng nhập được, thấy lần lượt 123, 24 và 4 phiếu đúng phạm vi. Hai ca đọc ngoài quyền trả HTTP 404. Báo cáo chi phí khớp 4.301.000 đồng đã duyệt và một đề xuất đang chờ. Kiểm kê 08:03:27 có 2.800 dòng, chênh 10 thông báo so với lúc commit, vẫn đủ 11 migration, 35 khóa ngoại và 0 mồ côi. [Bằng chứng API](/C:/project/ResiFix_SourceCode_C1SE_52/backend/.cache/rf90/production-rf90-smoke.json)
- **Thông tin demo.** Mật khẩu được mã hóa theo tài khoản Windows tại `backend/.cache/rf90/production-rf90-access.dpapi`. Dùng `Show-RF90ProductionDemoCredential.ps1` với vai trò `BMB`, `TECHNICIAN` hoặc `RESIDENT` trên chính máy này. Kiểm thử trực tiếp APK và camera/GPS cần điện thoại thật.
- **APK đã build thành công.** Gradle trả `BUILD SUCCESSFUL`. Gói APK 95.536.238 byte, SHA-256 `78d8e1751dd4b2c1628efd470a647f821537985e8a5ce1b7a39fdcd56440b71f`. Đọc `assets/index.android.bundle` xác nhận có đúng `https://resifix-sourcecode-c1se-52.onrender.com/api` và đường `/auth/login`. Bundle không chứa hai URL cũ. Expo Doctor đạt 19/20 và báo Expo 58.1.3 thấp hơn bản vá 58.1.4 đề xuất. Cảnh báo này không chặn bản build. [Tải APK](https://expo.dev/artifacts/eas/Ajs9ajbq9OUBqiwTo5aEFf22LcnV18wCGnLq2NFhNnw.apk)
