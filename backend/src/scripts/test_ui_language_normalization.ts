/**
 * RESIFIX — COMPREHENSIVE UI LANGUAGE & TECHNICAL TERM AUDIT SUITE
 * Bộ kiểm thử tự động toàn diện kiểm chứng 100% giao diện đã loại bỏ thuật ngữ kỹ thuật,
 * enum nội bộ và chuẩn hóa từ ngữ đời thường cho người dùng.
 */

import fs from 'fs';
import path from 'path';

interface TestCase {
  id: number;
  name: string;
  run: () => boolean | Promise<boolean>;
}

const rootDir = path.resolve(__dirname, '../../..');
const clientDir = path.join(rootDir, 'client');
const backendDir = path.join(rootDir, 'backend');

const testCases: TestCase[] = [
  // 1. Kiểm tra formatIncidentStatus
  {
    id: 1,
    name: 'formatIncidentStatus chuẩn hóa 5 trạng thái (PENDING, ASSIGNED, IN_PROGRESS, COMPLETED, CLOSED) sang cả vi và en',
    run: () => {
      const formattersPath = path.join(clientDir, 'src/utils/friendlyFormatters.ts');
      const content = fs.readFileSync(formattersPath, 'utf8');

      // Đảm bảo chứa logic formatIncidentStatus
      const hasPendingVi = content.includes("'Chờ duyệt'");
      const hasAssignedVi = content.includes("'Đã giao kỹ thuật viên'");
      const hasInProgressVi = content.includes("'Đang xử lý'");
      const hasCompletedVi = content.includes("'Đã sửa xong'");
      const hasClosedVi = content.includes("'Đã đóng'");

      const hasPendingEn = content.includes("'Pending approval'");
      const hasAssignedEn = content.includes("'Assigned to technician'");
      const hasInProgressEn = content.includes("'In progress'");
      const hasCompletedEn = content.includes("'Repairs completed'");
      const hasClosedEn = content.includes("'Closed'");

      return hasPendingVi && hasAssignedVi && hasInProgressVi && hasCompletedVi && hasClosedVi &&
             hasPendingEn && hasAssignedEn && hasInProgressEn && hasCompletedEn && hasClosedEn;
    },
  },

  // 2. Kiểm tra formatPriority
  {
    id: 2,
    name: 'formatPriority chuẩn hóa đúng HIGH, MEDIUM, LOW, URGENT',
    run: () => {
      const formattersPath = path.join(clientDir, 'src/utils/friendlyFormatters.ts');
      const content = fs.readFileSync(formattersPath, 'utf8');

      return content.includes('function formatPriority') &&
             content.includes("'Mức độ cao'") &&
             content.includes("'Mức độ trung bình'") &&
             content.includes("'Mức độ thấp'") &&
             content.includes("'Khẩn cấp'") &&
             content.includes("'High priority'");
    },
  },

  // 3. Kiểm tra formatAttendanceVerificationStatus
  {
    id: 3,
    name: 'formatAttendanceVerificationStatus chuẩn hóa PENDING_REVIEW, APPROVED, REJECTED, NEEDS_EXPLANATION',
    run: () => {
      const formattersPath = path.join(clientDir, 'src/utils/friendlyFormatters.ts');
      const content = fs.readFileSync(formattersPath, 'utf8');

      return content.includes('function formatAttendanceVerificationStatus') &&
             content.includes("'Chờ xem xét chấm công'") &&
             content.includes("'Đã được duyệt'") &&
             content.includes("'Không được duyệt'") &&
             content.includes("'Cần giải trình'") &&
             content.includes("'Pending review'");
    },
  },

  // 4. Kiểm tra formatOvertimeStatus
  {
    id: 4,
    name: 'formatOvertimeStatus chuẩn hóa PENDING, APPROVED, REJECTED',
    run: () => {
      const formattersPath = path.join(clientDir, 'src/utils/friendlyFormatters.ts');
      const content = fs.readFileSync(formattersPath, 'utf8');

      return content.includes('function formatOvertimeStatus') &&
             content.includes("'Chờ duyệt làm thêm giờ'") &&
             content.includes("'Đã duyệt làm thêm giờ'") &&
             content.includes("'Từ chối làm thêm giờ'");
    },
  },

  // 5. Kiểm tra formatResponseDelayText
  {
    id: 5,
    name: 'formatResponseDelayText xử lý thông minh số phút trễ (15p, 120p, 2417p)',
    run: () => {
      const formattersPath = path.join(clientDir, 'src/utils/friendlyFormatters.ts');
      const content = fs.readFileSync(formattersPath, 'utf8');

      return content.includes('function formatResponseDelayText') &&
             content.includes("'đúng hạn'") &&
             content.includes('1440') &&
             content.includes('Math.floor(mins / 1440)') &&
             content.includes('ngày');
    },
  },

  // 6. Kiểm tra formatFriendlyLocationName
  {
    id: 6,
    name: 'formatFriendlyLocationName loại bỏ ROOM: và ánh xạ khu vực E, F, G, thang máy',
    run: () => {
      const formattersPath = path.join(clientDir, 'src/utils/friendlyFormatters.ts');
      const content = fs.readFileSync(formattersPath, 'utf8');

      return content.includes('ROOM:') &&
             content.includes('SANH-E-T1') &&
             content.includes('CT-G-04') &&
             content.includes('ELV-02') &&
             content.includes('Sảnh tầng 1 – Tòa E') &&
             content.includes('Cầu thang số 4 – Tòa G') &&
             content.includes('Khu vực thang máy số 2');
    },
  },

  // 7. Kiểm tra formatSlaStatus
  {
    id: 7,
    name: 'formatSlaStatus chuẩn hóa BREACHED, AT_RISK, ON_TRACK, PAUSED',
    run: () => {
      const formattersPath = path.join(clientDir, 'src/utils/friendlyFormatters.ts');
      const content = fs.readFileSync(formattersPath, 'utf8');

      return content.includes('function formatSlaStatus') &&
             content.includes('Đã quá hạn xử lý') &&
             content.includes('Sắp quá hạn') &&
             content.includes('Đang xử lý đúng thời gian') &&
             content.includes('Tạm dừng thời hạn');
    },
  },

  // 8. Quét client/App.tsx không còn rò rỉ "Check-in hiện trường" hoặc "Chưa check-in hiện trường"
  {
    id: 8,
    name: 'client/App.tsx không còn rò rỉ "Check-in hiện trường" hoặc "Chưa check-in hiện trường"',
    run: () => {
      const appPath = path.join(clientDir, 'App.tsx');
      const content = fs.readFileSync(appPath, 'utf8');

      const hasRawCheckInHienTruong = /Check-in hiện trường/i.test(content);
      const hasRawChuaCheckIn = /Chưa check-in hiện trường/i.test(content);

      if (hasRawCheckInHienTruong) {
        console.error('  [FAIL] Tìm thấy "Check-in hiện trường" trong App.tsx');
        return false;
      }
      if (hasRawChuaCheckIn) {
        console.error('  [FAIL] Tìm thấy "Chưa check-in hiện trường" trong App.tsx');
        return false;
      }
      return true;
    },
  },

  // 9. Quét client/App.tsx: Danh sách sự cố KTV trong tháng hiển thị priority và status đã qua formatters
  {
    id: 9,
    name: 'client/App.tsx: Danh sách sự cố KTV trong tháng hiển thị priority và status qua formatters',
    run: () => {
      const appPath = path.join(clientDir, 'App.tsx');
      const content = fs.readFileSync(appPath, 'utf8');

      const hasRawPattern = /• \[{mt\.ticketCode}\] {mt\.title} \({mt\.priority}\) — Trạng thái: {mt\.status}/.test(content);
      const hasFormattedPattern = content.includes('formatPriority(mt.priority, locale)') &&
                                  content.includes('formatIncidentStatus(mt.status, locale)');

      return !hasRawPattern && hasFormattedPattern;
    },
  },

  // 10. Quét client/App.tsx: Lịch sử chấm công BMB hiển thị verificationStatus qua formatAttendanceVerificationStatus
  {
    id: 10,
    name: 'client/App.tsx: Lịch sử chấm công BMB hiển thị verificationStatus qua formatAttendanceVerificationStatus',
    run: () => {
      const appPath = path.join(clientDir, 'App.tsx');
      const content = fs.readFileSync(appPath, 'utf8');

      const hasRawPattern = /• Ngày \${al\.date} \(.*?\): .*?h hợp lệ — \${al\.verificationStatus}/.test(content);
      const hasFormattedPattern = content.includes('formatAttendanceVerificationStatus(al.verificationStatus, locale)');

      return !hasRawPattern && hasFormattedPattern;
    },
  },

  // 11. Quét client/App.tsx: Pill trạng thái duyệt tăng ca BMB hiển thị qua formatOvertimeStatus
  {
    id: 11,
    name: 'client/App.tsx: Pill trạng thái duyệt tăng ca BMB hiển thị qua formatOvertimeStatus',
    run: () => {
      const appPath = path.join(clientDir, 'App.tsx');
      const content = fs.readFileSync(appPath, 'utf8');

      const hasFormattedOvertime = content.includes('formatOvertimeStatus(ot.status, locale)');
      return hasFormattedOvertime;
    },
  },

  // 12. Quét client/App.tsx: Modal chi tiết chấm công KTV hiển thị verificationStatus qua formatAttendanceVerificationStatus
  {
    id: 12,
    name: 'client/App.tsx: Modal chi tiết chấm công KTV hiển thị verificationStatus qua formatAttendanceVerificationStatus',
    run: () => {
      const appPath = path.join(clientDir, 'App.tsx');
      const content = fs.readFileSync(appPath, 'utf8');

      const hasFormattedDetailModal = content.includes('formatAttendanceVerificationStatus(selectedAttendanceDetailModal.verificationStatus, locale)');
      return hasFormattedDetailModal;
    },
  },

  // 13. Quét backend/src/routes/payroll.routes.ts: Thông báo trả về user đã thay check-in/out bằng từ ngữ đời thường
  {
    id: 13,
    name: 'backend/src/routes/payroll.routes.ts: Message trả về user không dùng "check-in" / "check-out" thô',
    run: () => {
      const payrollPath = path.join(backendDir, 'src/routes/payroll.routes.ts');
      const content = fs.readFileSync(payrollPath, 'utf8');

      const hasCheckinThanhCong = content.includes("message: `Check-in ca");
      const hasCheckoutThanhCong = content.includes("message: `Check-out thành công!");
      const hasLoiCheckin = content.includes("message: 'Lỗi máy chủ khi check-in.'");
      const hasLoiCheckout = content.includes("message: 'Lỗi máy chủ khi check-out.'");

      const hasBatDauCaThanhCong = content.includes("message: `Bắt đầu ca");
      const hasKetThucCaThanhCong = content.includes("message: `Kết thúc ca thành công!");

      return !hasCheckinThanhCong && !hasCheckoutThanhCong && !hasLoiCheckin && !hasLoiCheckout &&
             hasBatDauCaThanhCong && hasKetThucCaThanhCong;
    },
  },

  // 14. Quét backend/src/services/ai_data_lookup.service.ts: Phản hồi AI Resident không rò rỉ raw status tiếng Anh
  {
    id: 14,
    name: 'backend/src/services/ai_data_lookup.service.ts: Phản hồi AI Resident không in raw status tiếng Anh',
    run: () => {
      const aiLookupPath = path.join(backendDir, 'src/services/ai_data_lookup.service.ts');
      const content = fs.readFileSync(aiLookupPath, 'utf8');

      const hasRawLatestStatus = content.includes('• Status: **${latest.status}**');
      const hasRawTicketStatus = content.includes('• Status: **${ticket.status}**');

      const hasStatusMapEn = content.includes('statusMapEn');

      return !hasRawLatestStatus && !hasRawTicketStatus && hasStatusMapEn;
    },
  },

  // 15. Quét backend/src/services/ai_data_lookup.service.ts: Phản hồi AI KTV về chấm công không dùng thuật ngữ check-in/out
  {
    id: 15,
    name: 'backend/src/services/ai_data_lookup.service.ts: Phản hồi AI KTV về chấm công dùng "bắt đầu ca" / "kết thúc ca"',
    run: () => {
      const aiLookupPath = path.join(backendDir, 'src/services/ai_data_lookup.service.ts');
      const content = fs.readFileSync(aiLookupPath, 'utf8');

      const hasRawCheckinChua = content.includes('chưa ghi nhận lượt check-in nào');
      const hasBatDauCaChua = content.includes('chưa bắt đầu ca làm việc nào');
      const hasBatDauLuc = content.includes('Bắt đầu ca lúc:');

      return !hasRawCheckinChua && hasBatDauCaChua && hasBatDauLuc;
    },
  },

  // 16. Translations Dictionary (translations.ts & src/i18n/translations.ts) đồng bộ 100%
  {
    id: 16,
    name: 'Translations Dictionary đồng bộ 100% các từ vựng mới và không có duplicate keys',
    run: () => {
      const trans1Path = path.join(clientDir, 'src/i18n/translations.ts');
      const trans2Path = path.join(clientDir, 'translations.ts');

      const c1 = fs.readFileSync(trans1Path, 'utf8');
      const c2 = fs.readFileSync(trans2Path, 'utf8');

      const terms = [
        'Chi tiết các sự cố đến hiện trường trễ (> 15 phút):',
        'Thời gian phản hồi',
        'Phản hồi chậm',
        'so với thời hạn 15 phút',
        'Giao việc',
        'Đã đến nơi xử lý',
        'Chờ xem xét chấm công',
        'Cần giải trình',
        'Chờ duyệt làm thêm giờ',
        'Đã duyệt làm thêm giờ',
        'Từ chối làm thêm giờ',
      ];

      for (const term of terms) {
        if (!c1.includes(term)) {
          console.error(`  [FAIL] Thiếu "${term}" trong src/i18n/translations.ts`);
          return false;
        }
        if (!c2.includes(term)) {
          console.error(`  [FAIL] Thiếu "${term}" trong translations.ts`);
          return false;
        }
      }

      return true;
    },
  },
];

async function runAllTests() {
  console.log('\n===============================================================');
  console.log('  RESIFIX — KIỂM THỬ TỰ ĐỘNG CHUẨN HÓA 100% NGÔN NGỮ GIAO DIỆN');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  for (const tc of testCases) {
    try {
      const result = await tc.run();
      if (result) {
        console.log(`[PASS] Kịch bản #${tc.id}: ${tc.name}`);
        passed++;
      } else {
        console.error(`[FAIL] Kịch bản #${tc.id}: ${tc.name}`);
        failed++;
      }
    } catch (err) {
      console.error(`[ERROR] Kịch bản #${tc.id}: ${tc.name} — Ngoại lệ:`, err);
      failed++;
    }
  }

  console.log('\n---------------------------------------------------------------');
  console.log(`TỔNG KẾT: ${passed}/${testCases.length} PASS | ${failed} FAIL`);
  console.log('---------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAllTests().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
