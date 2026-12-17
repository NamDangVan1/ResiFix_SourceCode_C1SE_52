# ResiFix · Biên bản duyệt dữ liệu ngày 17/12/2026

**Bản thử cục bộ đã sẵn sàng. Production giữ nguyên.** Mã phạm vi **RF90-B0A8E60E3B4775BE** gắn với dữ liệu hư cấu, bản sửa backend cục bộ và phương án cách ly trong biên bản này. Chưa có phê duyệt ghi hoặc triển khai. Không dùng lại quyết định của đợt trước.

[Xem bản trình diễn và 15 ảnh](../.cache/rf90/delivery/ResiFix-90-ngay.html) · [77 lượt gọi API, số liệu, chứng cứ phục hồi và chữ ký](../.cache/rf90/delivery/kiem-chung.json) · [Danh sách ID nội bộ](../.cache/rf90/delivery/ids.json) · [Hướng dẫn chạy](README.md)

## 1. Câu chuyện trình diễn

Mốc 07:10 ngày 17/12/2026, giờ Việt Nam. Khoảng 90 ngày theo lịch từ 19/09. Số khởi tạo 521217. Không có sự kiện thực hiện sau mốc này trong dữ liệu gốc của bản thử. Các hạn xử lý còn ở tương lai là lịch dự kiến. Ảnh trình duyệt và các phép thử API được thực hiện sau đó theo đồng hồ thật trên bản sao.

Danh mục chuẩn có 3 khối E, F, G, mỗi khối 5 tầng, mỗi tầng 5 căn. Dành riêng G302, F203, E303 và F303. Không gán cư dân mới cho bốn căn này. Trong 71 căn hư cấu có 65 căn đang ở, tương đương 91,55%. Màn hình quản lý gộp cả 75 mã chuẩn nên hiện 65/75, tương đương 86,67%. Có 65 chủ hộ, ba thành viên cùng ở, bốn hồ sơ đã bàn giao. G101 và F305 có lịch sử chuyển giao, G304 và F501 đã trả căn. Hai BMB và tám KTV đều hư cấu. Mã khu vực E/F/G đối chiếu với SQL đăng ký 18 khu chung. Tám mục còn lại trong danh mục không dùng cho sự cố của ba khối.

Trong 60 ngày có việc và 30 ngày yên tĩnh, hai đợt mưa ngày 05/11 và 08/12 có năm phiếu mỗi ngày. Tất cả 123 tiêu đề và mô tả đều khác nhau. Có 115 phiếu đóng, 3 chờ xác nhận, 2 đang xử lý, 1 đã giao và 2 chờ giao. API đóng phiếu bắt buộc 1–5 sao nên cả 115 phiếu đóng đều có sao, trong đó 29 phiếu có nhận xét chữ. Tám phiếu chưa đóng chưa có đánh giá. Không gán kết luận của AI, không xếp hàng sinh hướng dẫn giả và không tạm dừng SLA hàng loạt.

### Mười hai phiếu nên mở

Mã rút gọn là sáu chữ số cuối của mã hiển thị. Bản HTML có nguyên văn lời báo, các mốc giờ, người thao tác và các dòng chi phí.

