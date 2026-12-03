/**
 * INCIDENT TIMELINE & SLA CALCULATION MODULE (CLIENT)
 * - Tính toán dòng thời gian xử lý sự cố từ lúc tiếp nhận đến khi hoàn thành
 * - Tính thời lượng thực tế của từng giai đoạn và tổng thời gian từ lúc tạo
 * - Đối chiếu thời hạn cam kết SLA (Đúng hạn, Sắp quá hạn, Quá hạn, Tạm dừng)
 * - Xử lý chuyển KTV, làm lại, hủy/từ chối, lọc log AI/trùng lặp, bảo vệ lỗi timestamp
 * - Áp dụng phân quyền hiển thị theo vai trò (Cư dân, BMB, KTV, Khách QR)
 * - Hỗ trợ đa ngôn ngữ Tiếng Việt & English (locale-aware)
 */

import { AppLocale, translateUiText } from './src/i18n/translations';

export type TimelineRole = 'RESIDENT' | 'BMB' | 'TECHNICIAN' | 'GUEST';

export type MilestoneKey = 'INTAKE' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CLOSED' | 'SPECIAL';

export type MilestoneStatus = 'COMPLETED' | 'ACTIVE' | 'PENDING' | 'CANCELLED';

export type SlaStatusType = 'ON_TRACK' | 'AT_RISK' | 'BREACHED' | 'PAUSED' | 'NONE';

export interface TimelineMilestone {
  key: MilestoneKey;
  title: string;
  status: MilestoneStatus;
  timestamp: string | null;
  formattedTime: string;
  durationLabel: string | null;
  note: string | null;
  actorName: string | null;
  isSpecialEvent?: boolean;
}

export interface SlaSummaryInfo {
  hasSla: boolean;
  slaStatus: SlaStatusType;
  slaStatusLabel: string;
  resolutionDeadline: string | null;
  formattedDeadline: string;
  slaRemainingText: string;
  isPaused: boolean;
  pauseReason?: string | null;
  escalationTier: number;
}

export interface IncidentTimelineSummary {
  currentStatus: string;
  currentStatusLabel: string;
  totalDurationMs: number | null;
  totalDurationLabel: string;
  slaInfo: SlaSummaryInfo;
  milestones: TimelineMilestone[];
}

/**
 * Định dạng ngày giờ chuẩn: "14:35 · 24/11/2026"
 * Xử lý an toàn khi ngày giờ không hợp lệ hoặc thiếu dữ liệu.
 */
