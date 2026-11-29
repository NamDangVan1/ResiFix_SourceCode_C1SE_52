import { AppLocale, translateUiText } from '../i18n/translations';

/**
 * RESIFIX FRIENDLY UI FORMATTERS
 * Chuẩn hóa toàn bộ nhãn kỹ thuật, trạng thái sự cố, thời hạn xử lý (SLA),
 * chấm công và mã khu vực sang ngôn ngữ đời thường, gần gũi cho người dùng phổ thông.
 */

// Bảng ánh xạ mã khu vực kỹ thuật sang tên đời thường, dễ hiểu
const AREA_FRIENDLY_NAMES: Record<string, { vi: string; en: string }> = {
  // Tòa E
  'SANH-E-T1': { vi: 'Sảnh tầng 1 – Tòa E', en: 'Lobby Floor 1 – Block E' },
  'THUONG-E': { vi: 'Tầng thượng – Tòa E', en: 'Rooftop – Block E' },
  'CT-E-01': { vi: 'Cầu thang số 1 – Tòa E', en: 'Staircase 1 – Block E' },
  'CT-E-02': { vi: 'Cầu thang số 2 – Tòa E', en: 'Staircase 2 – Block E' },
  'CT-E-03': { vi: 'Cầu thang số 3 – Tòa E', en: 'Staircase 3 – Block E' },
  'CT-E-04': { vi: 'Cầu thang số 4 – Tòa E', en: 'Staircase 4 – Block E' },

  // Tòa F
  'SANH-F-T1': { vi: 'Sảnh tầng 1 – Tòa F', en: 'Lobby Floor 1 – Block F' },
  'THUONG-F': { vi: 'Tầng thượng – Tòa F', en: 'Rooftop – Block F' },
  'CT-F-01': { vi: 'Cầu thang số 1 – Tòa F', en: 'Staircase 1 – Block F' },
  'CT-F-02': { vi: 'Cầu thang số 2 – Tòa F', en: 'Staircase 2 – Block F' },
  'CT-F-03': { vi: 'Cầu thang số 3 – Tòa F', en: 'Staircase 3 – Block F' },
  'CT-F-04': { vi: 'Cầu thang số 4 – Tòa F', en: 'Staircase 4 – Block F' },

  // Tòa G
  'SANH-G-T1': { vi: 'Sảnh tầng 1 – Tòa G', en: 'Lobby Floor 1 – Block G' },
  'THUONG-G': { vi: 'Tầng thượng – Tòa G', en: 'Rooftop – Block G' },
  'CT-G-01': { vi: 'Cầu thang số 1 – Tòa G', en: 'Staircase 1 – Block G' },
  'CT-G-02': { vi: 'Cầu thang số 2 – Tòa G', en: 'Staircase 2 – Block G' },
  'CT-G-03': { vi: 'Cầu thang số 3 – Tòa G', en: 'Staircase 3 – Block G' },
  'CT-G-04': { vi: 'Cầu thang số 4 – Tòa G', en: 'Staircase 4 – Block G' },

  // Thang máy & khu vực mẫu khác
  'ELV-01': { vi: 'Khu vực thang máy số 1', en: 'Elevator Area 1' },
  'ELV-02': { vi: 'Khu vực thang máy số 2', en: 'Elevator Area 2' },
  'SANH-01': { vi: 'Sảnh chính tòa nhà', en: 'Main Lobby' },
  'HL-01': { vi: 'Hành lang tầng 1', en: 'Floor 1 Hallway' },
  'HL-02': { vi: 'Hành lang tầng 2', en: 'Floor 2 Hallway' },
};

/**
 * 1. ĐỊNH DẠNG TRẠNG THÁI SỰ CỐ SANG TỪ NGỮ ĐỜI THƯỜNG
 * - PENDING → Chờ duyệt
 * - ASSIGNED → Đã giao kỹ thuật viên
 * - IN_PROGRESS → Đang xử lý
 * - COMPLETED → Đã sửa xong
 * - CLOSED → Đã đóng
 */
export function formatIncidentStatus(status?: string | null, locale: AppLocale = 'vi'): string {
  const isEn = locale === 'en';
  if (!status) return isEn ? 'In progress' : 'Đang xử lý';

  const clean = String(status).trim().toUpperCase();

  switch (clean) {
    case 'PENDING':
    case 'CHỜ TIẾP NHẬN':
    case 'CHỜ DUYỆT':
      return isEn ? 'Pending approval' : 'Chờ duyệt';

    case 'UNASSIGNED':
    case 'CHƯA PHÂN CÔNG':
    case 'CHƯA GIAO VIỆC':
      return isEn ? 'Unassigned' : 'Chưa phân công';

    case 'ASSIGNED':
    case 'ĐÃ PHÂN CÔNG':
    case 'ĐÃ GIAO KỸ THUẬT VIÊN':
    case 'ĐÃ GIAO VIỆC':
      return isEn ? 'Assigned to technician' : 'Đã giao kỹ thuật viên';

    case 'IN_PROGRESS':
    case 'ĐANG TIẾN HÀNH':
    case 'ĐANG SỬA':
    case 'ĐANG XỬ LÝ':
      return isEn ? 'In progress' : 'Đang xử lý';

    case 'COMPLETED':
    case 'HOÀN THÀNH':
    case 'CHỜ NGHIỆM THU':
    case 'ĐÃ SỬA XONG':
      return isEn ? 'Repairs completed' : 'Đã sửa xong';

    case 'CLOSED':
    case 'ĐÃ ĐÓNG':
    case 'ĐÃ NGHIỆM THU':
      return isEn ? 'Closed' : 'Đã đóng';

    case 'CANCELLED':
    case 'REJECTED':
    case 'ĐÃ HỦY':
    case 'TỪ CHỐI':
      return isEn ? 'Cancelled / Rejected' : 'Đã hủy / Từ chối';

    default:
      return clean;
  }
}

/**
 * Lấy màu sắc phù hợp cho Status Badge
 */
export function getStatusBadgeTheme(status?: string | null): { bg: string; fg: string; borderColor?: string } {
  const clean = String(status || '').trim().toUpperCase();
  switch (clean) {
    case 'PENDING':
      return { bg: '#FEF3C7', fg: '#D97706', borderColor: '#FDE68A' };
    case 'ASSIGNED':
      return { bg: '#DBEAFE', fg: '#2563EB', borderColor: '#BFDBFE' };
    case 'IN_PROGRESS':
      return { bg: '#E0E7FF', fg: '#4F46E5', borderColor: '#C7D2FE' };
    case 'COMPLETED':
      return { bg: '#D1FAE5', fg: '#059669', borderColor: '#A7F3D0' };
    case 'CLOSED':
      return { bg: '#F1F5F9', fg: '#475569', borderColor: '#E2E8F0' };
    case 'CANCELLED':
    case 'REJECTED':
      return { bg: '#FEE2E2', fg: '#DC2626', borderColor: '#FECACA' };
    default:
      return { bg: '#F1F5F9', fg: '#475569', borderColor: '#E2E8F0' };
  }
}

/**
 * 2. ĐỊNH DẠNG THỜI GIAN XỬ LÝ (SLA) SANG TỪ NGỮ THÂN THIỆN
 * - SLA Overdue / BREACHED → Đã quá hạn xử lý
 * - SLA Due Soon / AT_RISK → Sắp quá hạn
 * - Within SLA / ON_TRACK → Đang xử lý đúng thời gian
 * - PAUSED → Tạm dừng thời hạn
 * - Escalation Level 3 → Mức ưu tiên cao
 */