| Mã | Nơi | Điều cần kể |
|---|---|---|
| 406571 | E402 | Chị Hà đã khóa van máy giặt nhưng nước còn rịn. Nhà có người đến 8 giờ. Phiếu chờ BMB giao Huy |
| 635355 | Sảnh E | Vòi nhấn không tự ngắt, trực sảnh đã khóa nước. Huy có thể nhận việc ngay |
| 761961 | E402 | Nam lấy búi xơ vải ở rọ thoát lô gia rồi thử lại một chu trình xả. Chờ Hà xác nhận |
| 768256 | E402 | Huy thay gioăng côn 26.000 đồng, xả bồn hai lần, kiểm tra bằng giấy khô. Hà đánh giá 5 sao |
| 905373 | Cầu thang 2 tòa G | Hai bóng tắt tại chiếu nghỉ, đã bố trí đèn tạm. Nguồn 135.000 và hai đèn 92.000 mỗi bộ chờ duyệt |
| 535567 | Sảnh F | Thẻ vẫn hoạt động ở cửa chính. Vy cố định giắc đầu đọc cửa phụ và thử ba thẻ. Cư dân đề nghị theo dõi |
| 561051 | Sảnh F | Lỗi tái diễn đúng cửa phụ. Thay dây liền giắc thay vì cấp thẻ mới, chờ xác nhận |
| 499415 | Sảnh F | Cửa thang phải đóng chậm. Đơn vị chuyên trách vệ sinh rèm quang và chạy thử, cư dân góp ý về biển báo |
| 973628 | Sảnh F | Cửa thang phải mở lại dù cabin trống. Hãng đã tiếp nhận, chờ cảm biến. Đang quá hạn |
| 452063 | Sảnh G | Ghế chờ bị nhỏ nước lúc tan tầm. Minh chỉnh độ dốc và thêm hai đai treo. Cư dân kiểm tra lại hôm sau nên thời điểm đóng vượt hạn |
| 567938 | G504 | Khe cửa hở, đổi lịch để trám khi khô. Cư dân chấm 3 sao vì phải chủ động hỏi giờ hẹn |
| 365993 | Cầu thang 1 tòa E | Đèn chớp khi nguồn nóng vào buổi tối. Đức thay nguồn và theo dõi qua hai lần tự bật |

**Buổi trình diễn 5 phút.** Trong 45 giây đầu, Hoài An mở 406571 và giao cho Huy. Đến 1:35, Huy xem 635355 rồi nhận 406571, dừng ở bước yêu cầu có mặt. Đến 2:35, Hà xem hóa đơn 768256 và xác nhận, đánh giá 761961. Đến 3:40, Hoài An kiểm tra 905373 và ca 973628 đang chờ hãng. Phần cuối mở phiếu lương, xem OT ngày 16/12 và đối chiếu hai lần sửa đầu đọc cửa F. Mở ba phiên độc lập, làm mới khi chuyển người. 07:10–07:21 ngày 17/12 là khung bắt đầu thuận lợi. Huy đủ điều kiện giao việc trong ca đến 14:00. Hạn phản hồi của phiếu mới tiếp tục chạy khi mở web. Bản ngoại tuyến giữ đúng các ảnh đã kiểm tra.

Phiếu 406571 sẵn sàng cho luồng giao đến đánh giá khi có đủ GPS, camera, dịch vụ nhận ảnh hợp lệ ở môi trường được phép. Bản cách ly dừng ở bước có bằng chứng. Lượt xác nhận dùng 761961, là một phiếu khác. Không mô tả hai lượt này như một lần đi trọn quy trình.

## 2. Đối chiếu nghiệp vụ

| Kỳ, gồm hôm nay | Phiếu tạo trong kỳ | Đã đóng trong nhóm | Vật tư được duyệt |
|---|---:|---:|---:|
| 17/12 | 4 | 0 | 0 đ |
| 7 ngày | 19 | 11 | 456.000 đ |
| 30 ngày | 58 | 50 | 1.807.000 đ |
| 90 ngày | 123 | 115 | 4.301.000 đ |

BMB mặc định xem tất cả, 10 phiếu mỗi trang, mới nhất trước. Thẻ hoàn thành/đóng hiện 118, gồm 115 đã đóng và 3 chờ nghiệm thu. KTV và cư dân xem các phiếu của chính mình. Các bộ lọc mặc định là tất cả. Hộp thư trả tối đa 50 ở trang đầu. Trước worker, Hoài An có 90 tin, 2 chưa đọc. Huy có 47 tin, 2 chưa đọc. Hà có 12 tin, 1 chưa đọc. API và web đã đối chiếu các trạng thái. Không có bộ chọn riêng 7/30 ngày cho danh sách sự cố trong phiên bản này. Các khoảng trên được tính từ dữ liệu API theo ngày Việt Nam. Báo cáo chi phí lọc ngày tạo bằng UTC. Các tổng trùng nhau trong bốn khoảng kiểm tra.