export const formatIncidentDateTime = (
  value?: string | Date | number | null,
  locale: AppLocale = 'vi'
): string => {
  const isEn = locale === 'en';
  if (!value) return isEn ? 'No timestamp recorded' : 'Chưa ghi nhận thời điểm';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return isEn ? 'No timestamp recorded' : 'Chưa ghi nhận thời điểm';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${hours}:${minutes} · ${day}/${month}/${year}`;
};

/**
 * Định dạng khoảng thời gian bằng tiếng Việt hoặc tiếng Anh:
 * - Dưới 1 phút: "< 1 phút" / "< 1 min"
 * - Phút: "18 phút" / "18 mins"
 * - Giờ và phút: "1 giờ 35 phút" / "1h 35m"
 * - Ngày và giờ: "2 ngày 4 giờ" / "2d 4h"
 * Ẩn và trả về null nếu số âm hoặc không hợp lệ.
 */
export const formatDuration = (
  ms: number | null | undefined,
  locale: AppLocale = 'vi'
): string | null => {
  if (ms === null || ms === undefined || Number.isNaN(ms) || ms < 0) return null;
  const isEn = locale === 'en';
  if (ms < 60 * 1000) return isEn ? '< 1 min' : '< 1 phút';

  const totalMinutes = Math.floor(ms / (60 * 1000));
  if (totalMinutes < 60) {
    return isEn ? `${totalMinutes} min${totalMinutes > 1 ? 's' : ''}` : `${totalMinutes} phút`;
  }

  const totalHours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  if (totalHours < 24) {
    if (isEn) {
      return remainingMinutes > 0 ? `${totalHours}h ${remainingMinutes}m` : `${totalHours} hr${totalHours > 1 ? 's' : ''}`;
    }
    return remainingMinutes > 0 ? `${totalHours} giờ ${remainingMinutes} phút` : `${totalHours} giờ`;
  }

  const totalDays = Math.floor(totalHours / 24);
  const remainingHours = totalHours % 24;
  if (isEn) {
    return remainingHours > 0 ? `${totalDays}d ${remainingHours}h` : `${totalDays} day${totalDays > 1 ? 's' : ''}`;
  }
  return remainingHours > 0 ? `${totalDays} ngày ${remainingHours} giờ` : `${totalDays} ngày`;
};

/**
 * Lấy nhãn của trạng thái sự cố theo ngôn ngữ
 */
export const getStatusLabel = (status?: string | null, locale: AppLocale = 'vi'): string => {
  const isEn = locale === 'en';
  switch (status) {
    case 'PENDING':
      return isEn ? 'Pending approval' : 'Chờ duyệt';
    case 'ASSIGNED':
      return isEn ? 'Technician assigned' : 'Đã giao kỹ thuật viên';
    case 'IN_PROGRESS':
      return isEn ? 'In progress' : 'Đang xử lý';
    case 'COMPLETED':
      return isEn ? 'Repair completed' : 'Đã sửa xong';
    case 'CLOSED':
      return isEn ? 'Closed & Accepted' : 'Đã đóng';
    case 'CANCELLED':
    case 'REJECTED':
      return isEn ? 'Cancelled / Rejected' : 'Đã hủy / Từ chối';
    default:
      return status || (isEn ? 'In progress' : 'Đang xử lý');
  }
};

/**
 * Lọc các log hợp lệ, loại bỏ log trùng lặp và log AI không làm đổi tiến độ nghiệp vụ
 */
export const sanitizeStatusLogs = (rawLogs?: any[]): any[] => {
  if (!Array.isArray(rawLogs) || rawLogs.length === 0) return [];

  const cleanLogs: any[] = [];
  for (const log of rawLogs) {
    if (!log) continue;
    const title = String(log.title || '');
    const note = String(log.note || '');

    // Bỏ qua log trùng lặp hoàn toàn fromStatus === toStatus nếu không có ý nghĩa chuyển giao/làm lại/xác minh/đến hiện trường
    const isReassignment = title.includes('Thu hồi') || title.includes('Chuyển') || note.includes('Thu hồi') || note.includes('Chuyển');
    const isRework = title.includes('làm lại') || note.includes('làm lại') || title.includes('mở lại');
    const isCancellation = title.includes('Hủy') || title.includes('Từ chối') || note.includes('Hủy') || note.includes('Từ chối');
    const isGuestVerification = title.includes('xác minh báo cáo') || title.includes('Duyệt báo cáo khách') || title.includes('khách vãng lai');
    const isTechArrival = title.includes('đến hiện trường') || note.includes('[ĐẾN HIỆN TRƯỜNG]');

    if (log.fromStatus && log.toStatus && log.fromStatus === log.toStatus && !isReassignment && !isRework && !isCancellation && !isGuestVerification && !isTechArrival) {
      continue;
    }

    // Bỏ qua log AI tự động ghi nhận phân tích mà không thay đổi trạng thái
    if (title.startsWith('[AI]') || title.includes('AI đang phân tích')) {
      continue;
    }

    cleanLogs.push(log);
  }

  return cleanLogs.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
};

/**
 * Xây dựng dòng thời gian và tính toán SLA chi tiết
 */
export const buildIncidentTimeline = (
  ticket: any,
  options?: {
    now?: Date | number | string;
    role?: TimelineRole;
    locale?: AppLocale;
  }
): IncidentTimelineSummary => {
  const role = options?.role || 'RESIDENT';
  const locale: AppLocale = options?.locale || 'vi';
  const isEn = locale === 'en';
  const nowMs = options?.now ? new Date(options.now).getTime() : Date.now();

  const ticketStatus = String(ticket?.status || 'PENDING');
  const createdAtMs = ticket?.createdAt ? new Date(ticket.createdAt).getTime() : null;

  // Lấy các log đã chuẩn hóa
  const statusLogs = sanitizeStatusLogs(ticket?.statusLogs);

  // Tìm các mốc thời gian từ statusLogs hoặc ticket properties
  const intakeLog = statusLogs.find((l) => l.toStatus === 'PENDING' && !l.title?.includes('Thu hồi'));
  const assignLog = statusLogs.find((l) => l.toStatus === 'ASSIGNED');
  const inProgressLog = statusLogs.find((l) => l.toStatus === 'IN_PROGRESS');
  const completedLog = statusLogs.find((l) => l.toStatus === 'COMPLETED');
  const closedLog = statusLogs.find((l) => l.toStatus === 'CLOSED');

  // Tìm các sự kiện đặc biệt (Xác minh khách vãng lai, Thu hồi phân công, chuyển KTV, làm lại, hủy/từ chối)
  const guestVerifyLog = statusLogs.find(
    (l) => l.title?.includes('xác minh báo cáo') || l.title?.includes('Duyệt báo cáo khách')
  );
  const reassignmentLog = statusLogs.find(
    (l) => (l.title?.includes('Thu hồi') || l.note?.includes('Thu hồi') || (l.fromStatus === 'ASSIGNED' && l.toStatus === 'PENDING'))
  );
  const reworkLog = statusLogs.find((l) => l.title?.includes('làm lại') || l.note?.includes('làm lại'));
  const cancelLog = statusLogs.find((l) => l.toStatus === 'CANCELLED' || l.title?.includes('Hủy') || l.title?.includes('Từ chối'));

  // Timestamps
  const intakeMs = createdAtMs || (intakeLog?.createdAt ? new Date(intakeLog.createdAt).getTime() : null);
  const assignedMs = ticket?.assignedAt
    ? new Date(ticket.assignedAt).getTime()
    : assignLog?.createdAt
      ? new Date(assignLog.createdAt).getTime()
      : null;
  const acknowledgedMs = ticket?.acknowledgedAt
    ? new Date(ticket.acknowledgedAt).getTime()
    : inProgressLog?.createdAt
      ? new Date(inProgressLog.createdAt).getTime()
      : null;
  const completedMs = ticket?.completedAt
    ? new Date(ticket.completedAt).getTime()
    : completedLog?.createdAt
      ? new Date(completedLog.createdAt).getTime()
      : null;
  const closedMs = ticket?.resolvedConfirmedAt
    ? new Date(ticket.resolvedConfirmedAt).getTime()
    : closedLog?.createdAt
      ? new Date(closedLog.createdAt).getTime()
      : null;

  // 1. MỐC 1: Đã tiếp nhận · Chờ duyệt
  const isIntakeActive = ticketStatus === 'PENDING';
  let intakeDurationLabel: string | null = null;
  if (intakeMs !== null) {
    if (isIntakeActive) {
      const elapsed = nowMs - intakeMs;
      if (elapsed >= 0) {
        intakeDurationLabel = isEn
          ? `Pending approval · ${formatDuration(elapsed, locale)}`
          : `Đang chờ duyệt · ${formatDuration(elapsed, locale)}`;
      }
    } else {
      const nextMs = assignedMs || acknowledgedMs || completedMs || closedMs;
      if (nextMs !== null && nextMs >= intakeMs) {
        intakeDurationLabel = isEn
          ? `Pending approval ${formatDuration(nextMs - intakeMs, locale)}`
          : `Chờ duyệt ${formatDuration(nextMs - intakeMs, locale)}`;
      }
    }
  }

  let intakeNote: string | null = null;
  if (ticket.isAnonymous) {
    if (isEn) {
      intakeNote = ticket.locationVerificationLabel
        ? `Anonymous report via area QR. Location: ${ticket.locationVerificationLabel}`
        : 'Anonymous report via area QR code';
    } else {
      intakeNote = ticket.locationVerificationLabel
        ? `Báo cáo ẩn danh qua QR khu vực. Vị trí: ${ticket.locationVerificationLabel}`
        : 'Báo cáo ẩn danh qua mã QR khu vực';
    }
  } else if (ticket.aiStatus === 'ANALYZING') {
    intakeNote = isEn
      ? 'AI is analyzing scene description and photos in background.'
      : 'AI đang phân tích mô tả và ảnh hiện trường trong nền.';
  } else if (ticket.aiStatus === 'MANUAL_REVIEW' || ticket.isAiFallbackManual) {
    intakeNote = isEn
      ? 'Pending Management Board manual review and categorization.'
      : 'Chờ Ban quản lý đánh giá và phân loại thủ công.';
  } else {
    intakeNote = isEn
      ? 'System received incident report successfully.'
      : 'Hệ thống đã tiếp nhận báo cáo sự cố thành công.';
  }

  let intakeTitle = isEn ? 'Report received · Pending approval' : 'Đã tiếp nhận · Chờ duyệt';
  if (ticket.isAnonymous) {
    if (ticket.guestVerificationStatus === 'VERIFIED' || guestVerifyLog) {
      intakeTitle = isEn ? 'Report submitted (Guest)' : 'Đã gửi báo cáo (Khách vãng lai)';
    } else if (ticket.guestVerificationStatus === 'REJECTED') {
      intakeTitle = isEn ? 'Guest report rejected' : 'Báo cáo khách vãng lai bị từ chối';
    } else {
      intakeTitle = isEn ? 'Report submitted · Pending BMB verification' : 'Đã gửi báo cáo · Chờ BMB xác minh';
    }
  }

  const milestones: TimelineMilestone[] = [
    {
      key: 'INTAKE',
      title: intakeTitle,
      status: isIntakeActive ? 'ACTIVE' : 'COMPLETED',
      timestamp: intakeMs ? new Date(intakeMs).toISOString() : null,
      formattedTime: formatIncidentDateTime(intakeMs, locale),
      durationLabel: intakeDurationLabel,
      note: intakeNote,
      actorName: intakeLog?.changedBy?.fullName || (ticket.isAnonymous ? (isEn ? 'Guest' : 'Khách vãng lai') : ticket.resident?.fullName || null),
    },
  ];

  // Nếu có sự kiện BMB xác minh báo cáo khách vãng lai
  if (guestVerifyLog) {
    const gvMs = new Date(guestVerifyLog.createdAt).getTime();
    milestones.push({
      key: 'SPECIAL',
      title: guestVerifyLog.title || (isEn ? 'Guest report approved' : 'Đã duyệt báo cáo khách vãng lai'),
      status: 'COMPLETED',
      timestamp: new Date(gvMs).toISOString(),
      formattedTime: formatIncidentDateTime(gvMs, locale),
      durationLabel: null,
      note: guestVerifyLog.note || (isEn ? 'Management Board verified valid guest report and accepted for processing.' : 'Ban quản lý đã xác minh báo cáo khách vãng lai hợp lệ và tiếp nhận xử lý.'),
      actorName: guestVerifyLog.changedBy?.fullName || (isEn ? 'Management Board' : 'Ban Quản Lý'),
      isSpecialEvent: true,
    });
  }

  // Nếu có sự kiện Thu hồi phân công / Chuyển KTV
  if (reassignmentLog) {
    const rMs = new Date(reassignmentLog.createdAt).getTime();
    milestones.push({
      key: 'SPECIAL',
      title: reassignmentLog.title || (isEn ? 'Reassigned incident' : 'Thu hồi phân công sự cố'),
      status: 'COMPLETED',
      timestamp: new Date(rMs).toISOString(),
      formattedTime: formatIncidentDateTime(rMs, locale),
      durationLabel: null,
      note: (role === 'BMB' || role === 'TECHNICIAN')
        ? (reassignmentLog.note || (isEn ? 'Adjusted assigned technician' : 'Điều chỉnh kỹ thuật viên tiếp nhận'))
        : (isEn ? 'System re-dispatched technician' : 'Hệ thống điều phối lại kỹ thuật viên'),
      actorName: reassignmentLog.changedBy?.fullName || null,
      isSpecialEvent: true,
    });
  }

  // 2. MỐC 2: Đã phân công
  const hasAssigned = Boolean(assignedMs || assignLog || ['ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'].includes(ticketStatus));
  const isAssignedActive = ticketStatus === 'ASSIGNED';
  let assignedDurationLabel: string | null = null;
  if (assignedMs !== null) {
    if (isAssignedActive) {
      const elapsed = nowMs - assignedMs;
      if (elapsed >= 0) {
        assignedDurationLabel = isEn
          ? `Awaiting technician acceptance · ${formatDuration(elapsed, locale)}`
          : `Đang chờ KTV nhận việc · ${formatDuration(elapsed, locale)}`;
      }
    } else {
      const nextMs = acknowledgedMs || completedMs || closedMs;
      if (nextMs !== null && nextMs >= assignedMs) {
        assignedDurationLabel = isEn
          ? `Awaiting technician acceptance ${formatDuration(nextMs - assignedMs, locale)}`
          : `Chờ KTV nhận việc ${formatDuration(nextMs - assignedMs, locale)}`;
      }
    }
  }

  let assignedNote: string | null = null;
  const techName = ticket.assignedTech?.fullName || null;
  if (techName) {
    const rawSpec = ticket.assignedTech?.specialtyLabel;
    const spec = rawSpec ? ` (${translateUiText(rawSpec, isEn ? 'en' : 'vi')})` : '';
    assignedNote = isEn ? `Technician: ${techName}${spec}` : `Kỹ thuật viên: ${techName}${spec}`;
  }
  if ((role === 'BMB' || role === 'TECHNICIAN') && ticket.bmbAdminNote) {
    const bmbPrefix = isEn ? 'BMB Note:' : 'Ghi chú BMB:';
    assignedNote = assignedNote ? `${assignedNote}\n${bmbPrefix} ${ticket.bmbAdminNote}` : `${bmbPrefix} ${ticket.bmbAdminNote}`;
  }

  milestones.push({
    key: 'ASSIGNED',
    title: isEn ? 'Technician assigned' : 'Đã phân công',
    status: isAssignedActive ? 'ACTIVE' : hasAssigned && assignedMs ? 'COMPLETED' : 'PENDING',
    timestamp: assignedMs ? new Date(assignedMs).toISOString() : null,
    formattedTime: hasAssigned ? formatIncidentDateTime(assignedMs, locale) : (isEn ? 'Awaiting assignment' : 'Chờ phân công'),
    durationLabel: assignedDurationLabel,
    note: hasAssigned ? assignedNote : (isEn ? 'Awaiting Management Board to assign appropriate technician' : 'Chờ Ban quản lý chỉ định kỹ thuật viên phù hợp'),
    actorName: assignLog?.changedBy?.fullName || (ticket.bmbApprovedById ? (isEn ? 'Management Board' : 'Ban Quản Lý') : null),
  });

  // 3. MỐC 3: KTV đã nhận việc · Đang xử lý (và mốc KTV đã đến hiện trường nếu có arrivalLog)
  const arrivalLog = statusLogs.find(
    (l) => l.title?.includes('đến hiện trường') || l.note?.includes('[ĐẾN HIỆN TRƯỜNG]')
  );
  const hasAcknowledged = Boolean(acknowledgedMs || inProgressLog || ['IN_PROGRESS', 'COMPLETED', 'CLOSED'].includes(ticketStatus));
  const isInProgressActive = ticketStatus === 'IN_PROGRESS';
  let inProgressDurationLabel: string | null = null;
  if (acknowledgedMs !== null) {
    if (isInProgressActive) {
      const elapsed = nowMs - acknowledgedMs;
      if (elapsed >= 0) {
        inProgressDurationLabel = isEn
          ? `In progress · ${formatDuration(elapsed, locale)}`
          : `Đang xử lý · ${formatDuration(elapsed, locale)}`;
      }
    } else {
      const nextMs = completedMs || closedMs;
      if (nextMs !== null && nextMs >= acknowledgedMs) {
        inProgressDurationLabel = isEn
          ? `Processing ${formatDuration(nextMs - acknowledgedMs, locale)}`
          : `Xử lý ${formatDuration(nextMs - acknowledgedMs, locale)}`;
      }
    }
  }

  if (arrivalLog) {
    const acceptMs = inProgressLog?.createdAt ? new Date(inProgressLog.createdAt).getTime() : acknowledgedMs;
    const arriveMs = new Date(arrivalLog.createdAt).getTime();
    let arriveNote = isEn ? 'Technician has arrived at the incident scene.' : 'Kỹ thuật viên đã có mặt tại hiện trường sự cố.';
    if (assignedMs !== null && arriveMs >= assignedMs) {
      const respMins = Math.floor((arriveMs - assignedMs) / 60000);
      const lateMins = Math.max(0, respMins - 15);
      const respBadge = isEn
        ? (lateMins > 0 ? `Responded after ${respMins} mins (${lateMins} mins late vs 15m target)` : `Responded in ${respMins} mins (On time <= 15m)`)
        : (lateMins > 0 ? `Phản hồi sau ${respMins} phút (Trễ ${lateMins} phút so với chuẩn 15p)` : `Phản hồi trong ${respMins} phút (Đúng giờ ≤ 15p)`);
      if (role === 'BMB' || role === 'TECHNICIAN') {
        arriveNote = `${arrivalLog.note?.replace('[ĐẾN HIỆN TRƯỜNG]', '').trim() || arriveNote}\n⏱️ ${respBadge}`;
      }
    }
    milestones.push({
      key: 'SPECIAL',
      title: isEn ? 'Technician arrived at scene' : 'KTV đã đến hiện trường',
      status: 'COMPLETED',
      timestamp: new Date(arriveMs).toISOString(),
      formattedTime: formatIncidentDateTime(arriveMs, locale),
      durationLabel: acceptMs && arriveMs >= acceptMs
        ? (isEn ? `Travel time ${formatDuration(arriveMs - acceptMs, locale)}` : `Di chuyển ${formatDuration(arriveMs - acceptMs, locale)}`)
        : null,
      note: arriveNote,
      actorName: arrivalLog.changedBy?.fullName || techName,
      isSpecialEvent: true,
    });
  }

  let inProgressNote = hasAcknowledged
    ? (arrivalLog
      ? (isEn ? 'Technician is inspecting and resolving incident on-site.' : 'Kỹ thuật viên đang tiến hành kiểm tra và khắc phục sự cố tại hiện trường.')
      : (isEn ? 'Technician accepted on-site and is inspecting and repairing.' : 'Kỹ thuật viên đã tiếp nhận tại hiện trường và tiến hành kiểm tra, sửa chữa.'))
    : (isEn ? 'Technician will inspect scene after accepting task' : 'Kỹ thuật viên sẽ kiểm tra hiện trường sau khi nhận việc');

  if (!arrivalLog && hasAcknowledged && assignedMs !== null && acknowledgedMs !== null && acknowledgedMs >= assignedMs) {
    const respMins = Math.floor((acknowledgedMs - assignedMs) / 60000);
    const lateMins = Math.max(0, respMins - 15);
    const respBadge = isEn
      ? (lateMins > 0 ? `Arrived at scene after ${respMins} mins (${lateMins} mins late vs 15m target)` : `Arrived at scene in ${respMins} mins (On time <= 15m)`)
      : (lateMins > 0 ? `Đến hiện trường sau ${respMins} phút (Trễ ${lateMins} phút so với chuẩn 15p)` : `Đến hiện trường trong ${respMins} phút (Đúng giờ ≤ 15p)`);
    if (role === 'BMB' || role === 'TECHNICIAN') {
      const qrLabel = ticket.isQrVerifiedByTech ? (isEn ? ' • Scene QR scanned' : ' • Đã quét QR hiện trường') : '';
      inProgressNote = `${inProgressNote}\n⏱️ ${isEn ? 'Scene response:' : 'Phản hồi hiện trường:'} ${respBadge}${qrLabel}`;
    } else if (ticket.isQrVerifiedByTech) {
      inProgressNote = isEn
        ? `${inProgressNote} (Technician scanned scene QR code)`
        : `${inProgressNote} (KTV đã check-in QR tại hiện trường)`;
    }
  }

  milestones.push({
    key: 'IN_PROGRESS',
    title: arrivalLog
      ? (isEn ? 'Resolving incident' : 'Đang xử lý sự cố')
      : (isEn ? 'Task accepted · In progress' : 'KTV đã nhận việc · Đang xử lý'),
    status: isInProgressActive ? 'ACTIVE' : hasAcknowledged && acknowledgedMs ? 'COMPLETED' : 'PENDING',
    timestamp: acknowledgedMs ? new Date(acknowledgedMs).toISOString() : null,
    formattedTime: hasAcknowledged ? formatIncidentDateTime(acknowledgedMs, locale) : (isEn ? 'Awaiting technician acceptance' : 'Chờ KTV nhận việc'),
    durationLabel: inProgressDurationLabel,
    note: inProgressNote,
    actorName: inProgressLog?.changedBy?.fullName || techName,
  });

  // Nếu có sự kiện yêu cầu làm lại
  if (reworkLog) {
    const rwMs = new Date(reworkLog.createdAt).getTime();
    milestones.push({
      key: 'SPECIAL',
      title: reworkLog.title || (isEn ? 'Rework requested' : 'Yêu cầu làm lại sự cố'),
      status: 'COMPLETED',
      timestamp: new Date(rwMs).toISOString(),
      formattedTime: formatIncidentDateTime(rwMs, locale),
      durationLabel: null,
      note: reworkLog.note || (isEn ? 'Needs re-check or re-work per acceptance review' : 'Cần kiểm tra hoặc xử lý lại theo yêu cầu nghiệm thu'),
      actorName: reworkLog.changedBy?.fullName || null,
      isSpecialEvent: true,
    });
  }

  // 4. MỐC 4: Đã sửa xong · Chờ nghiệm thu
  const hasCompletedStep = Boolean(completedMs || completedLog || ticketStatus === 'COMPLETED' || ticketStatus === 'CLOSED' || ['PENDING', 'ASSIGNED', 'IN_PROGRESS'].includes(ticketStatus));

  if (hasCompletedStep && !cancelLog) {
    const isCompletedActive = ticketStatus === 'COMPLETED';
    let completedDurationLabel: string | null = null;
    if (completedMs !== null) {
      if (isCompletedActive) {
        const elapsed = nowMs - completedMs;
        if (elapsed >= 0) {
          completedDurationLabel = isEn
            ? `Awaiting acceptance inspection · ${formatDuration(elapsed, locale)}`
            : `Đang chờ nghiệm thu · ${formatDuration(elapsed, locale)}`;
        }
      } else if (closedMs !== null && closedMs >= completedMs) {
        completedDurationLabel = isEn
          ? `Awaiting acceptance inspection ${formatDuration(closedMs - completedMs, locale)}`
          : `Chờ nghiệm thu ${formatDuration(closedMs - completedMs, locale)}`;
      }
    }

    let completedNote = isEn
      ? 'Technician submitted acceptance photos and completed repair work.'
      : 'Kỹ thuật viên đã gửi ảnh nghiệm thu và hoàn thành công tác sửa chữa.';
    if ((role === 'BMB' || role === 'TECHNICIAN') && ticket.techRepairNote) {
      completedNote = isEn ? `Technician note: ${ticket.techRepairNote}` : `Ghi chú KTV: ${ticket.techRepairNote}`;
    }

    milestones.push({
      key: 'COMPLETED',
      title: isEn ? 'Repair completed' : 'Đã sửa xong',
      status: isCompletedActive ? 'ACTIVE' : (ticketStatus === 'CLOSED' && completedMs) ? 'COMPLETED' : 'PENDING',
      timestamp: completedMs ? new Date(completedMs).toISOString() : null,
      formattedTime: completedMs ? formatIncidentDateTime(completedMs, locale) : (isEn ? 'Awaiting repair completion' : 'Chờ hoàn thành sửa chữa'),
      durationLabel: completedDurationLabel,
      note: (completedMs || isCompletedActive) ? completedNote : (isEn ? 'Awaiting technician to repair and submit acceptance photos' : 'Chờ kỹ thuật viên khắc phục và gửi ảnh nghiệm thu'),
      actorName: completedLog?.changedBy?.fullName || techName,
    });
  }

  // 5. MỐC 5: Hoàn thành / Đóng sự cố (hoặc Từ chối / Hủy)
  if (cancelLog || ticketStatus === 'CANCELLED' || ticketStatus === 'REJECTED') {
    const cMs = cancelLog?.createdAt ? new Date(cancelLog.createdAt).getTime() : nowMs;
    milestones.push({
      key: 'SPECIAL',
      title: isEn ? 'Incident cancelled / rejected' : 'Đã từ chối / Hủy sự cố',
      status: 'CANCELLED',
      timestamp: new Date(cMs).toISOString(),
      formattedTime: formatIncidentDateTime(cMs, locale),
      durationLabel: null,
      note: cancelLog?.note || (isEn ? 'Incident has been cancelled or rejected.' : 'Sự cố đã được hủy hoặc từ chối xử lý.'),
      actorName: cancelLog?.changedBy?.fullName || null,
      isSpecialEvent: true,
    });
  } else {
    const isClosed = ticketStatus === 'CLOSED';
    let closedNote = isEn
      ? 'Awaiting resident or Management Board to inspect and confirm closure.'
      : 'Chờ cư dân hoặc Ban quản lý kiểm tra và xác nhận đóng sự cố.';
    if (isClosed) {
      if (ticket.ratingStars) {
        closedNote = isEn
          ? `Accepted and rated ${ticket.ratingStars}⭐${ticket.ratingComment ? `: "${ticket.ratingComment}"` : ''}`
          : `Đã nghiệm thu và đánh giá ${ticket.ratingStars}⭐${ticket.ratingComment ? `: "${ticket.ratingComment}"` : ''}`;
      } else {
        closedNote = isEn
          ? 'Accepted and completed incident resolution process.'
          : 'Đã nghiệm thu và hoàn tất quy trình xử lý sự cố.';
      }
    }

    milestones.push({
      key: 'CLOSED',
      title: isEn ? 'Closed & Accepted' : 'Đã đóng',
      status: isClosed ? 'COMPLETED' : 'PENDING',
      timestamp: closedMs ? new Date(closedMs).toISOString() : null,
      formattedTime: isClosed ? formatIncidentDateTime(closedMs, locale) : (isEn ? 'Awaiting acceptance completion' : 'Chờ nghiệm thu hoàn tất'),
      durationLabel: null,
      note: closedNote,
      actorName: closedLog?.changedBy?.fullName || (isClosed ? (ticket.resident?.fullName || (isEn ? 'Resident' : 'Cư dân')) : null),
    });
  }

  // TÍNH TỔNG THỜI GIAN THỰC TẾ
  let totalDurationMs: number | null = null;
  if (intakeMs !== null) {
    if (ticketStatus === 'CLOSED') {
      const endMs = closedMs || completedMs || nowMs;
      if (endMs >= intakeMs) totalDurationMs = endMs - intakeMs;
    } else if (ticketStatus === 'CANCELLED' || ticketStatus === 'REJECTED') {
      const cancelMs = cancelLog?.createdAt ? new Date(cancelLog.createdAt).getTime() : nowMs;
      if (cancelMs >= intakeMs) totalDurationMs = cancelMs - intakeMs;
    } else {
      const elapsed = nowMs - intakeMs;
      if (elapsed >= 0) totalDurationMs = elapsed;
    }
  }

  const totalDurationFormatted = formatDuration(totalDurationMs, locale);
  const totalDurationLabel = isEn
    ? (totalDurationFormatted ? `Total duration: ${totalDurationFormatted}` : 'Total duration: Undetermined')
    : (totalDurationFormatted ? `Tổng thời gian thực tế: ${totalDurationFormatted}` : 'Tổng thời gian thực tế: Chưa xác định');

  // TÍNH TOÁN VÀ ĐỐI CHIẾU SLA
  const slaTracking = ticket?.slaTracking || null;
  let slaInfo: SlaSummaryInfo;

  const noSlaLabel = isEn ? 'No SLA specified' : 'Chưa có thời hạn quy định';

  if (!slaTracking || (!slaTracking.resolutionDeadline && !slaTracking.responseDeadline)) {
    slaInfo = {
      hasSla: false,
      slaStatus: 'NONE',
      slaStatusLabel: noSlaLabel,
      resolutionDeadline: null,
      formattedDeadline: noSlaLabel,
      slaRemainingText: noSlaLabel,
      isPaused: false,
      escalationTier: 0,
    };
  } else {
    const isPaused = Boolean(slaTracking.isPaused);
    const pauseReason = slaTracking.pauseReason || null;
    const escalationTier = Number(slaTracking.escalationTier || 0);

    const resDeadlineMs = slaTracking.resolutionDeadline
      ? new Date(slaTracking.resolutionDeadline).getTime()
      : null;
    const formattedDeadline = resDeadlineMs
      ? formatIncidentDateTime(resDeadlineMs, locale)
      : noSlaLabel;

    if (isPaused) {
      const pausedLabel = isEn ? 'SLA Paused' : 'Tạm dừng thời hạn';
      const remainingPaused = pauseReason
        ? (isEn ? `Paused (${pauseReason})` : `Tạm dừng (${pauseReason})`)
        : pausedLabel;
      slaInfo = {
        hasSla: true,
        slaStatus: 'PAUSED',
        slaStatusLabel: pausedLabel,
        resolutionDeadline: slaTracking.resolutionDeadline ? new Date(slaTracking.resolutionDeadline).toISOString() : null,
        formattedDeadline,
        slaRemainingText: remainingPaused,
        isPaused: true,
        pauseReason,
        escalationTier,
      };
    } else if (ticketStatus === 'CLOSED') {
      const finishMs = closedMs || completedMs || nowMs;
      if (resDeadlineMs && finishMs > resDeadlineMs) {
        const overdueMs = finishMs - resDeadlineMs;
        slaInfo = {
          hasSla: true,
          slaStatus: 'BREACHED',
          slaStatusLabel: isEn ? 'SLA Breached' : 'Đã quá hạn xử lý',
          resolutionDeadline: new Date(resDeadlineMs).toISOString(),
          formattedDeadline,
          slaRemainingText: isEn ? `Completed late by ${formatDuration(overdueMs, locale)}` : `Hoàn thành trễ ${formatDuration(overdueMs, locale)}`,
          isPaused: false,
          escalationTier,
        };
      } else {
        slaInfo = {
          hasSla: true,
          slaStatus: 'ON_TRACK',
          slaStatusLabel: isEn ? 'Resolved on time' : 'Đang xử lý đúng thời gian',
          resolutionDeadline: resDeadlineMs ? new Date(resDeadlineMs).toISOString() : null,
          formattedDeadline,
          slaRemainingText: isEn ? 'Resolved on time' : 'Đang xử lý đúng thời gian',
          isPaused: false,
          escalationTier,
        };
      }
    } else {
      // Ticket đang mở
      if (resDeadlineMs) {
        if (nowMs <= resDeadlineMs) {
          const remainingMs = resDeadlineMs - nowMs;
          const isAtRisk = slaTracking.slaStatus === 'AT_RISK';
          slaInfo = {
            hasSla: true,
            slaStatus: isAtRisk ? 'AT_RISK' : 'ON_TRACK',
            slaStatusLabel: isAtRisk
              ? (isEn ? 'At risk' : 'Sắp quá hạn')
              : (isEn ? 'On track' : 'Đang xử lý đúng thời gian'),
            resolutionDeadline: new Date(resDeadlineMs).toISOString(),
            formattedDeadline,
            slaRemainingText: isEn ? `${formatDuration(remainingMs, locale)} remaining` : `Còn ${formatDuration(remainingMs, locale)}`,
            isPaused: false,
            escalationTier,
          };
        } else {
          const overdueMs = nowMs - resDeadlineMs;
          slaInfo = {
            hasSla: true,
            slaStatus: 'BREACHED',
            slaStatusLabel: isEn ? 'SLA Breached' : 'Đã quá hạn xử lý',
            resolutionDeadline: new Date(resDeadlineMs).toISOString(),
            formattedDeadline,
            slaRemainingText: isEn ? `Overdue by ${formatDuration(overdueMs, locale)}` : `Trễ ${formatDuration(overdueMs, locale)}`,
            isPaused: false,
            escalationTier,
          };
        }
      } else {
        slaInfo = {
          hasSla: true,
          slaStatus: 'ON_TRACK',
          slaStatusLabel: isEn ? 'On track' : 'Đang xử lý đúng thời gian',
          resolutionDeadline: null,
          formattedDeadline: noSlaLabel,
          slaRemainingText: noSlaLabel,
          isPaused: false,
          escalationTier,
        };
      }
    }
  }

  return {
    currentStatus: ticketStatus,
    currentStatusLabel: getStatusLabel(ticketStatus, locale),
    totalDurationMs,
    totalDurationLabel,
    slaInfo,
    milestones,
  };
};