export function formatSlaStatus(statusOrLabel?: string | null, locale: AppLocale = 'vi'): string {
  const isEn = locale === 'en';
  if (!statusOrLabel) return isEn ? 'On time' : 'Đang xử lý đúng thời gian';

  const clean = String(statusOrLabel).trim().toUpperCase();

  if (clean === 'BREACHED' || clean.includes('OVERDUE') || clean.includes('QUÁ HẠN')) {
    return isEn ? 'Overdue' : 'Đã quá hạn xử lý';
  }

  if (clean === 'AT_RISK' || clean.includes('WARNING') || clean.includes('DUE SOON') || clean.includes('SẮP QUÁ HẠN')) {
    return isEn ? 'Due soon' : 'Sắp quá hạn';
  }

  if (clean === 'ON_TRACK' || clean.includes('WITHIN') || clean.includes('ON TIME') || clean.includes('ĐÚNG HẠN')) {
    return isEn ? 'On time' : 'Đang xử lý đúng thời gian';
  }

  if (clean === 'PAUSED' || clean.includes('TẠM DỪNG')) {
    return isEn ? 'Paused' : 'Tạm dừng thời hạn';
  }

  return clean;
}

/**
 * 3. ĐỊNH DẠNG CHẤM CÔNG (CHECK-IN / CHECK-OUT) SANG TỪ NGỮ THÂN THIỆN
 * - Check-in → Bắt đầu ca
 * - Check-out → Kết thúc ca
 * - On duty → Đang trực
 * - Off duty → Đã kết thúc ca
 */
export function formatAttendanceStatus(type?: string | null, locale: AppLocale = 'vi'): string {
  const isEn = locale === 'en';
  if (!type) return '';

  const clean = String(type).trim().toUpperCase();

  if (clean === 'CHECK_IN' || clean === 'CHECK-IN' || clean === 'CHECKIN' || clean.includes('VÀO CA')) {
    return isEn ? 'Start shift' : 'Bắt đầu ca';
  }

  if (clean === 'CHECK_OUT' || clean === 'CHECK-OUT' || clean === 'CHECKOUT' || clean.includes('TAN CA')) {
    return isEn ? 'End shift' : 'Kết thúc ca';
  }

  if (clean === 'ON_DUTY' || clean === 'ON DUTY' || clean.includes('ĐANG TRỰC')) {
    return isEn ? 'On duty' : 'Đang trực';
  }

  if (clean === 'OFF_DUTY' || clean === 'OFF DUTY' || clean.includes('KẾT THÚC') || clean.includes('NGOÀI CA')) {
    return isEn ? 'Off duty' : 'Đã kết thúc ca';
  }

  return clean;
}

/**
 * 4. ĐỊNH DẠNG XÁC THỰC (VERIFICATION)
 * - QR verified → Đã xác thực mã QR
 * - GPS valid → Vị trí hợp lệ
 * - Out of bounds → Ngoài phạm vi cho phép
 */
export function formatVerificationStatus(type?: string | null, locale: AppLocale = 'vi'): string {
  const isEn = locale === 'en';
  if (!type) return '';

  const clean = String(type).trim().toUpperCase();

  if (clean.includes('QR') || clean.includes('TEM')) {
    return isEn ? 'QR code verified' : 'Đã xác thực mã QR';
  }

  if (clean.includes('GPS_VALID') || clean.includes('VALID') || clean.includes('HỢP LỆ')) {
    return isEn ? 'Valid location' : 'Vị trí hợp lệ';
  }

  if (clean.includes('OUT_OF_BOUNDS') || clean.includes('NGOÀI') || clean.includes('BẤT THƯỜNG')) {
    return isEn ? 'Out of range' : 'Ngoài phạm vi cho phép';
  }

  return clean;
}

/**
 * 5. LOẠI BỎ HOÀN TOÀN MÃ KHU VỰC KỸ THUẬT (ELV-02, CT-G-04, ROOM:E105...)
 * Chỉ hiển thị tên dễ hiểu cho người dùng:
 * - ELV-02 → Khu vực thang máy số 2
 * - SANH-E-T1 → Sảnh tầng 1 – Tòa E
 * - CT-G-04 → Cầu thang số 4 – Tòa G
 * - ROOM:E105 → Căn hộ E105
 */