SLA cao, trung bình, thấp có mốc phản hồi 15/30/60 phút, mốc phân công 30/60/120 phút, hạn xử lý 4/12/24 giờ. Cảnh báo từ 80%, leo thang sau hai giờ trễ. Trước các lượt thao tác có 119 trong hạn, 4 quá hạn. Ba ca đã đóng quá hạn là 452063, 567938 và 907961. Ca mở quá hạn duy nhất là 973628. Lần kiểm tra sau khi bật lại worker tăng hộp thư 838 → 841 → 841. Hai BMB hư cấu và Tuấn nhận đúng một cảnh báo mỗi người. Không có tin gửi qua FCM. Trang tổng hợp SLA có tự quét kể cả khi worker định kỳ đang tắt. Số liệu này thay đổi khi thời gian trôi.

### Lịch ngày 10/12 của Trần Quốc Huy

| Giờ | Sự kiện |
|---|---|
| 05:52, 06:00 | Vào ca sớm tám phút, bắt đầu giờ tính lương lúc 06:00 |
| 07:42–08:47 | Hà báo 768256. An giao 07:50, Huy nhận 07:52, tới 07:59. Duyệt vật tư 08:15. Hoàn tất 08:47 |
| 10:35–11:22 | Nhận phân công 610934 tại sảnh E, chỉnh vít tay gạt, kiểm tra ở nửa lưu lượng |
| 12:18–13:31 | Phân công 452087 tại G201. Chỉnh đường ống bị xoắn và thay đệm để ống không va vào tường |
| 13:25, 13:48 | Đề nghị và duyệt kiểm tra đường nước với nhà thầu |
| 14:00–15:30, 15:31 | Tăng ca được duyệt 90 phút, ra ca 15:31. Hiện diện 579 phút, tính lương 570 phút |
| 19:18 | Hà xác nhận, chấm 5 sao và cảm ơn Huy đã lau sạch đáy tủ |

### Bảng lương tháng 12 đang mở

| KTV | Giờ thường | OT | Lương thường | Tiền OT | Tổng VND |
|---|---:|---:|---:|---:|---:|
| Trần Quốc Huy | 104 | 1,5 | 2.888.889 | 62.500 | 2.951.389 |
| Võ Hoàng Nam | 112 | 0 | 3.111.111 | 0 | 3.111.111 |
| Phan Minh Đức | 104 | 0,5 | 2.888.889 | 20.833 | 2.909.722 |
| Nguyễn Bảo Lâm | 102 | 0 | 2.833.333 | 0 | 2.833.333 |
| Lưu Nhật Minh | 112 | 0,75 | 3.111.111 | 31.250 | 3.142.361 |
| Đặng Anh Tuấn | 104 | 1 | 2.888.889 | 41.667 | 2.930.556 |
| Đỗ Thảo Vy | 88 | 0 | 2.444.444 | 0 | 2.444.444 |
| Bùi Gia Khang | 104 | 1 | 2.888.889 | 41.667 | 2.930.556 |
| **Tổng** | **830** | **4,75** | **23.055.555** | **197.917** | **23.253.472** |

Kiểm tra độc lập từng dòng bằng phần giao của thời gian có mặt với ca chính thức, cộng phần ngoài ca có OT được duyệt. Không tính ca mở. Các ca đã kết thúc dùng trạng thái đối soát APPROVED, không lưu GPS hay ảnh điểm danh. Có 8 đơn nghỉ, một lần đổi ca cùng chuyên môn giữa Đức và Lâm ngày 06/11. Trong 12 OT có 10 đã duyệt, 1 từ chối vì kho đã bố trí người kiểm kê và 1 chờ duyệt.

Công thức trong backend làm tròn từng khoản cho từng người. Với Huy, 104 × 5.000.000 / 180 làm tròn thành 2.888.889 đồng. OT 1,5 × 7.500.000 / 180 là 62.500 đồng. Hệ số OT 1,5. Không dùng đơn giá hiển thị đã làm tròn 27.778 đồng để nhân. Cấu hình có trường phụ cấp 730.000 nhưng hàm tính hiện tại trả phụ cấp bằng 0. Không có thưởng hoặc khoản điều chỉnh. Sau khi duyệt thêm 1 giờ của Huy trên bản sao, tổng tăng lên 23.295.139 đồng. Bản giao vẫn chờ duyệt.

## 3. Nghiệm thu

