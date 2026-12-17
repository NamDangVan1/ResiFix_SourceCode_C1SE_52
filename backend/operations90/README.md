# ResiFix · Bản thử 90 ngày

**Chỉ dành cho trình diễn cục bộ.** Tất cả nhân vật, lời kể, ca làm việc, giá vật tư, thời điểm và nhận xét là hư cấu. Các mã và tên khu vực bám theo danh mục của ResiFix. Không dùng bộ này làm chứng từ tài chính, hồ sơ cư trú hoặc bằng chứng đã có mặt.

## Mở ngay trên máy bàn giao

- [Xem 12 tình huống, tìm trong 123 phiếu, mở 15 ảnh web và kịch bản năm phút](../.cache/rf90/delivery/ResiFix-90-ngay.html). Mở bằng trình duyệt, dùng được khi không có mạng.
- [Mở ResiFix cục bộ](http://127.0.0.1:5190/) khi dịch vụ đang chạy. Ba thông tin đăng nhập riêng của bản thử nằm trong `backend/.cache/rf90/access.local.json`, ngoài Git và ngoài thư mục web. Không đưa tệp này vào tài liệu chia sẻ. Mỗi tài khoản dùng một cửa sổ có kho phiên độc lập, chẳng hạn Chrome, Edge và cửa sổ riêng tư.
- [Xem kết quả kiểm thử](../.cache/rf90/delivery/kiem-chung.json) và [danh sách ID quản lý theo bảng](../.cache/rf90/delivery/ids.json). Mọi ID có phạm vi theo cả cụm, database và bảng. Ba ID tài khoản lịch sử được dùng lại riêng trong cụm trống.
- [Đọc biên bản và phạm vi](BAN_GIAO.md). Mã duyệt gắn với nội dung bản thử. Không có lệnh ghi Neon.

Mốc `2026-12-17T07:10:00+07:00`, seed `521217`. Khung thuận lợi để bắt đầu là 07:10–07:21 ngày 17/12. Giờ thực vẫn chạy. Huy kết thúc ca lúc 14:00. Sau mốc đó hệ thống có thể chặn giao việc đúng quy định. Ngoài ngày này hãy dùng bản ngoại tuyến để xem đúng ảnh và chỉ số, hoặc chuẩn bị một kịch bản theo ngày mới và kiểm tra lại toàn bộ. Không chỉnh giờ thiết bị, vị trí hoặc thời hạn để vượt điều kiện.

## Ba tài khoản chính

| Vai trò | Người dùng | Khi vào ứng dụng |
|---|---|---|
| BMB | Lê Hoài An | 123 phiếu, chờ giao 2. Mở 406571 của chị Hà, chọn đúng chuyên môn Điện - Nước và mức trung bình, rồi chọn Huy |
| KTV | Trần Quốc Huy | Ca 06:00–14:00, chờ nhận 635355 ở sảnh E, 23 việc đã xong. Xem lịch sử và lương cá nhân |
| Cư dân | Phạm Thu Hà | E402, bốn phiếu. Có thể xác nhận 761961, xem phí 26.000 đồng và đánh giá đã ghi của 768256 |

Cửa sổ mới cùng hồ sơ trình duyệt có thể dùng chung phiên. Đăng nhập bằng email thử của Hoài An, số thử của Huy và Hà. Mật khẩu PostgreSQL nằm trong `db.key`, tách khỏi mật khẩu đăng nhập web. Các tài khoản phụ chỉ có lịch sử, không cấp mật khẩu truy cập.

## Chạy lại từ thư mục backend

Node 24, các gói đã cài theo khóa phụ thuộc của backend và client, Chrome và PostgreSQL 18.7 trên Windows đã được dùng để nghiệm thu. Thư mục `.cache/rf90/package/native/bin` trên máy bàn giao có bộ PostgreSQL độc lập. Không chạy lệnh seed mặc định của dự án.

```powershell
node operations90/seed.cjs preview
# Chỉ khởi động khi cụm thử chưa chạy
node operations90/postgres.cjs start
node operations90/local.cjs
node operations90/seed.cjs apply
node operations90/seed.cjs apply
node operations90/seed.cjs restore-test
node operations90/seed.cjs verify
node operations90/qa.cjs
node operations90/app.cjs
```

Nếu chỉ cần mở lại web sau khi đóng, kiểm tra cụm đã chạy, dùng `node operations90/seed.cjs verify` rồi `node operations90/app.cjs`. Mỗi lần mở dịch vụ dùng một bản sao mới, không kết nối vào bản chuẩn cho thao tác web. Dừng tiến trình web bằng Ctrl+C. Lệnh `node operations90/postgres.cjs stop` chỉ dành cho cụm thử riêng sau khi dừng web. Khởi động cụm từ tài khoản Windows đã tạo hoặc có quyền với thư mục dữ liệu. Không mở cổng ra mạng.

Trên một máy Windows x64 trống, có thể lấy lại bộ thực thi đúng phiên bản từ npm. Từ backend, tạo `.cache/rf90`, chạy `npm pack @embedded-postgres/windows-x64@18.7.0-beta.19 --pack-destination .cache/rf90`, giải nén tệp tgz vào thư mục này để có `package/native/bin`. Trình khởi tạo tạo mật khẩu riêng khi chưa có cụm. Không chép khóa giữa các máy. Dùng `npm install --prefix .cache/rf90/qa --ignore-scripts playwright-core@1.56.1` nếu muốn chạy lại phép thử web tự động. Các gói này tách khỏi ứng dụng.

Bản web đã xuất nằm ở `backend/.cache/rf90/web`. Để xuất lại đúng đích, chạy trong PowerShell từ backend. Không dùng bản APK phát hành để truy cập máy thử.

```powershell
Push-Location ../client
$env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:5190/api'
$env:EXPO_NO_TELEMETRY = '1'
$env:EXPO_OFFLINE = '1'
.\node_modules\.bin\expo.cmd export --platform web --output-dir ..\backend\.cache\rf90\web --max-workers 2
Pop-Location
```

Khi web đang chạy, từ một cửa sổ khác ở backend có thể chạy `node operations90/web-test.cjs`, `node operations90/review.cjs` và `node operations90/review-test.cjs`. Các bài nghiệm thu dùng thời gian thật và số liệu tại mốc bàn giao. `qa.cjs` cần đúng ngày, người đang trong ca và kỳ lương mở. Các giới hạn này không áp dụng cho bản xem HTML.

## Cơ chế an toàn

1. `preview` mặc định chỉ sinh JSON cục bộ. Dữ liệu xuất phát từ `stories.txt`, `people.cjs`, `shifts.cjs` và `catalog.json`. Mỗi dòng truyện có thời gian, người phụ trách theo chuyên môn, nơi, mức ưu tiên, tiêu đề, mô tả và các trường tùy chọn. Mã vị trí trống được phân cho người đang có hồ sơ hợp lệ. Nhật ký gắn với chính người đã thực hiện.
2. Cổng cố định 56190 trên IPv4 loopback, xác minh tên cụm `resifix90`, thư mục dữ liệu trong dự án, user `rf90`, database, schema, địa chỉ máy chủ, cổng và không có nhánh Neon. URL ngoài không phải tham số của script ghi. Database `postgres` chỉ phục vụ tạo DB mới bằng TEMPLATE. Kiểm tra chữ ký cấu trúc trước giao dịch seed. Không dùng `DATABASE_URL` của ứng dụng làm đích seed.
3. `apply` chỉ đi từ bộ 24 bảng trống hoặc đúng toàn bộ dữ liệu đã quản lý. Giao dịch SERIALIZABLE, khóa các bảng ghi, không bỏ qua xung đột. Kiểm lại ID, chữ ký từng bảng gộp và ba mật khẩu khi chạy lại. Có sai lệch thì dừng. Nếu tiến trình bị ngắt giữa COMMIT và đổi tên manifest, đối chiếu `pending.json` với trạng thái DB trước khi phục hồi manifest. Không xóa dữ liệu để xử lý sai lệch.
4. `remove` chỉ dùng với bản chuẩn cục bộ chưa bị thay đổi. Nó xóa theo danh sách ID theo thứ tự phụ thuộc ngược và chỉ commit khi trạng thái trước seed khớp. `restore-test` kiểm tra điều này trên một bản sao riêng, đọc lại sau commit. Không dùng ID này ở môi trường nào khác. Thao tác thử và thay đổi phát sinh trong các DB có tên `rf90_qa_*`, `rf90_restore_*` và `rf90_web_*` không lan sang `resifix90`.
5. `app.cjs` nạp router thật qua ts-node, chỉ mở loopback. Chặn kết nối Node ra ngoài, vô hiệu hóa khóa AI, thư và kho ảnh, không cấp FCM, chặn OTP, tải tệp, AI và chuyển giọng nói. Không có người nhận thật trong bản thử. Trang SLA có thể tự quét khi GET. Chỉ khởi động cả ba worker trong phép nghiệm thu tách riêng và dừng sau khi kiểm tra. Không bật các kênh thật để thử.
6. `local.sql` là bản cấu trúc chỉ cho PostgreSQL cục bộ, không phải migration. Không chạy trực tiếp trên DB có dữ liệu. `inventory.cjs` là tiện ích kiểm kê riêng, dùng helper chỉ đọc `prisma/refresh-inventory.ts` có sẵn trên máy, không thuộc Git. Không cần chạy nó để tạo dữ liệu cục bộ. `prepare.cjs` chuyển kết quả kiểm kê đã đối chiếu thành cấu trúc và danh mục. `evidence.cjs` đối chiếu bằng chứng gốc của đợt này, yêu cầu đúng kết quả kiểm kê và không cấp quyền thực thi Production.