export function formatFriendlyLocationName(rawLocation?: string | null, locale: AppLocale = 'vi'): string {
  if (!rawLocation || typeof rawLocation !== 'string') return '';

  const trimmed = rawLocation.trim();
  const isEn = locale === 'en';

  if (!isEn) {
    let res = trimmed;
    res = res.replace(/ROOM:([A-Za-z0-9_-]+)/gi, 'Căn hộ $1');
    for (const [code, names] of Object.entries(AREA_FRIENDLY_NAMES)) {
      if (res.toUpperCase().includes(code)) {
        res = res.replace(new RegExp(code, 'gi'), names.vi);
      }
    }
    return res;
  }

  // EN handling: map codes first
  let res = trimmed;
  for (const [code, names] of Object.entries(AREA_FRIENDLY_NAMES)) {
    if (res.toUpperCase().includes(code)) {
      res = res.replace(new RegExp(code, 'gi'), names.en);
    }
  }

  // Token translations (from most specific phrase to least specific)
  res = res.replace(/Đại học Duy Tân,\s*Hòa Khánh Nam,\s*Đà Nẵng/gi, 'Duy Tan University, Hoa Khanh Nam, Da Nang');
  res = res.replace(/Đại\s*học\s*Duy\s*Tân/gi, 'Duy Tan University');
  res = res.replace(/Tòa nhà ResiFix SkyView/gi, 'ResiFix SkyView Building');
  res = res.replace(/Hầm gửi xe\s*([A-Za-z0-9_-]+)?/gi, (m, g1) => g1 ? `Basement Parking ${g1}` : 'Basement Parking');
  res = res.replace(/Hành lang khu\s+([A-Za-z0-9_-]+)/gi, 'Block $1 Hallway');
  res = res.replace(/Sảnh đón\s+([A-Za-z0-9_-]+)/gi, 'Reception Lobby $1');
  res = res.replace(/Phòng vệ sinh\b/gi, 'Restroom');
  res = res.replace(/ROOM:([A-Za-z0-9_-]+)/gi, 'Apartment $1');
  res = res.replace(/\bCăn hộ\s+([A-Za-z0-9_-]+)/gi, 'Apartment $1');
  res = res.replace(/\bPhòng\s+([A-Za-z0-9_-]+)/gi, 'Room $1');
  res = res.replace(/\bTháp\s+([A-Za-z0-9_-]+)/gi, 'Tower $1');
  res = res.replace(/\bTháp\b/gi, 'Tower');
  res = res.replace(/\bTòa\s+([A-Za-z0-9_ -]+?)(?=(?:,\s*Tầng|\s*-\s*Tầng|\s*\())/gi, 'Block $1');
  res = res.replace(/\bTòa\s+([A-Za-z0-9_-]+)/gi, 'Block $1');
  res = res.replace(/\bSảnh tầng\s+([A-Za-z0-9_-]+)/gi, 'Lobby Floor $1');
  res = res.replace(/\bSảnh\s+T(\d+)/gi, 'Lobby Floor $1');
  res = res.replace(/\bTầng thượng\b/gi, 'Rooftop');
  res = res.replace(/\bTầng\s+([A-Za-z0-9_-]+)/gi, 'Floor $1');
  res = res.replace(/\bSảnh thang máy\b/gi, 'Elevator Lobby');
  res = res.replace(/\bKhu vực thang máy\b/gi, 'Elevator Area');
  res = res.replace(/\bSảnh chính\b/gi, 'Main Lobby');
  res = res.replace(/\bSảnh\b/gi, 'Lobby');
  res = res.replace(/\bThang máy\b/gi, 'Elevator');
  res = res.replace(/\bKhu vực:\s*/gi, 'Area: ');
  res = res.replace(/\bVị trí:\s*/gi, 'Location: ');
  res = res.replace(/\bThiết bị:\s*/gi, 'Equipment: ');
  res = res.replace(/\bMã\s+(?:thiết\s+bị|Equipment):\s*/gi, 'Equipment Code: ');
  res = res.replace(/\bMã\s+thiết\s+bị:\s*/gi, 'Equipment Code: ');
  res = res.replace(/\bMã\s+khu\s+vực:\s*/gi, 'Area Code: ');
  res = res.replace(/\bMã:\s*/gi, 'Code: ');
  res = res.replace(/\bHành lang\b/gi, 'Hallway');
  res = res.replace(/\bCầu thang\s+([A-Za-z0-9_-]+)/gi, 'Staircase $1');
  res = res.replace(/\bCầu thang\b/gi, 'Staircase');
  res = res.replace(/\bCơ sở\s+/gi, 'Campus ');

  return res;
}

/**
 * 6. ĐỊNH DẠNG MỨC ĐỘ ƯU TIÊN SỰ CỐ SANG TỪ NGỮ ĐỜI THƯỜNG
 * - HIGH → Mức độ cao
 * - MEDIUM → Mức độ trung bình
 * - LOW → Mức độ thấp
 * - URGENT / CRITICAL → Khẩn cấp
 */
export function formatPriority(priority?: string | null, locale: AppLocale = 'vi'): string {
  const isEn = locale === 'en';
  if (!priority) return isEn ? 'Medium' : 'Mức độ trung bình';

  const clean = String(priority).trim().toUpperCase();

  switch (clean) {
    case 'HIGH':
    case 'CAO':
    case 'MỨC CAO':
    case 'MỨC ĐỘ CAO':
      return isEn ? 'High priority' : 'Mức độ cao';

    case 'MEDIUM':
    case 'TRUNG BÌNH':
    case 'TB':
    case 'MỨC TRUNG BÌNH':
    case 'MỨC ĐỘ TRUNG BÌNH':
      return isEn ? 'Medium priority' : 'Mức độ trung bình';

    case 'LOW':
    case 'THẤP':
    case 'MỨC THẤP':
    case 'MỨC ĐỘ THẤP':
      return isEn ? 'Low priority' : 'Mức độ thấp';

    case 'URGENT':
    case 'CRITICAL':
    case 'KHẨN CẤP':
      return isEn ? 'Urgent' : 'Khẩn cấp';

    default:
      return clean;
  }
}

/**
 * 7. ĐỊNH DẠNG TRẠNG THÁI XÉT DUYỆT CHẤM CÔNG (ATTENDANCE VERIFICATION)
 * - PENDING_REVIEW → Chờ xem xét chấm công
 * - APPROVED / VERIFIED → Đã được duyệt
 * - REJECTED → Không được duyệt
 * - NEEDS_EXPLANATION → Cần giải trình
 * - AUTO_APPROVED → Tự động duyệt
 */
export function formatAttendanceVerificationStatus(status?: string | null, locale: AppLocale = 'vi'): string {
  const isEn = locale === 'en';
  if (!status) return isEn ? 'Pending review' : 'Chờ xem xét chấm công';

  const clean = String(status).trim().toUpperCase();

  switch (clean) {
    case 'PENDING_REVIEW':
    case 'PENDING':
    case 'CHỜ DUYỆT':
    case 'CHỜ XEM XÉT':
      return isEn ? 'Pending review' : 'Chờ xem xét chấm công';

    case 'APPROVED':
    case 'VERIFIED':
    case 'ĐÃ DUYỆT':
    case 'HỢP LỆ':
      return isEn ? 'Approved' : 'Đã được duyệt';

    case 'REJECTED':
    case 'TỪ CHỐI':
    case 'KHÔNG HỢP LỆ':
      return isEn ? 'Rejected' : 'Không được duyệt';

    case 'NEEDS_EXPLANATION':
    case 'CẦN GIẢI TRÌNH':
      return isEn ? 'Needs explanation' : 'Cần giải trình';

    case 'AUTO_APPROVED':
      return isEn ? 'Auto-approved' : 'Tự động duyệt';

    default:
      return clean;
  }
}

/**
 * 8. ĐỊNH DẠNG TRẠNG THÁI YÊU CẦU LÀM THÊM GIỜ (OVERTIME / OT)
 * - PENDING → Chờ duyệt làm thêm giờ
 * - APPROVED → Đã duyệt làm thêm giờ
 * - REJECTED → Từ chối làm thêm giờ
 */
export function formatOvertimeStatus(status?: string | null, locale: AppLocale = 'vi'): string {
  const isEn = locale === 'en';
  if (!status) return isEn ? 'Pending approval' : 'Chờ duyệt làm thêm giờ';

  const clean = String(status).trim().toUpperCase();

  switch (clean) {
    case 'APPROVED':
    case 'ĐÃ DUYỆT':
      return isEn ? 'Approved' : 'Đã duyệt làm thêm giờ';

    case 'REJECTED':
    case 'TỪ CHỐI':
      return isEn ? 'Rejected' : 'Từ chối làm thêm giờ';

    case 'CANCELLED':
    case 'ĐÃ HỦY':
      return isEn ? 'Cancelled' : 'Đã hủy làm thêm giờ';

    case 'PENDING':
    case 'CHỜ DUYỆT':
    default:
      return isEn ? 'Pending approval' : 'Chờ duyệt làm thêm giờ';
  }
}

/**
 * 9. ĐỊNH DẠNG ĐỘ TRỄ PHẢN HỒI HIỆN TRƯỜNG DỄ ĐỌC
 * Thay thế chuỗi kỹ thuật "Trễ 2417 phút so với ngưỡng 15p" bằng diễn giải thời gian tự nhiên.
 * Ví dụ: 2417 phút -> 2.417 phút (1 ngày 16 giờ 17 phút)
 */
export function formatResponseDelayText(lateMinutes?: number | null, locale: AppLocale = 'vi'): string {
  const isEn = locale === 'en';
  const mins = Math.max(0, Math.round(Number(lateMinutes || 0)));

  if (mins === 0) {
    return isEn ? 'on time' : 'đúng hạn';
  }

  if (mins < 60) {
    return isEn ? `${mins} minutes` : `${mins} phút`;
  }

  if (mins < 1440) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (m === 0) {
      return isEn ? `${h} hours` : `${h} giờ`;
    }
    return isEn ? `${h} hours ${m} mins` : `${h} giờ ${m} phút`;
  }

  // Trên 24 giờ
  const days = Math.floor(mins / 1440);
  const remMinutes = mins % 1440;
  const hours = Math.floor(remMinutes / 60);
  const m = remMinutes % 60;

  const formattedMins = isEn ? mins.toLocaleString('en-US') : mins.toLocaleString('vi-VN');
  const durationDesc = isEn
    ? `${days}d ${hours}h ${m}m`
    : `${days} ngày ${hours} giờ ${m} phút`;

  return isEn
    ? `${formattedMins} minutes (${durationDesc})`
    : `${formattedMins} phút (${durationDesc})`;
}