| Kết quả | Hạng mục | Bằng chứng |
|---|---|---|
| PASS | Tạo, chạy lại, phục hồi | Lần một 2.779 dòng, lần hai thêm 0. SHA-256 giống nhau. Bản phục hồi độc lập về 0 dòng, chữ ký khớp trước khi nạp và sau khi đọc lại. Xem first, second, restore trong JSON |
| PASS | Cấu trúc | PostgreSQL 18.7 cục bộ khớp 24 bảng, 295 cột, 9 enum, 66 ràng buộc PK/unique/check/FK và 40 chỉ mục ngoài các ràng buộc. 35 FK hợp lệ, 0 mồ côi. Không sao chép nội dung migration thật |
| PASS | Đăng nhập và lọc | Ba lần đăng nhập web qua biểu mẫu và kiểm tra API hồ sơ. 123 / 24 / 4 phiếu. Kiểm tra đủ 5 trạng thái mỗi vai trò, trang chi tiết, căn, thông báo chưa đọc và chi phí |
| PASS | Phân quyền sau sửa | Trước sửa có 3 lượt đọc chéo HTTP 200. Sau sửa đều trả 404. Chi phí ngoài phạm vi và căn khác trả 403. Đánh dấu tin của người khác trả 404 |
| PASS | Phân công | Ca đang mở, tài khoản hoạt động, có cờ trực, còn trong giờ chính thức, không nghỉ. Đã kiểm giờ giao lịch sử và thử BMB giao sai ca 409, giao Huy 200, Huy nhận 200 |
| PASS | Vật tư | 51 dòng hàng trong 50 dự toán. 49 đã duyệt, 1 đang chờ. Tổng từng dòng bằng số lượng × đơn giá, cộng phụ phí 0. Bản sao duyệt 319.000 thành công. Các khoản đều dưới ngưỡng yêu cầu biên nhận |
| PASS | Chấm công, lương và khóa | 554 phiên, 8/8 người khớp phép tính API. Khóa thủ công tháng 11 là 41.312.500 đồng, tự khóa tháng 10 là 42.440.973 đồng. Khóa lại trả 409, khóa tháng 12 trả 400. Không ghi đè khóa |
| PASS | Worker | Đã khởi động SLA, phân loại AI và hướng dẫn KTV chỉ trên bản sao không có người thật, 0 tác vụ AI tồn. Quét hai lần, không trùng cảnh báo |
| PASS | Web | 15 ảnh Chrome. Chi phí đã duyệt 4.301.000, chờ 319.000. HTML ngoại tuyến đã thử ở 1.360 và 390 px, lọc 12/123, E402 và các ảnh theo vai trò |
| PASS | Kiểm tra kiểu | TypeScript backend và client đều qua với --noEmit |
| FAIL | Expo lint | 67 lỗi và 5 cảnh báo trong mã client có sẵn, gồm cách đọc ref khi render trong Transitions.tsx. Không thay đổi client |
| FAIL | Nhãn chứng cứ | App.tsx luôn hiện nhãn xác thực QR ở chi tiết BMB, báo đã gửi ảnh khi COMPLETED và có nhãn thay ống ở phần ảnh trống. Dữ liệu không có các bằng chứng tương ứng. Không dùng các nhãn làm căn cứ nghiệm thu |
| BLOCKED | Ảnh hiện trường và xem ảnh | Không có ảnh đủ quyền, TicketMedia bằng 0. Đã kiểm tra trạng thái trống và không đặt liên kết giả. Ảnh web là ảnh màn hình |
| BLOCKED | GPS, camera và “Tôi đã đến” | Không có điện thoại thật được kết nối để thao tác. API từ chối thiếu ảnh khi tới và khi hoàn tất bằng 400. Không giả vị trí. Nhật ký đến trong lịch sử là sự kiện hư cấu, không xác nhận thiết bị |
| BLOCKED | Một lượt giao đến đánh giá trên cùng phiếu | Đã thử giao và nhận 406571. Thử đánh giá sớm bị từ chối 400. Dùng phiếu đã hoàn tất 761961 để thử đóng thành công trên bản sao |
| BLOCKED | APK chạy thực tế | Chỉ đọc manifest của ba APK có sẵn, không cài và không đăng nhập trên điện thoại |
| BLOCKED | Báo cáo giai đoạn 2 và SHA đang triển khai | Không tìm thấy RESIFIX_PRODUCTION_REFRESH_PHASE2.md trong checkout, worktree, tệp đính kèm hoặc lịch sử Git đã kiểm tra. Đã đọc báo cáo giai đoạn 1, schema, migrations, seed cũ, mã diễn tập, router, worker và màn hình. Không dùng mốc 99 làm số hiện hành, không kiểm soát hay thay đổi Render |