/**
 * 10. ĐỊNH DẠNG TIỀN TỆ THEO LOCALE (VND / đ)
 * Giữ nguyên giá trị thật và đơn vị VND, không tự ý chuyển sang USD.
 */
export function formatCurrency(amount?: number | null, locale: AppLocale = 'vi'): string {
  const num = Math.round(Number(amount || 0));
  if (locale === 'en') {
    return `${num.toLocaleString('en-US')} VND`;
  }
  return `${num.toLocaleString('vi-VN')} đ`;
}

/**
 * 11. ĐỊNH DẠNG NGÀY THEO LOCALE
 */
export function formatDate(
  date?: string | Date | number | null,
  locale: AppLocale = 'vi',
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return '—';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(locale === 'en' ? 'en-US' : 'vi-VN', options);
}

/**
 * 12. ĐỊNH DẠNG GIỜ THEO LOCALE
 */
export function formatTime(
  date?: string | Date | number | null,
  locale: AppLocale = 'vi',
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return '—';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString(locale === 'en' ? 'en-US' : 'vi-VN', options);
}

/**
 * 13. ĐỊNH DẠNG NGÀY GIỜ THEO LOCALE
 */
export function formatDateTime(
  date?: string | Date | number | null,
  locale: AppLocale = 'vi'
): string {
  if (!date) return '—';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN');
}

/**
 * 14. ĐỊNH DẠNG TÊN TÒA NHÀ THEO LOCALE
 * Tòa E -> Block E
 */
export function formatBuildingBlock(block?: string | null, locale: AppLocale = 'vi'): string {
  if (!block) return '---';
  if (locale === 'en') {
    return block.replace(/^Tòa\s*/i, 'Block ').replace(/^Tòa/i, 'Block');
  }
  return block;
}

export function formatFloor(floor?: string | number | null, locale: AppLocale = 'vi'): string {
  if (floor === undefined || floor === null || floor === '') return '';
  const s = String(floor).trim();
  const isEn = locale === 'en';
  if (/^Tầng\s+(.+)$/i.test(s)) {
    const num = s.replace(/^Tầng\s+/i, '');
    return isEn ? `Floor ${num}` : `Tầng ${num}`;
  }
  return isEn ? `Floor ${s}` : `Tầng ${s}`;
}

/**
 * 15. ĐỊNH DẠNG HIỂN THỊ CĂN HỘ THEO LOCALE
 * Căn hộ E303 • Tòa E (vi) -> Apartment E303 • Block E (en)
 */
export function formatApartmentDisplay(
  aptCode?: string | null,
  block?: string | null,
  locale: AppLocale = 'vi'
): string {
  const code = aptCode || '---';
  const b = formatBuildingBlock(block, locale);
  if (locale === 'en') {
    return `Apartment ${code} • ${b}`;
  }
  return `Căn hộ ${code} • ${b}`;
}

/**
 * 16. HỖ TRỢ SỐ ÍT / SỐ NHIỀU TIẾNG ANH (PLURALIZATION)
 */
export function formatPlural(
  count: number,
  singularKey: string,
  pluralKey: string,
  locale: AppLocale = 'vi'
): string {
  if (locale === 'en') {
    return count === 1 ? `1 ${singularKey}` : `${count} ${pluralKey}`;
  }
  return `${count} ${singularKey}`;
}

/**
 * 17. ĐỊNH DẠNG TIÊU ĐỀ SỰ CỐ ĐỘNG THEO LOCALE
 * "Sự cố tại Khu vực Thang máy Tầng 1" -> "Incident at Elevator Area Floor 1"
 * "Sự cố tại Căn hộ A-1204" -> "Incident in Apartment A-1204"
 */
export function formatIncidentTitle(title?: string | null, locale: AppLocale = 'vi'): string {
  if (!title || typeof title !== 'string') return '';
  const trimmed = title.trim();
  if (locale === 'vi') return trimmed;

  // Helper mapping for unit types
  const unitTypeMap: Record<string, string> = {
    'căn hộ': 'Apartment',
    'phòng': 'Room',
    'studio': 'Studio',
    'văn phòng': 'Office',
    'biệt thự': 'Villa',
    'penthouse': 'Penthouse'
  };

  // 1. "Sự cố [Loại căn] [Mã] (Tòa [Tên], Tầng [Số])"
  const unitDetailedMatch = trimmed.match(/^Sự cố\s+(?:tại\s+)?(Căn hộ|Phòng|Studio|Văn phòng|Biệt thự|Penthouse)\s+([A-Za-z0-9_.-]+)(?:[\s–-]+(?:Tầng\s+([A-Za-z0-9_-]+))?[\s–-]+(?:(?:Tòa|Tháp|Block)\s+([^,)]+))?)?(?:\s*\((?:(?:Tòa|Tháp|Block)\s+([^,)]+))?(?:,\s*Tầng\s+([A-Za-z0-9_-]+))?\))?/i);
  if (unitDetailedMatch) {
    const rawType = unitDetailedMatch[1].toLowerCase();
    const enType = unitTypeMap[rawType] || 'Room';
    const code = unitDetailedMatch[2];
    const floor = unitDetailedMatch[3] || unitDetailedMatch[6];
    const block = (unitDetailedMatch[4] || unitDetailedMatch[5] || '').trim();
    let locationSuffix = '';
    if (block && floor) {
      locationSuffix = ` (Block ${block}, Floor ${floor})`;
    } else if (block) {
      locationSuffix = ` (Block ${block})`;
    } else if (floor) {
      locationSuffix = ` (Floor ${floor})`;
    }
    return `Issue in ${enType} ${code}${locationSuffix}`;
  }

  // 3. "Sự cố tại [vị trí]" -> "Incident at [location]"
  const areaMatch = trimmed.match(/^Sự cố tại\s+(.+)$/i);
  if (areaMatch) {
    const friendlyLoc = formatFriendlyLocationName(areaMatch[1], 'en');
    return `Incident at ${friendlyLoc}`;
  }

  // 4. "Sự cố mới: X" -> "New incident: X"
  const newMatch = trimmed.match(/^Sự cố mới:\s*(.+)$/i);
  if (newMatch) {
    return `New incident: ${newMatch[1]}`;
  }

  // 5. "Sự cố X đang được xử lý" -> "Incident X is in progress"
  const inProgMatch = trimmed.match(/^Sự cố\s+(.+?)\s+đang được xử lý$/i);
  if (inProgMatch) {
    return `Incident ${inProgMatch[1]} is in progress`;
  }

  // 6. "Sự cố X đã hoàn thành" -> "Incident X has been completed"
  const doneMatch = trimmed.match(/^Sự cố\s+(.+?)\s+đã hoàn thành$/i);
  if (doneMatch) {
    return `Incident ${doneMatch[1]} has been completed`;
  }

  // 7. Equipment / category specific titles
  if (trimmed === 'Sự cố Đường ống nước bồn rửa') {
    return 'Sink water pipe issue';
  }
  if (trimmed === 'Sự cố Máy lạnh sảnh B') {
    return 'Lobby B air conditioner issue';
  }

  // 8. General fallback for "Sự cố [tên]"
  const generalIncidentMatch = trimmed.match(/^Sự cố\s+(.+)$/i);
  if (generalIncidentMatch) {
    return `Issue: ${translateUiText(generalIncidentMatch[1], 'en')}`;
  }

  return translateUiText(trimmed, locale);
}

/**
 * 18. ĐỊNH DẠNG THỜI GIAN TƯƠNG ĐỐI (TIME AGO) THEO LOCALE
 * 15 phút trước -> 15 minutes ago
 */
export function formatTimeAgo(
  dateOrTime?: string | Date | number | null,
  locale: AppLocale = 'vi'
): string {
  if (!dateOrTime) return locale === 'en' ? 'Recently' : 'Gần đây';

  const isEn = locale === 'en';

  if (typeof dateOrTime === 'string') {
    const minMatch = dateOrTime.match(/^(\d+)\s+phút\s+trước$/i);
    if (minMatch) {
      return isEn ? `${minMatch[1]} minutes ago` : `${minMatch[1]} phút trước`;
    }
    const hrMatch = dateOrTime.match(/^(\d+)\s+giờ\s+trước$/i);
    if (hrMatch) {
      return isEn ? `${hrMatch[1]} hours ago` : `${hrMatch[1]} giờ trước`;
    }
    const dayMatch = dateOrTime.match(/^(\d+)\s+ngày\s+trước$/i);
    if (dayMatch) {
      return isEn ? `${dayMatch[1]} days ago` : `${dayMatch[1]} ngày trước`;
    }
    if (/vừa xong/i.test(dateOrTime)) {
      return isEn ? 'Just now' : 'Vừa xong';
    }
  }

  let diffMinutes = 0;
  if (typeof dateOrTime === 'number') {
    if (dateOrTime < 10000) {
      diffMinutes = dateOrTime;
    } else {
      diffMinutes = Math.max(0, Math.round((Date.now() - dateOrTime) / 60000));
    }
  } else {
    const d = new Date(dateOrTime);
    if (Number.isNaN(d.getTime())) return locale === 'en' ? 'Recently' : 'Gần đây';
    diffMinutes = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  }

  if (diffMinutes <= 1) {
    return isEn ? 'Just now' : 'Vừa xong';
  }
  if (diffMinutes < 60) {
    return isEn ? `${diffMinutes} minutes ago` : `${diffMinutes} phút trước`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return isEn ? `${diffHours} hour${diffHours > 1 ? 's' : ''} ago` : `${diffHours} giờ trước`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return isEn ? `${diffDays} day${diffDays > 1 ? 's' : ''} ago` : `${diffDays} ngày trước`;
  }
  return formatDate(dateOrTime, locale);
}

/**
 * 19. ĐỊNH DẠNG NỘI DUNG VÀ TIÊU ĐỀ THÔNG BÁO HỆ THỐNG / SLA / ESCALATION THEO LOCALE
 * Tự động chuyển đổi các thông báo lịch sử và thông báo mới sang ngôn ngữ đang chọn mà không thay đổi DB.
 */
export function formatNotificationContent(rawText?: string | null, locale: AppLocale = 'vi'): string {
  if (!rawText || typeof rawText !== 'string') return '';
  const trimmed = rawText.trim();
  if (locale === 'vi') return trimmed;

  // 1. SLA & Escalation
  const slaTierMatch = trimmed.match(/^🚨\s*Báo động SLA Tier\s*(\d+):\s*Sự cố\s*(.+?)\s*quá hạn$/i);
  if (slaTierMatch) {
    return `🚨 SLA Tier ${slaTierMatch[1]} Alert: Issue ${slaTierMatch[2]} is overdue`;
  }

  const slaWarnMatch = trimmed.match(/^(?:🚨\s*)?Cảnh báo quá hạn SLA sự cố\s*(.+)$/i);
  if (slaWarnMatch) {
    return `SLA Overdue Alert – Issue ${slaWarnMatch[1]}`;
  }

  const escMatch = trimmed.match(/quá hạn cam kết SLA.*leo thang cấp\s*(\d+)/i);
  if (escMatch) {
    return `Your assigned task has exceeded the SLA deadline. Level ${escMatch[1]} escalation is being triggered.`;
  }

  // 2. Incident Status Notifications
  const inProgMatch = trimmed.match(/^Sự cố\s+(.+?)\s+đang được xử lý$/i);
  if (inProgMatch) {
    return `Issue ${inProgMatch[1]} is in progress`;
  }

  const techArrivedMatch = trimmed.match(/^KTV đã đến hiện trường\s*\((.+?)\)$/i);
  if (techArrivedMatch) {
    return `Technician has arrived on-site (${techArrivedMatch[1]})`;
  }

  const techArrivedBodyMatch = trimmed.match(/^KTV\s+(.+?)\s+đã có mặt tại hiện trường để kiểm tra và xử lý sự cố\.?$/i);
  if (techArrivedBodyMatch) {
    return `Technician ${techArrivedBodyMatch[1]} has arrived on-site to inspect and handle the issue.`;
  }

  const completedMatch = trimmed.match(/^Sự cố\s+(.+?)\s+đã hoàn thành$/i);
  if (completedMatch) {
    return `Issue ${completedMatch[1]} has been completed`;
  }

  const completedBodyMatch = trimmed.match(/^KTV\s+(.+?)\s+đã hoàn thành xử lý sự cố\.\s*Vui lòng kiểm tra và xác nhận nghiệm thu\.?$/i);
  if (completedBodyMatch) {
    return `Technician ${completedBodyMatch[1]} has completed the repair. Please inspect and confirm acceptance.`;
  }

  const residentAcceptedMatch = trimmed.match(/^Cư dân đã nghiệm thu\s+(.+)$/i);
  if (residentAcceptedMatch) {
    return `Resident accepted repair for ${residentAcceptedMatch[1]}`;
  }

  const residentAcceptedBodyMatch = trimmed.match(/^Cư dân đã xác nhận nghiệm thu và hoàn tất sự cố\s+(.+?)\.?$/i);
  if (residentAcceptedBodyMatch) {
    return `Resident confirmed acceptance and completed issue ${residentAcceptedBodyMatch[1]}.`;
  }

  const newAssignMatch = trimmed.match(/^Bạn có nhiệm vụ mới được phân công:\s*Sự cố\s*(.+?)\.\s*Vui lòng kiểm tra và nhận việc\.?$/i);
  if (newAssignMatch) {
    return `You have a new assigned task: Issue ${newAssignMatch[1]}. Please review and accept.`;
  }

  const aiSuggestMatch = trimmed.match(/^\[AI gợi ý:\s*(.+?)\]\s*Sự cố\s*(.+)$/i);
  if (aiSuggestMatch) {
    return `[AI suggested: ${aiSuggestMatch[1]}] Issue ${aiSuggestMatch[2]}`;
  }

  const manualReviewMatch = trimmed.match(/^\[Cần đánh giá thủ công\]\s*Sự cố\s*(.+)$/i);
  if (manualReviewMatch) {
    return `[Manual review required] Issue ${manualReviewMatch[1]}`;
  }

  if (trimmed === 'Tiếp nhận bàn giao công việc') {
    return 'Work handover accepted';
  }

  const handoverBodyMatch = trimmed.match(/^Bạn được BMB giao phụ trách\s+(\d+)\s+sự cố tiếp nhận từ KTV\s+(.+?)\.?$/i);
  if (handoverBodyMatch) {
    return `You were assigned by BMB to take over ${handoverBodyMatch[1]} issues from Technician ${handoverBodyMatch[2]}.`;
  }

  const emergencyMatch = trimmed.match(/^🚨\s*BÁO ĐỘNG KHẨN CẤP:\s*(.+)$/i);
  if (emergencyMatch) {
    return `🚨 EMERGENCY ALERT: ${emergencyMatch[1]}`;
  }

  const techReportMatch = trimmed.match(/^⚠️\s*BÁO CÁO KHẨN TỪ KTV:\s*(.+)$/i);
  if (techReportMatch) {
    return `⚠️ URGENT REPORT FROM TECHNICIAN: ${techReportMatch[1]}`;
  }

  // 3. Task Assignment & Verification Notifications
  const newAssignTitleMatch = trimmed.match(/^Mới phân công:\s*(.+)$/i);
  if (newAssignTitleMatch) {
    return `Newly assigned: ${newAssignTitleMatch[1]}`;
  }

  const assignedTechTitleMatch = trimmed.match(/^Đã phân công kỹ thuật viên cho\s+(.+)$/i);
  if (assignedTechTitleMatch) {
    return `Technician assigned for ${assignedTechTitleMatch[1]}`;
  }

  const assignedTechBodyMatch = trimmed.match(/^KTV\s+(.+?)\s+đã được phân công xử lý sự cố của bạn\.?$/i);
  if (assignedTechBodyMatch) {
    return `Technician ${assignedTechBodyMatch[1]} has been assigned to handle your issue.`;
  }

  const taskAssignedBodyMatch = trimmed.match(/^Ban quản lý vừa giao cho bạn sự cố\s*"(.+?)"\s*tại\s*(.+?)\.?$/i);
  if (taskAssignedBodyMatch) {
    const titleEn = formatIncidentTitle(taskAssignedBodyMatch[1], 'en');
    const loc = formatFriendlyLocationName(taskAssignedBodyMatch[2], 'en');
    return `Building Management has just assigned you issue "${titleEn}" at ${loc}.`;
  }

  const guestIncidentTitleMatch = trimmed.match(/^\[Khách vãng lai\s*-\s*Chờ xác minh\]\s*Sự cố mới:\s*(.+)$/i);
  if (guestIncidentTitleMatch) {
    return `[Guest - Pending Verification] New incident: ${guestIncidentTitleMatch[1]}`;
  }

  const guestReportSubmittedMatch = trimmed.match(/^Đã gửi báo cáo\s*[·•]\s*Chờ BMB xác minh$/i);
  if (guestReportSubmittedMatch) {
    return 'Report submitted · Awaiting BMB verification';
  }

  if (trimmed === 'BMB phê duyệt chi phí sửa chữa') {
    return 'BMB approved repair cost';
  }
  if (trimmed === 'BMB từ chối chi phí sửa chữa') {
    return 'BMB rejected repair cost';
  }
  if (trimmed === 'Bàn giao nhiệm vụ do KTV nghỉ phép') {
    return 'Task handover due to technician leave';
  }
  if (trimmed === 'Tạm dừng tính cam kết SLA') {
    return 'SLA paused';
  }
  if (trimmed === 'Tiếp tục tính thời gian SLA') {
    return 'SLA resumed';
  }

  return translateUiText(trimmed, locale);
}