Ba APK đều có package `com.c1se52.resifix`, versionName `1.0.0`, versionCode `1`. Các tên bắt đầu bằng `application-04d5e44e`, `application-614c57ba`, `application-698eae40` có SHA-256 rút gọn lần lượt `093eeda4602e`, `b85087a47ef9`, `d72f0e167a95`. Không suy ra APK nào cài trên thiết bị hoặc đang gọi backend nào từ tên tệp.

Backend cục bộ chạy từ Git HEAD `401063b68f08be6926267303a452518adba82cda` cộng năm tệp chưa commit. Chữ ký tổng hợp năm tệp đã chuẩn hóa LF là `9e3d435a3be9d924f6b7e575b7f91729b5e45ba9adf32807971414815ea6587e`. Bổ sung trường trả về khớp web cho báo cáo chi phí và SLA, giữ trường cũ, không đổi mức chi hay hạn. Dùng phạm vi danh sách cho timeline và SLA. Đồng bộ mốc kết thúc với timeline, ưu tiên giờ xác nhận rồi giờ hoàn tất. Mở lại 768256 vẫn ON_TRACK. Không sửa giao diện, không triển khai.

## 4. Kiểm kê và quyết định cần duyệt riêng

**Đích chỉ đọc** là Neon `floral-boat-21034039`, branch production `br-patient-union-aon2e9xz`, compute `ep-calm-block-ao4yq1h0`, database `resifix_db`, schema `public`. Đã xác minh bằng phiên PostgreSQL REPEATABLE READ READ ONLY, transaction_read_only = on lúc 07:04:32 ngày 17/12/2026. Phạm vi dữ liệu hiện tại `3bfdc82ab25408008efb6be9b554ec1522ad87f6c29f9ca1bfabf5193db5f194`. Không ghi vào neondb.public hoặc bất kỳ database từ xa nào.

**Đề xuất duyệt bộ dữ liệu trên đích tách biệt** là `127.0.0.1:56190/resifix90.public`, web dùng bản sao riêng. Không trộn trực tiếp 90 ngày vào các kỳ đã khóa và không đưa tài khoản thật vào tập nhận cảnh báo. Bản thử bắt đầu bằng 24 bảng trống. Cột cuối là số dòng của bản chuẩn, không cộng vào Production. Hai cột thử chỉ tính lần nạp đầu. Không có thay, xóa hay giữ dữ liệu tiền nhiệm trong bản thử trống.

| Bảng | Prod hiện tại | Gốc | Seed cũ | Có dấu hiệu nghiệm thu | Giữ Prod | Thêm Prod | Thay Prod | Xóa Prod | Prod sau | Thêm thử | Thử sau |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Apartment | 6 | 4 | 2 | 0 | 6 | 0 | 0 | 0 | 6 | 71 | 71 |
| AttendanceLog | 4 | 0 | 3 | 1 | 4 | 0 | 0 | 0 | 4 | 554 | 554 |
| BuildingArea | 26 | 26 | 0 | 0 | 26 | 0 | 0 | 0 | 26 | 26 | 26 |
| IncidentTicket | 5 | 0 | 4 | 1 | 5 | 0 | 0 | 0 | 5 | 123 | 123 |
| MaintenanceInspection | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| MaintenancePlan | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| MaterialItem | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 51 | 51 |
| MonthlyPayrollLock | 2 | 0 | 0 | 2 | 2 | 0 | 0 | 0 | 2 | 0 | 0 |
| Notification | 11 | 0 | 5 | 6 | 11 | 0 | 0 | 0 | 11 | 838 | 838 |
| OtpVerification | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| OvertimeRequest | 3 | 0 | 2 | 1 | 3 | 0 | 0 | 0 | 3 | 12 | 12 |
| RepairAppointment | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| RepairMaterialCost | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50 | 50 |
| RepairRework | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ResidencyRecord | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 1 | 72 | 72 |
| ResidentFeedback | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ShiftScheduleRequest | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 1 | 9 | 9 |
| SlaTracking | 5 | 0 | 4 | 1 | 5 | 0 | 0 | 0 | 5 | 123 | 123 |
| SystemSetting | 2 | 2 | 0 | 0 | 2 | 0 | 0 | 0 | 2 | 2 | 2 |
| TechnicianAiGuidance | 1 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| TicketMedia | 2 | 0 | 0 | 2 | 2 | 0 | 0 | 0 | 2 | 0 | 0 |
| TicketStatusLog | 15 | 0 | 10 | 5 | 15 | 0 | 0 | 0 | 15 | 766 | 766 |
| User | 5 | 2 | 3 | 0 | 5 | 0 | 0 | 0 | 5 | 82 | 82 |
| _prisma_migrations | 11 | 11 | 0 | 0 | 11 | 0 | 0 | 0 | 11 | 0 | 0 |
| **Tổng** | **100** | **45** | **35** | **20** | **100** | **0** | **0** | **0** | **100** | **2.779** | **2.779** |

- **45 dòng gốc** gồm hai BMB thật, 26 khu vực, 4 căn cùng QR, 2 cấu hình và 11 dòng migration, kể cả lịch sử rollback. Bảo trì giữ nguyên. Bản thử chỉ lấy nhãn danh mục, quy ước khu vực và các tham số lương số cần đối chiếu, dùng liên hệ hư cấu. Không sao chép mã bí mật, hồ sơ hay mật khẩu thật.
- **35 dòng seed cũ** khớp danh sách ID định trước trong demo-seed.ts. Ba tài khoản đúng ID, vai trò và định danh cũ. Cả ba còn hoạt động, cư dân có cờ mustChangePassword. Đã giữ nguyên thông tin xác thực và cờ trên Production. Chỉ thử đăng nhập bằng thông tin cục bộ.
- **20 dòng có dấu hiệu nghiệm thu** gồm cụm 16 dòng của một phiếu có chữ nghiệm thu, hai metadata ảnh thuộc miền cũ, năm sự kiện, sáu thông báo, một SLA và một hàng hướng dẫn tính cả phiếu. Bốn dòng còn lại là một OT có dấu hiệu nghiệm thu tạo cùng thời điểm, một phiên có chỉ số 99 và hai khóa kỳ. Chứng cứ chưa đủ để kết luận tất cả đều có thể xóa. Không xác định được dòng nào làm chênh 99 lên 100 chỉ từ tổng cũ. Không có bản ghi phát sinh thật mới nào được chứng minh riêng ngoài nhóm gốc. Giữ cả 100 dòng và mọi thay đổi chưa xác minh.
- **Năm bảng ngoài Prisma** gồm MaintenancePlan, MaintenanceInspection, RepairAppointment, RepairRework và ResidentFeedback. Có cả các cột duplicateOfId, reopenedAt và giá trị enum bổ sung. Đã đối chiếu cấu trúc SQL nhưng không tạo nghiệp vụ mà bản mã này không có màn hình/API hỗ trợ. Hẹn lại ghi trong ghi chú điều phối, phản hồi ghi trên phiếu đóng.

**Trước bất kỳ quyết định Production nào** cần kiểm kê lại đích và chữ ký, làm rõ nguồn gốc từng ID, chốt cách tách kỳ lương và người nhận thật. Nếu phát sinh thao tác ghi, phải duyệt riêng bảng thay đổi mới. Chặn ghi và chờ giao dịch kết thúc, dừng worker, sao lưu đủ dữ liệu và schema, kiểm tra nhánh phục hồi độc lập bằng số dòng, FK, QR, tài khoản gốc và lịch sử migration. Kiểm tra cả GET dashboard SLA và GET lương kỳ cũ vì có thể ghi. Chỉ mở worker sau khi đã cô lập người nhận, không cho phép các kênh thử gửi ra ngoài.

Nếu giao dịch chưa commit, rollback và kiểm tra lại chữ ký. Sau commit, giữ cô lập ghi, phục hồi từ nhánh đã kiểm chứng, xác minh đầy đủ theo mốc trước thao tác rồi mới mở lại. Không xóa tệp trên kho ảnh. Chưa tạo bản sao lưu từ xa, chưa thay đổi Render, chưa bật bảo trì. Mã trên không ủy quyền xóa hoặc thay đổi Production.