/**
 * 16. ĐỊNH DẠNG GIỜ TÍNH LƯƠNG (BILLABLE HOURS)
 * EN: '10.63 payable hours'
 * VI: '10,63 giờ tính lương'
 */
export function formatPayableHours(hours: number | string | null | undefined, locale: AppLocale = 'vi'): string {
  if (hours === undefined || hours === null || hours === '') return '';
  const num = Number(hours);
  if (isNaN(num)) return String(hours);
  const formatted = locale === 'en' ? num.toFixed(2).replace(/\.?0+$/, '') : num.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  return locale === 'en' ? `${formatted} payable hours` : `${formatted} giờ tính lương`;
}

/**
 * 17. ĐỊNH DẠNG GIỜ HỢP LỆ (VALID HOURS)
 * EN: '8 valid hours'
 * VI: '8h hợp lệ'
 */
export function formatValidHours(hours: number | string | null | undefined, locale: AppLocale = 'vi'): string {
  if (hours === undefined || hours === null || hours === '') return '';
  const num = Number(hours);
  if (isNaN(num)) return String(hours);
  const formatted = locale === 'en' ? num.toFixed(2).replace(/\.?0+$/, '') : num.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  return locale === 'en' ? `${formatted} valid hours` : `${formatted}h hợp lệ`;
}

/**
 * 18. ĐỊNH DẠNG GIỜ LÀM VIỆC (WORK HOURS)
 * EN: '8 hours'
 * VI: '8h'
 */
export function formatWorkHours(hours: number | string | null | undefined, locale: AppLocale = 'vi'): string {
  if (hours === undefined || hours === null || hours === '') return '';
  const num = Number(hours);
  if (isNaN(num)) return String(hours);
  const formatted = locale === 'en' ? num.toFixed(2).replace(/\.?0+$/, '') : num.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  return locale === 'en' ? `${formatted} hours` : `${formatted}h`;
}

/**
 * 19. ĐỊNH DẠNG PHÚT ĐI MUỘN (LATE MINUTES)
 * EN: '64 min late'
 * VI: 'Muộn 64 phút'
 */
export function formatLateMinutesText(minutes: number | string | null | undefined, locale: AppLocale = 'vi'): string {
  const m = Math.round(Number(minutes) || 0);
  return locale === 'en' ? `${m} min late` : `Muộn ${m} phút`;
}

/**
 * 20. ĐỊNH DẠNG PHÚT VỀ SỚM (EARLY DEPARTURE MINUTES)
 * EN: '30 min early departure'
 * VI: 'Về sớm 30 phút'
 */
export function formatEarlyMinutesText(minutes: number | string | null | undefined, locale: AppLocale = 'vi'): string {
  const m = Math.round(Number(minutes) || 0);
  return locale === 'en' ? `${m} min early departure` : `Về sớm ${m} phút`;
}

/**
 * 21. ĐỊNH DẠNG NGOẠI LỆ CHẤM CÔNG (ATTENDANCE ANOMALY NOTES)
 * Tự động chuyển đổi các chuỗi ngoại lệ chấm công sang tiếng Anh hoặc giữ tiếng Việt chuẩn hoá.
 * Ví dụ:
 * - 'GPS check-out ngoài phạm vi (3372m)' -> 'Check-out location outside the allowed radius (3,372 m)'
 * - 'Vị trí GPS ngoài phạm vi tòa nhà (2514m > 300m)' -> 'Check-in location outside the building radius (2,514 m > 300 m)'
 * - 'Thiếu dữ liệu ảnh chụp hiện trường' -> 'On-site photo missing'
 */
export function formatAttendanceAnomaly(anomalyText?: string | null, locale: AppLocale = 'vi'): string {
  if (!anomalyText || typeof anomalyText !== 'string') return '';
  const trimmed = anomalyText.trim();
  if (!trimmed) return '';

  const flagMatch = trimmed.match(/^Gắn\s+cờ\s+ngoại\s+lệ:\s*(.+)$/i);
  if (flagMatch) {
    const formattedSub = formatAttendanceAnomaly(flagMatch[1], locale);
    return locale === 'en' ? `Flagged exception: ${formattedSub}` : `Gắn cờ ngoại lệ: ${formattedSub}`;
  }

  const onDutyMatch = trimmed.match(/^Có\s+(\d+)\s+kỹ thuật viên đang trực\s*\(chưa check-out\)\.?$/i);
  if (onDutyMatch) {
    return locale === 'en'
      ? `${onDutyMatch[1]} technician${Number(onDutyMatch[1]) > 1 ? 's' : ''} currently on duty (not checked out).`
      : `Có ${onDutyMatch[1]} kỹ thuật viên đang trực (chưa check-out).`;
  }

  const pendingReviewMatch = trimmed.match(/^Có\s+(\d+)\s+ca chấm công có ngoại lệ đang chờ BMB xem xét\.?$/i);
  if (pendingReviewMatch) {
    return locale === 'en'
      ? `${pendingReviewMatch[1]} attendance record${Number(pendingReviewMatch[1]) > 1 ? 's' : ''} with exceptions pending BMB review.`
      : `Có ${pendingReviewMatch[1]} ca chấm công có ngoại lệ đang chờ BMB xem xét.`;
  }

  const clauses = trimmed.split(/\s*;\s*/);

  const formattedClauses = clauses.map((clause) => {
    const c = clause.trim();
    if (!c) return '';

    // GPS checkout ngoài phạm vi (3372m)
    const checkOutGpsMatch = c.match(/^(?:GPS\s+)?check-?out\s+ngoài\s+phạm\s+vi\s*\(?([\d.,]+)\s*m\)?$/i);
    if (checkOutGpsMatch) {
      const meters = parseInt(checkOutGpsMatch[1].replace(/[,.]/g, ''), 10);
      const enDist = isNaN(meters) ? checkOutGpsMatch[1] : meters.toLocaleString('en-US');
      const viDist = isNaN(meters) ? checkOutGpsMatch[1] : meters.toLocaleString('vi-VN');
      return locale === 'en'
        ? `Check-out location outside the allowed radius (${enDist} m)`
        : `GPS check-out ngoài phạm vi (${viDist} m)`;
    }

    // GPS checkin ngoài phạm vi (3372m)
    const checkInGpsMatch = c.match(/^(?:GPS\s+)?check-?in\s+ngoài\s+phạm\s+vi\s*\(?([\d.,]+)\s*m\)?$/i);
    if (checkInGpsMatch) {
      const meters = parseInt(checkInGpsMatch[1].replace(/[,.]/g, ''), 10);
      const enDist = isNaN(meters) ? checkInGpsMatch[1] : meters.toLocaleString('en-US');
      const viDist = isNaN(meters) ? checkInGpsMatch[1] : meters.toLocaleString('vi-VN');
      return locale === 'en'
        ? `Check-in location outside the allowed radius (${enDist} m)`
        : `GPS check-in ngoài phạm vi (${viDist} m)`;
    }

    // Vị trí GPS ngoài phạm vi tòa nhà (2514m > 300m) hoặc Vị trí check-in ngoài phạm vi tòa nhà: 2,514m
    const bldgDistMatch = c.match(/^Vị trí\s+(?:GPS|check-?in)?\s*ngoài\s+phạm\s+vi\s+tòa\s+nhà[\s:]*\(?([\d.,]+)\s*m(?:\s*>\s*([\d.,]+)\s*m)?\)?$/i);
    if (bldgDistMatch) {
      const meters = parseInt(bldgDistMatch[1].replace(/[,.]/g, ''), 10);
      const limit = bldgDistMatch[2] ? parseInt(bldgDistMatch[2].replace(/[,.]/g, ''), 10) : 300;
      const enDist = isNaN(meters) ? bldgDistMatch[1] : meters.toLocaleString('en-US');
      const viDist = isNaN(meters) ? bldgDistMatch[1] : meters.toLocaleString('vi-VN');
      return locale === 'en'
        ? `Check-in location outside the building radius (${enDist} m > ${limit} m)`
        : `Vị trí GPS ngoài phạm vi tòa nhà (${viDist} m > ${limit} m)`;
    }

    // Thiếu ảnh chụp hiện trường (check-in / check-out / chung)
    if (/Thiếu\s+(?:dữ liệu\s+)?ảnh\s+chụp\s+hiện\s+trường/i.test(c)) {
      if (/check-?out/i.test(c)) {
        return locale === 'en' ? 'On-site check-out photo missing' : 'Thiếu ảnh chụp hiện trường check-out';
      }
      if (/check-?in/i.test(c)) {
        return locale === 'en' ? 'On-site check-in photo missing' : 'Thiếu ảnh chụp hiện trường check-in';
      }
      return locale === 'en' ? 'On-site photo missing' : 'Thiếu ảnh chụp hiện trường';
    }

    // Không có GPS
    if (/Không\s+có\s+GPS\s+khi\s+check-?out/i.test(c)) {
      return locale === 'en' ? 'No GPS at check-out' : 'Không có GPS khi check-out';
    }
    if (/Không\s+xác\s+định\s+được\s+vị\s+trí\s+GPS/i.test(c)) {
      return locale === 'en' ? 'Unable to determine GPS location at check-in' : 'Không xác định được vị trí GPS khi check-in';
    }

    // Ngoài bán kính (~7670m) hoặc Ngoài bán kính (~7,670m) hoặc Ngoài bán kính 12500m
    const radiusMatch = c.match(/^Ngoài\s+bán\s+kính\s*\(?~?([\d.,]+)\s*m\)?$/i);
    if (radiusMatch) {
      const meters = parseInt(radiusMatch[1].replace(/[,.]/g, ''), 10);
      const enDist = isNaN(meters) ? radiusMatch[1] : meters.toLocaleString('en-US');
      const viDist = isNaN(meters) ? radiusMatch[1] : meters.toLocaleString('vi-VN');
      return locale === 'en'
        ? `Outside allowed radius (~${enDist} m)`
        : `Ngoài bán kính (~${viDist}m)`;
    }

    // Đi sớm X phút
    const earlyMatch = c.match(/^Đi\s+sớm\s+(\d+)\s*p(?:hút)?$/i);
    if (earlyMatch) {
      return locale === 'en' ? `${earlyMatch[1]} min early` : `Đi sớm ${earlyMatch[1]} phút`;
    }

    // Vào ca muộn X phút so với ca tiêu chuẩn
    const lateShiftMatch = c.match(/^Vào\s+ca\s+muộn\s+(\d+)\s+phút\s+so\s+với\s+ca\s+(.+)$/i);
    if (lateShiftMatch) {
      const shiftLocalized = formatShiftName(lateShiftMatch[2], locale);
      return locale === 'en'
        ? `Clocked in ${lateShiftMatch[1]} minutes late compared to ${shiftLocalized}`
        : `Vào ca muộn ${lateShiftMatch[1]} phút so với ca ${lateShiftMatch[2]}`;
    }

    // Độ chính xác GPS kém (±Xm > 100m)
    const gpsAccMatch = c.match(/^(?:Độ\s+chính\s+xác\s+GPS\s+(?:kém|thấp))\s*\(±?(\d+)\s*m\s*>\s*100\s*m\).*$/i);
    if (gpsAccMatch) {
      return locale === 'en'
        ? `Low GPS accuracy (±${gpsAccMatch[1]}m > 100m)`
        : `Độ chính xác GPS thấp (±${gpsAccMatch[1]}m > 100m)`;
    }

    if (/Ảnh\s+chụp\s+check-?in\s+không\s+hợp\s+lệ/i.test(c)) {
      return locale === 'en' ? 'Invalid check-in photo' : 'Ảnh chụp check-in không hợp lệ';
    }

    if (/Tọa\s+độ\s+tòa\s+nhà\s+chưa\s+được\s+BMB\s+xác\s+nhận/i.test(c)) {
      return locale === 'en'
        ? 'Building coordinates not officially confirmed by BMB. Shift queued for review.'
        : 'Tọa độ tòa nhà chưa được BMB xác nhận. Ca trực đưa vào danh sách chờ đối soát.';
    }

    if (locale === 'en') {
      return translateUiText(c, 'en');
    }
    return c;
  });

  return formattedClauses.filter(Boolean).join('; ');
}

/**
 * 23. ĐỊNH DẠNG TÊN CA TRỰC (SHIFT NAME)
 * Hỗ trợ chuyển đổi tên ca tự sinh của hệ thống sang tiếng Anh hoặc giữ nguyên tên riêng/tùy chỉnh:
 * - 'Ca Sáng' / 'Ca trực Sáng' -> 'Morning shift'
 * - 'Ca Sáng (07:00 - 15:00)' -> 'Morning shift (07:00–15:00)'
 * - 'Ca Chiều' / 'Ca trực Chiều' -> 'Afternoon shift'
 * - 'Ca Chiều (15:00 - 23:00)' -> 'Afternoon shift (15:00–23:00)'
 * - 'Ca Tối' / 'Ca trực Tối' / 'Ca Đêm' -> 'Evening shift' / 'Night shift'
 * - 'Ca Hành chính' -> 'Administrative shift'
 * - '07:00 - 15:00' -> '07:00 - 15:00'
 */
export function formatShiftName(shift?: string | null, locale: AppLocale = 'vi'): string {
  if (!shift) return locale === 'en' ? '07:00 - 15:00' : '07:00 - 15:00';
  const trimmed = String(shift).trim();
  if (!trimmed) return locale === 'en' ? '07:00 - 15:00' : '07:00 - 15:00';
  if (locale === 'vi') return trimmed;

  // Pure time range like "07:00 - 15:00" or "07:00–15:00"
  if (/^\d{1,2}:\d{2}\s*[-–—]\s*\d{1,2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const shiftMatch = trimmed.match(/^(?:Ca\s+trực\s+|Ca\s+)?(Sáng\s+sớm|Sáng|Trưa|Chiều|Tối|Đêm|Hành\s+chính|Gãy|Tăng\s+ca|Tăng\s+cường|Linh\s+hoạt|Phụ)(?:\s*(?:\(([^)]+)\)|[-–—]\s*(.+)))?$/i);
  if (shiftMatch) {
    const typeStr = shiftMatch[1].toLowerCase();
    const timeDetail = shiftMatch[2] || shiftMatch[3];
    const time = timeDetail ? ` (${timeDetail.replace(/\s*[-–—]\s*/g, '–').trim()})` : '';

    let enType = 'Morning shift';
    if (typeStr.includes('sáng sớm')) enType = 'Early morning shift';
    else if (typeStr.includes('sáng')) enType = 'Morning shift';
    else if (typeStr.includes('trưa')) enType = 'Midday shift';
    else if (typeStr.includes('chiều')) enType = 'Afternoon shift';
    else if (typeStr.includes('tối')) enType = 'Evening shift';
    else if (typeStr.includes('đêm')) enType = 'Night shift';
    else if (typeStr.includes('hành')) enType = 'Administrative shift';
    else if (typeStr.includes('gãy')) enType = 'Split shift';
    else if (typeStr.includes('tăng')) enType = 'Overtime shift';
    else if (typeStr.includes('linh hoạt')) enType = 'Flexible shift';
    else if (typeStr.includes('phụ')) enType = 'Support shift';

    return `${enType}${time}`;
  }

  return translateUiText(trimmed, 'en');
}

/**
 * Format Audit Log Actions (chuẩn hóa tiếng Việt & English, loại bỏ thuật ngữ lập trình thô)
 */
export function formatAuditAction(action: string | undefined | null, locale: AppLocale | string = 'vi'): string {
  const currentLocale: AppLocale = locale === 'en' ? 'en' : 'vi';
  if (!action) return currentLocale === 'en' ? 'System' : 'Hệ thống';
  const clean = String(action).trim();
  switch (clean) {
    case 'SYSTEM_FLAG':
      return currentLocale === 'en' ? 'Automated alert' : 'Cảnh báo tự động';
    case 'AUTO_VERIFY':
      return currentLocale === 'en' ? 'Auto-verified' : 'Xác thực tự động';
    case 'BMB_APPROVE':
      return currentLocale === 'en' ? 'BMB Approved' : 'BMB Phê duyệt';
    case 'BMB_REJECT':
      return currentLocale === 'en' ? 'BMB Rejected' : 'BMB Từ chối';
    case 'REQUEST_EXPLANATION':
      return currentLocale === 'en' ? 'Explanation requested' : 'Yêu cầu giải trình';
    default:
      return translateUiText(clean, currentLocale);
  }
}

/**
 * Format Audit Log Notes (chuẩn hóa nội dung ghi chú chấm công)
 */
export function formatAuditNote(note: string | undefined | null, locale: AppLocale | string = 'vi'): string {
  if (!note) return '';
  const currentLocale: AppLocale = locale === 'en' ? 'en' : 'vi';
  const clean = String(note).trim();
  if (currentLocale === 'en') {
    return clean
      .replace(/Check-in thành công/gi, 'Check-in recorded')
      .replace(/Check-out thành công/gi, 'Check-out recorded')
      .replace(/Tổng giờ:/gi, 'Total hours:')
      .replace(/thường/gi, 'regular')
      .replace(/đêm/gi, 'night')
      .replace(/Ngoại lệ:/gi, 'Exceptions:')
      .replace(/Không có GPS khi check-in/gi, 'Missing check-in GPS')
      .replace(/Không có GPS khi check-out/gi, 'Missing check-out GPS')
      .replace(/GPS check-in ngoài phạm vi/gi, 'Check-in GPS out of range')
      .replace(/GPS check-out ngoài phạm vi/gi, 'Check-out GPS out of range')
      .replace(/Thiếu ảnh chụp hiện trường check-in/gi, 'Missing check-in field photo')
      .replace(/Thiếu ảnh chụp hiện trường check-out/gi, 'Missing check-out field photo');
  }
  return clean
    .replace(/Check-in thành công/gi, 'Vào ca thành công')
    .replace(/Check-out thành công/gi, 'Kết thúc ca thành công');
}

